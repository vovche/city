// The Worker beside the game: takes the packets of statistics and shows the owner their sums. The
// game itself is served elsewhere and works without this.
import { PACKET_MAX_BYTES, parsePacket, type Packet } from '../../app/src/stats/packet';
import {
  findRoomName,
  ROOM_NAME_COUNT,
  roomName,
  type RoomName,
} from '../../app/src/net/room-names';
import { readChoice, type RoomChoice, type RoomInfo } from '../../app/src/net/protocol';
import { CHAT_INPUT_MAX, parseChatPost, type ChatSource, type GlobalMessage } from './chat';
import { createLimiter } from './limiter';
import { STATS_PAGE } from './page';
import type { Report } from './stats-store';
import {
  parseTelegramUpdate,
  sendToTelegram,
  TG_SECRET_MIN,
  tgConfigured,
  verifyWebhookSecret,
  type TgEnv,
} from './tg-bridge';

export { GlobalChat } from './chat-object';
export { Room } from './room-object';
export { Stats } from './stats-object';

interface StatsStub {
  accept(packet: Packet): Promise<boolean>;
  report(from: string, to: string): Promise<Report>;
}

interface RoomStub {
  /** Null: the name is taken. */
  create(name: RoomName, choice: RoomChoice): Promise<RoomInfo | null>;
  fetch(request: Request): Promise<Response>;
}

interface ChatStub {
  history(): Promise<GlobalMessage[]>;
  post(nick: string, text: string, source: ChatSource): Promise<GlobalMessage | null>;
  fetch(request: Request): Promise<Response>;
}

interface Namespace<Stub> {
  idFromName(name: string): unknown;
  get(id: unknown): Stub;
}

interface WaitUntilCtx {
  waitUntil?(promise: Promise<unknown>): void;
}

export interface Env extends TgEnv {
  STATS: Namespace<StatsStub>;
  ROOMS: Namespace<RoomStub>;
  CHAT?: Namespace<ChatStub>;
  /** Addresses of the game, separated by commas. */
  ORIGINS?: string;
  /** Secret that opens the report; without it the report is closed. */
  STATS_KEY?: string;
}

const PERIOD = /^\d{4}-\d{2}(-\d{2})?$/;
const SHORTEST_KEY = 16;
const DAY_MS = 24 * 3600_000;
const CHOICE_MAX_BYTES = 500;
/** Names tried before the player is told to try later. */
const NAME_TRIES = 5;
/** Rooms made from one address in a minute; kept by this copy of the Worker only. */
const makers = createLimiter<string>(6, 60_000);
/** Global chat HTTP posts from one address in 10 seconds; kept by this copy of the Worker only. */
const chatPosters = createLimiter<string>(5, 10_000);
/**
 * The statistics have enough for today: asking their object again would only spend the daily limit
 * that they share with the rooms.
 */
let statsFullUntil = 0;

const answer = (status: number, headers: Record<string, string> = {}): Response =>
  new Response(null, { status, headers: { 'cache-control': 'no-store', ...headers } });

const stats = (env: Env): StatsStub => env.STATS.get(env.STATS.idFromName('stats'));
const chat = (env: Env): ChatStub => env.CHAT!.get(env.CHAT!.idFromName('global'));

/** The address of the game that asks, or null for any other site. */
function gameOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('origin');
  const known = (env.ORIGINS ?? '').split(',').map(text => text.trim());
  return origin && known.includes(origin) ? origin : null;
}

const bodyFits = (request: Request, most: number): boolean => {
  const length = Number(request.headers.get('content-length') ?? NaN);
  return length > 0 && length <= most;
};

async function take(request: Request, env: Env): Promise<Response> {
  const origin = gameOrigin(request, env);
  if (!origin) return answer(403);
  const cors = { 'access-control-allow-origin': origin, vary: 'origin' };
  if (request.method !== 'POST') return answer(405, cors);
  const now = Date.now();
  if (now < statsFullUntil) return answer(429, cors);
  if (!bodyFits(request, PACKET_MAX_BYTES)) return answer(413, cors);
  const packet = parsePacket(await request.text());
  if (!packet) return answer(400, cors);
  if (await stats(env).accept(packet)) return answer(204, cors);
  statsFullUntil = (Math.floor(now / DAY_MS) + 1) * DAY_MS;
  return answer(429, cors);
}

async function makeRoom(request: Request, env: Env): Promise<Response> {
  const origin = gameOrigin(request, env);
  if (!origin) return answer(403);
  const cors = { 'access-control-allow-origin': origin, vary: 'origin' };
  if (request.method !== 'POST') return answer(405, cors);
  if (!bodyFits(request, CHOICE_MAX_BYTES)) return answer(413, cors);
  const choice = readChoice(await request.json().catch(() => null));
  if (!choice) return answer(400, cors);
  if (!makers.allow(request.headers.get('cf-connecting-ip') ?? '', Date.now()))
    return answer(429, cors);
  for (let i = 0; i < NAME_TRIES; i++) {
    const name = roomName(Math.floor(Math.random() * ROOM_NAME_COUNT));
    const info = await env.ROOMS.get(env.ROOMS.idFromName(name.slug)).create(name, choice);
    if (info) return Response.json(info, { headers: { ...cors, 'cache-control': 'no-store' } });
  }
  return answer(503, cors);
}

function enterRoom(request: Request, slug: string, env: Env): Promise<Response> | Response {
  if (!gameOrigin(request, env)) return answer(403);
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return answer(426);
  // Only names that a room can have: anything else would make an object for nothing.
  if (!findRoomName(slug)) return answer(404);
  return env.ROOMS.get(env.ROOMS.idFromName(slug)).fetch(request);
}

async function show(request: Request, url: URL, env: Env): Promise<Response> {
  if (request.method !== 'GET') return answer(405);
  const key = env.STATS_KEY ?? '';
  if (key.length < SHORTEST_KEY) return answer(503);
  const given = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? '';
  if (!(await verifyWebhookSecret(given, key))) return answer(401);
  const from = url.searchParams.get('from') ?? '';
  const to = url.searchParams.get('to') ?? '';
  if (!PERIOD.test(from) || !PERIOD.test(to)) return answer(400);
  return Response.json(await stats(env).report(from, to), {
    headers: { 'cache-control': 'no-store' },
  });
}

function enterChat(request: Request, env: Env): Promise<Response> | Response {
  if (!gameOrigin(request, env)) return answer(403);
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return answer(426);
  if (!env.CHAT) return answer(503);
  return chat(env).fetch(request);
}

async function handleChat(request: Request, env: Env, ctx?: WaitUntilCtx): Promise<Response> {
  const origin = gameOrigin(request, env);
  if (!origin) return answer(403);
  const cors = { 'access-control-allow-origin': origin, vary: 'origin' };
  if (request.method === 'OPTIONS') {
    return answer(204, {
      ...cors,
      'access-control-allow-methods': 'GET, POST',
      'access-control-allow-headers': 'content-type',
    });
  }
  if (!env.CHAT) return answer(503, cors);
  if (request.method === 'GET') {
    const messages = await chat(env).history();
    return Response.json({ messages }, { headers: { ...cors, 'cache-control': 'no-store' } });
  }
  if (request.method !== 'POST') return answer(405, cors);
  if (request.headers.get('content-length') !== null && !bodyFits(request, CHAT_INPUT_MAX * 4))
    return answer(413, cors);
  const raw = await request.text();
  if (!raw || raw.length > CHAT_INPUT_MAX) return answer(413, cors);
  const parsed = parseChatPost(raw);
  if (!parsed) return answer(400, cors);
  if (!chatPosters.allow(request.headers.get('cf-connecting-ip') ?? '', Date.now()))
    return answer(429, cors);
  const msg = await chat(env).post(parsed.nick, parsed.text, 'web');
  if (!msg) return answer(400, cors);
  if (tgConfigured(env)) {
    const task = sendToTelegram(env, msg);
    if (ctx?.waitUntil) ctx.waitUntil(task);
    else void task;
  }
  return Response.json({ msg }, { status: 201, headers: { ...cors, 'cache-control': 'no-store' } });
}

async function handleTgWebhook(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return answer(405);
  const secret = env.TG_WEBHOOK_SECRET ?? '';
  if (secret.length < TG_SECRET_MIN || !tgConfigured(env) || !env.CHAT) return answer(503);
  const given = request.headers.get('x-telegram-bot-api-secret-token');
  if (!(await verifyWebhookSecret(given, secret))) return answer(401);
  const body = await request.json().catch(() => null);
  const parsed = parseTelegramUpdate(body, env.TG_CHAT_ID!);
  if (parsed) await chat(env).post(parsed.nick, parsed.text, 'tg');
  return answer(200);
}

export default {
  async fetch(request: Request, env: Env, ctx?: WaitUntilCtx): Promise<Response> {
    const url = new URL(request.url);
    // Match /ws/chat before /ws/:slug so "chat" is not treated as a room name.
    if (url.pathname === '/ws/chat') return enterChat(request, env);
    const slug = /^\/ws\/([a-z-]{3,60})$/.exec(url.pathname)?.[1];
    if (slug) return enterRoom(request, slug, env);
    switch (url.pathname) {
      case '/api/stats':
        return take(request, env);
      case '/api/rooms':
        return makeRoom(request, env);
      case '/api/chat':
        return handleChat(request, env, ctx);
      case '/api/tg-webhook':
        return handleTgWebhook(request, env);
      case '/api/report':
        return show(request, url, env);
      case '/stats':
        return new Response(STATS_PAGE, {
          headers: {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-cache',
            'x-robots-tag': 'noindex, nofollow',
            'x-content-type-options': 'nosniff',
            'referrer-policy': 'no-referrer',
            'content-security-policy':
              "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src https://city.lyshenko.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
          },
        });
      default:
        return answer(404);
    }
  },
};
