import { expect, mock, test } from 'bun:test';
import {
  createChatState,
  fromClientText,
  hasBlockedLink,
  MAX_MESSAGES,
  type ChatSource,
  type GlobalMessage,
} from '../src/chat';
import {
  parseTelegramUpdate,
  sendToTelegram,
  tgConfigured,
  verifyWebhookSecret,
} from '../src/tg-bridge';

// The Worker module names the Cloudflare runtime, which Bun does not have.
mock.module('cloudflare:workers', () => ({ DurableObject: class {} }));
const { default: worker } = await import('../src/index');
type Env = Parameters<typeof worker.fetch>[1];

const ORIGIN = 'https://city.lyshenko.com';
const TG_SECRET = 'a-valid-webhook-secret-1234';
const TG_CHAT_ID = '-1001234567890';
const enc = new TextEncoder();

test('ring buffer keeps the last 50 messages with monotonic ids', () => {
  const state = createChatState();
  for (let i = 1; i <= MAX_MESSAGES + 10; i++) {
    expect(state.add('Вовк', `Привіт ${i}`, 'web', 1000 + i)?.id).toBe(i);
  }
  const all = state.messages();
  expect(all.length).toBe(MAX_MESSAGES);
  expect(all[0]!.id).toBe(11);
  expect(all[all.length - 1]!.id).toBe(MAX_MESSAGES + 10);
  expect(createChatState(all).add('Лис', 'Далі', 'web', 2000)?.id).toBe(MAX_MESSAGES + 11);
});

test('chat cleans nick/text and blocks links by default', () => {
  const state = createChatState();
  expect(state.add('***', 'ok', 'web', 1)).toBeNull();
  expect(state.add('Олег', '   \u202e   ', 'web', 1)).toBeNull();
  const clean = state.add('  Олег  ', 'Привіт\u202e світ\nще', 'web', 10);
  expect(clean).toMatchObject({ nick: 'Олег', text: 'Привіт світ ще' });

  for (const bad of ['http://x.co', 'https://x.co/a', 't.me/secret', 'www.site.ua']) {
    expect(hasBlockedLink(bad)).toBeTrue();
    expect(state.add('Олег', bad, 'web', 20)).toBeNull();
  }
  const allowed = state.add('Адмін', 'https://city.lyshenko.com', 'tg', 30, { allowLinks: true });
  expect(allowed?.text).toBe('https://city.lyshenko.com');
});

test('fromClientText validates send frames safely', () => {
  const send = JSON.stringify({ t: 'send', nick: 'Аня', text: 'Йо' });
  expect(fromClientText(send)).toEqual({ t: 'send', nick: 'Аня', text: 'Йо' });
  expect(fromClientText('not json')).toBeNull();
  expect(fromClientText(JSON.stringify({ t: 'other', nick: 'Аня', text: 'Йо' }))).toBeNull();
  expect(fromClientText(JSON.stringify({ t: 'send', nick: 123, text: 'Йо' }))).toBeNull();
  expect(fromClientText(' '.repeat(1025))).toBeNull();
});

test('parseTelegramUpdate filters chat id, bots, and non-text updates', () => {
  const chat = { id: -1001234567890, title: 'Новини' };
  const msg = { message: { chat, from: { is_bot: false, first_name: 'Тарас' }, text: 'Привіт!' } };
  expect(parseTelegramUpdate(msg, TG_CHAT_ID)).toEqual({ nick: 'Тарас', text: 'Привіт!' });
  const post = { channel_post: { chat, text: 'Оновлення мапи' } };
  expect(parseTelegramUpdate(post, TG_CHAT_ID)).toEqual({ nick: 'Новини', text: 'Оновлення мапи' });
  const wrongChat = { message: { chat: { id: -999 }, from: { is_bot: false }, text: 'x' } };
  expect(parseTelegramUpdate(wrongChat, TG_CHAT_ID)).toBeNull();
  const bot = { message: { chat, from: { is_bot: true, first_name: 'Bot' }, text: 'Beep' } };
  expect(parseTelegramUpdate(bot, TG_CHAT_ID)).toBeNull();
  const sticker = { message: { chat, from: { is_bot: false }, sticker: { emoji: '🙂' } } };
  expect(parseTelegramUpdate(sticker, TG_CHAT_ID)).toBeNull();
});

test('verifyWebhookSecret and sendToTelegram enforce config and never throw', async () => {
  expect(await verifyWebhookSecret(TG_SECRET, TG_SECRET)).toBeTrue();
  expect(await verifyWebhookSecret('wrong', TG_SECRET)).toBeFalse();
  expect(await verifyWebhookSecret(null, TG_SECRET)).toBeFalse();
  expect(await verifyWebhookSecret('short', 'short')).toBeFalse();
  expect(tgConfigured({})).toBeFalse();
  expect(tgConfigured({ TG_BOT_TOKEN: 'tok', TG_CHAT_ID })).toBeTrue();

  const msg: GlobalMessage = { id: 1, nick: 'Олег', text: 'Привіт', at: 1, source: 'web' };
  const cfg = { TG_BOT_TOKEN: 'tok', TG_CHAT_ID };
  expect(await sendToTelegram(cfg, msg, async () => new Response('{}'))).toBeTrue();
  const boom = async () => {
    throw new Error('network down');
  };
  expect(await sendToTelegram(cfg, msg, boom)).toBeFalse();
});

function makeEnv(extra: Partial<Env> = {}): Env & { posted: Array<[string, string, ChatSource]> } {
  const state = createChatState();
  const posted: Array<[string, string, ChatSource]> = [];
  const stats = {
    accept: async () => true,
    report: async () => ({ periods: [], cells: {}, stuck: {} }),
  };
  const rooms = { create: async () => null, fetch: async () => new Response('room') };
  const chat = {
    history: async () => state.messages(),
    post: async (nick: string, text: string, source: ChatSource) => {
      const msg = state.add(nick, text, source, Date.now(), { allowLinks: source === 'tg' });
      if (msg) posted.push([nick, text, source]);
      return msg;
    },
    fetch: async () => new Response('ws-chat', { status: 200 }),
  };
  return {
    posted,
    ORIGINS: ORIGIN,
    STATS: { idFromName: name => name, get: () => stats },
    ROOMS: { idFromName: name => name, get: () => rooms },
    CHAT: { idFromName: name => name, get: () => chat },
    ...extra,
  };
}

test('/api/chat handles CORS, validation, links, and rate limiting', async () => {
  const e = makeEnv();
  const post = (obj: unknown, origin = ORIGIN, ip = '1.2.3.4') => {
    const body = typeof obj === 'string' ? obj : JSON.stringify(obj);
    return worker.fetch(
      new Request('https://x/api/chat', {
        method: 'POST',
        body,
        headers: {
          origin,
          'content-length': String(enc.encode(body).byteLength),
          'cf-connecting-ip': ip,
        },
      }),
      e,
    );
  };
  const foreignGet = new Request('https://x/api/chat', { headers: { origin: 'https://evil.ex' } });
  expect((await worker.fetch(foreignGet, e)).status).toBe(403);
  expect((await post({ nick: 'Іван', text: 'hi' }, 'https://evil.ex')).status).toBe(403);

  const ok = await post({ nick: 'Іван', text: 'Доброго дня' });
  expect(ok.status).toBe(201);
  expect(ok.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  expect((await post({ nick: 'Іван', text: 'http://spam.site' })).status).toBe(400);
  expect((await post({ nick: 'Іван', text: 't.me/spam' })).status).toBe(400);

  const get = await worker.fetch(
    new Request('https://x/api/chat', { headers: { origin: ORIGIN } }),
    e,
  );
  expect(get.status).toBe(200);
  expect(get.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  expect(((await get.json()) as { messages: GlobalMessage[] }).messages.length).toBe(1);

  expect((await post({ nick: 'Іван', text: '4' })).status).toBe(201);
  expect((await post({ nick: 'Іван', text: '5' })).status).toBe(201);
  expect((await post({ nick: 'Іван', text: '6' })).status).toBe(429);
});

test('/api/tg-webhook enforces secret and config, and /ws/chat upgrades properly', async () => {
  const payload = JSON.stringify({
    message: {
      chat: { id: -1001234567890 },
      from: { is_bot: false, first_name: 'Адмін' },
      text: 'Новина',
    },
  });
  const call = (e: Env, secret?: string, body = payload) =>
    worker.fetch(
      new Request('https://x/api/tg-webhook', {
        method: 'POST',
        body,
        headers: secret ? { 'x-telegram-bot-api-secret-token': secret } : {},
      }),
      e,
    );

  expect((await call(makeEnv(), TG_SECRET)).status).toBe(503);
  const configured = makeEnv({ TG_BOT_TOKEN: 'tok', TG_CHAT_ID, TG_WEBHOOK_SECRET: TG_SECRET });
  expect((await call(configured, 'wrong')).status).toBe(401);
  expect((await call(configured, TG_SECRET)).status).toBe(200);
  expect(configured.posted).toEqual([['Адмін', 'Новина', 'tg']]);
  expect((await call(configured, TG_SECRET, JSON.stringify({ update_id: 1 }))).status).toBe(200);
  expect(configured.posted.length).toBe(1);

  const nonUpgrade = new Request('https://x/ws/chat', { headers: { origin: ORIGIN } });
  expect((await worker.fetch(nonUpgrade, configured)).status).toBe(426);
  const upgrade = new Request('https://x/ws/chat', {
    headers: { origin: ORIGIN, upgrade: 'websocket' },
  });
  const wsRes = await worker.fetch(upgrade, configured);
  expect(wsRes.status).toBe(200);
  expect(await wsRes.text()).toBe('ws-chat');
});

test('hasBlockedLink rejects zero-width bypasses and invite schemes case-insensitively', () => {
  for (const bad of [
    'ht\u200btps://x.co',
    't.\u200bme/spam',
    'discord.gg/abc',
    'tg://resolve',
    'TELEGRAM.ME/channel',
    'w\u00adww.site.ua',
    'HT\ufeffTP://example.com',
  ]) {
    expect(hasBlockedLink(bad)).toBeTrue();
  }
  expect(hasBlockedLink('Привіт, як справи?')).toBeFalse();
});

test('parseTelegramUpdate and sendToTelegram trim whitespace-padded config', async () => {
  const paddedChatId = `  ${TG_CHAT_ID}\n`;
  const msg = {
    message: {
      chat: { id: -1001234567890 },
      from: { is_bot: false, first_name: 'Тарас' },
      text: 'Привіт!',
    },
  };
  expect(parseTelegramUpdate(msg, paddedChatId)).toEqual({ nick: 'Тарас', text: 'Привіт!' });
  expect(parseTelegramUpdate(msg, '   ')).toBeNull();

  let calledUrl = '';
  let calledBody: Record<string, unknown> | null = null;
  const ok = await sendToTelegram(
    { TG_BOT_TOKEN: '  tok  ', TG_CHAT_ID: paddedChatId },
    { id: 1, nick: 'Олег', text: 'Привіт', at: 1, source: 'web' },
    async (url, init) => {
      calledUrl = url;
      calledBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response('{}');
    },
  );
  expect(ok).toBeTrue();
  expect(calledUrl).toBe('https://api.telegram.org/bottok/sendMessage');
  expect(calledBody).toMatchObject({ chat_id: TG_CHAT_ID });
});

test('/api/chat allows multi-byte Cyrillic UTF-8 payloads within char limit', async () => {
  const e = makeEnv();
  const body = JSON.stringify({ nick: 'Іван', text: 'а'.repeat(600) });
  expect(body.length).toBeLessThan(1024);
  expect(enc.encode(body).byteLength).toBeGreaterThan(1024);

  const ok = await worker.fetch(
    new Request('https://x/api/chat', {
      method: 'POST',
      body,
      headers: {
        origin: ORIGIN,
        'content-length': String(enc.encode(body).byteLength),
        'cf-connecting-ip': '5.6.7.8',
      },
    }),
    e,
  );
  expect(ok.status).toBe(201);

  const tooLong = JSON.stringify({ nick: 'Іван', text: 'a'.repeat(1025) });
  const reqNoLen = new Request('https://x/api/chat', {
    method: 'POST',
    body: tooLong,
    headers: { origin: ORIGIN, 'cf-connecting-ip': '5.6.7.8' },
  });
  expect(reqNoLen.headers.get('content-length')).toBeNull();
  expect((await worker.fetch(reqNoLen, e)).status).toBe(413);
});
