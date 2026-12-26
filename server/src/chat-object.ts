// Durable Object for the global public chat: persists the last 50 messages, relays WebSocket
// traffic with rate limiting, and optionally mirrors web messages to Telegram.
import { DurableObject, type DurableState, type ServerSocket } from 'cloudflare:workers';
import {
  createChatState,
  fromClientText,
  type ChatSource,
  type ChatState,
  type GlobalMessage,
} from './chat';
import { createLimiter } from './limiter';
import { sendToTelegram, tgConfigured, type TgEnv } from './tg-bridge';

const STORAGE_KEY = 'messages';
const OPEN = 1;
/** Closed by the browser on purpose, or without a word. */
const NO_CODE = [1005, 1006];
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10_000;

interface SocketMeta {
  ip: string;
}

type StateWithWaitUntil = DurableState & {
  waitUntil?(promise: Promise<unknown>): void;
};

export class GlobalChat extends DurableObject<TgEnv> {
  private state: ChatState = createChatState();
  private readonly ips = new Map<ServerSocket, string>();
  private readonly limiter = createLimiter<string | ServerSocket>(RATE_LIMIT, RATE_WINDOW_MS);

  constructor(ctx: DurableState, env: TgEnv) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<GlobalMessage[]>(STORAGE_KEY);
      this.state = createChatState(Array.isArray(saved) ? saved : []);
      for (const socket of ctx.getWebSockets()) {
        const meta = socket.deserializeAttachment() as SocketMeta | null;
        this.ips.set(socket, meta?.ip ?? '');
      }
    });
  }

  history(): GlobalMessage[] {
    return this.state.messages();
  }

  async post(nick: string, text: string, source: ChatSource): Promise<GlobalMessage | null> {
    const msg = this.state.add(nick, text, source, Date.now(), {
      allowLinks: source === 'tg',
    });
    if (!msg) return null;
    await this.ctx.storage.put(STORAGE_KEY, this.state.messages());
    const payload = JSON.stringify({ t: 'msg', msg });
    for (const socket of this.ctx.getWebSockets()) this.send(socket, payload);
    return msg;
  }

  fetch(request: Request): Response {
    const pair = new WebSocketPair();
    const socket = pair[1];
    this.ctx.acceptWebSocket(socket);
    const ip = request.headers.get('cf-connecting-ip') ?? '';
    socket.serializeAttachment({ ip } satisfies SocketMeta);
    this.ips.set(socket, ip);
    this.send(socket, JSON.stringify({ t: 'history', messages: this.state.messages() }));
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }

  async webSocketMessage(socket: ServerSocket, data: string | ArrayBuffer): Promise<void> {
    if (typeof data !== 'string') return;
    const parsed = fromClientText(data);
    if (!parsed) return;
    const ip =
      this.ips.get(socket) ?? (socket.deserializeAttachment() as SocketMeta | null)?.ip ?? '';
    if (!this.limiter.allow(ip || socket, Date.now())) {
      this.send(socket, JSON.stringify({ t: 'error', why: 'often' }));
      return;
    }
    const msg = await this.post(parsed.nick, parsed.text, 'web');
    if (!msg) {
      this.send(socket, JSON.stringify({ t: 'error', why: 'invalid' }));
      return;
    }
    if (tgConfigured(this.env)) {
      const task = sendToTelegram(this.env, msg);
      const waitUntil = (this.ctx as StateWithWaitUntil).waitUntil;
      if (waitUntil) waitUntil.call(this.ctx, task);
      else void task;
    }
  }

  webSocketClose(socket: ServerSocket, closeCode: number): void {
    socket.close(NO_CODE.includes(closeCode) ? 1000 : closeCode, 'closed');
    this.ips.delete(socket);
  }

  webSocketError(socket: ServerSocket): void {
    this.ips.delete(socket);
  }

  private send(socket: ServerSocket, data: string): void {
    if (socket.readyState === OPEN) socket.send(data);
  }
}
