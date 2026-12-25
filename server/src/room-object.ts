// The Durable Object of one room: gives room.ts its connections, its memory and its clock. It sets
// no timers, so it sleeps whenever nobody speaks; connections stay open meanwhile.
import { DurableObject, type DurableState, type ServerSocket } from 'cloudflare:workers';
import { CLOSE, type RoomChoice, type RoomInfo } from '../../app/src/net/protocol';
import type { RoomName } from '../../app/src/net/room-names';
import {
  createRoom,
  newRoom,
  type Connection,
  type Link,
  type Room as Rules,
  type Saved,
} from './room';

const SAVED = 'room';
const OPEN = 1;
/** Closed by the browser on purpose, or without a word. */
const NO_CODE = [1005, 1006];

function secret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}
const random = (below: number): number =>
  Math.floor((crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32) * below);
const code = (): string => String(random(10_000)).padStart(4, '0');

export class Room extends DurableObject {
  private rules: Rules | null = null;
  private readonly connections = new Map<ServerSocket, Connection>();
  private alarmAt: number | null = null;

  constructor(ctx: DurableState, env: unknown) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      for (const socket of ctx.getWebSockets()) this.connect(socket, '');
      const saved = await ctx.storage.get<Saved>(SAVED);
      this.alarmAt = await ctx.storage.getAlarm();
      if (saved) this.rules = this.rulesOf(saved);
    });
  }

  async create(name: RoomName, choice: RoomChoice): Promise<RoomInfo | null> {
    // A room that should have been forgotten by now does not hold its name.
    this.rules?.wake();
    if (this.rules) return null;
    const info: RoomInfo = {
      ...{ ...choice, ...name, code: code(), key: secret() },
      ...{ seed: random(2 ** 31), since: Date.now() },
    };
    const saved = newRoom(info);
    this.rules = this.rulesOf(saved);
    await this.ctx.storage.put(SAVED, saved);
    await this.schedule();
    return info;
  }

  async fetch(request: Request): Promise<Response> {
    const pair = new WebSocketPair();
    const socket = pair[1];
    this.ctx.acceptWebSocket(socket);
    const address = request.headers.get('cf-connecting-ip') ?? '';
    const connection = this.connect(socket, address);
    if (this.rules) this.rules.open(connection);
    else {
      // A browser cannot read why a WebSocket was not opened, so it is told inside.
      connection.send(JSON.stringify({ t: 'refused', why: 'gone' }));
      connection.close(CLOSE.REFUSED, 'gone');
    }
    await this.schedule();
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }

  async webSocketMessage(socket: ServerSocket, data: string | ArrayBuffer): Promise<void> {
    const connection = this.connections.get(socket);
    if (!connection || !this.rules) return;
    if (typeof data === 'string') this.rules.text(connection, data);
    else return this.rules.motion(connection, new Uint8Array(data));
    await this.schedule();
  }

  async webSocketClose(socket: ServerSocket, closeCode: number): Promise<void> {
    socket.close(NO_CODE.includes(closeCode) ? 1000 : closeCode, 'closed');
    await this.gone(socket);
  }

  webSocketError(socket: ServerSocket): Promise<void> {
    return this.gone(socket);
  }

  async alarm(): Promise<void> {
    this.alarmAt = null;
    this.rules?.wake();
    await this.schedule();
  }

  private async gone(socket: ServerSocket): Promise<void> {
    const connection = this.connections.get(socket);
    this.connections.delete(socket);
    if (connection) this.rules?.closed(connection);
    await this.schedule();
  }

  private connect(socket: ServerSocket, address: string): Connection {
    const fresh: Link = { player: null, resume: '', since: Date.now(), seen: null };
    const link = (socket.deserializeAttachment() as Link | null) ?? fresh;
    const connection: Connection = {
      link,
      address,
      keep: () => socket.serializeAttachment(link),
      send: data => void (socket.readyState === OPEN && socket.send(data)),
      close(closeCode, why) {
        if (socket.readyState === OPEN) socket.close(closeCode, why);
      },
    };
    connection.keep();
    this.connections.set(socket, connection);
    return connection;
  }

  private rulesOf(saved: Saved): Rules {
    const { storage } = this.ctx;
    return createRoom(saved, {
      now: Date.now,
      secret,
      code,
      connections: () => this.connections.values(),
      save: next => {
        if (next) return void storage.put(SAVED, next);
        this.rules = null;
        // The alarm may go with the rest: the next room under this name sets its own.
        this.alarmAt = null;
        void storage.deleteAll();
      },
    });
  }

  /** An alarm that comes too early costs less than moving it every time. */
  private async schedule(): Promise<void> {
    const next = this.rules?.nextWake() ?? null;
    if (next === null || (this.alarmAt !== null && this.alarmAt <= next)) return;
    this.alarmAt = next;
    await this.ctx.storage.setAlarm(next);
  }
}
