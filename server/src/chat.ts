// Pure rules and ring buffer for the public global chat. Zero Cloudflare imports.
import { cleanChat, cleanNick } from '../../app/src/net/protocol';

export const MAX_MESSAGES = 50;
export const CHAT_INPUT_MAX = 1024;

export type ChatSource = 'web' | 'tg';

export interface GlobalMessage {
  id: number;
  nick: string;
  text: string;
  at: number;
  source: ChatSource;
}

export interface AddOptions {
  allowLinks?: boolean;
}

export interface ClientChatMessage {
  t: 'send';
  nick: string;
  text: string;
}

export interface ChatState {
  messages(): GlobalMessage[];
  add(
    nick: unknown,
    text: unknown,
    source: ChatSource,
    now: number,
    opts?: AddOptions,
  ): GlobalMessage | null;
}

const ZERO_WIDTH = /[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\u00ad]/g;
const BLOCKED_LINK = /(?:https?:\/\/|tg:\/\/|\bt\.me\/|\btelegram\.me\/|\bdiscord\.gg\/|\bwww\.)/i;

/** Rejects raw URLs and invite links in public global chat (14+ safety guard). */
export function hasBlockedLink(text: string): boolean {
  return BLOCKED_LINK.test(text.replace(ZERO_WIDTH, ''));
}

export function createChatState(initial: readonly GlobalMessage[] = []): ChatState {
  const maxId = initial.reduce((max, msg) => (msg.id > max ? msg.id : max), 0);
  let nextId = maxId + 1;
  const list = initial.slice(-MAX_MESSAGES);

  return {
    messages: () => [...list],
    add(rawNick, rawText, source, now, opts) {
      const nick = cleanNick(rawNick);
      const text = cleanChat(rawText);
      if (!nick || !text) return null;
      if (!opts?.allowLinks && hasBlockedLink(text)) return null;
      const msg: GlobalMessage = { id: nextId++, nick, text, at: now, source };
      list.push(msg);
      if (list.length > MAX_MESSAGES) list.splice(0, list.length - MAX_MESSAGES);
      return msg;
    },
  };
}

function parseObject(raw: string): Record<string, unknown> | null {
  if (raw.length > CHAT_INPUT_MAX) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** Parses a WebSocket chat payload `{ t: 'send', nick, text }`, enforcing the max input size. */
export function fromClientText(raw: string): ClientChatMessage | null {
  const value = parseObject(raw);
  if (!value || value.t !== 'send') return null;
  if (typeof value.nick !== 'string' || typeof value.text !== 'string') return null;
  return { t: 'send', nick: value.nick, text: value.text };
}

/** Parses an HTTP POST chat payload `{ nick, text }`, enforcing the max input size. */
export function parseChatPost(raw: string): { nick: string; text: string } | null {
  const value = parseObject(raw);
  if (!value || typeof value.nick !== 'string' || typeof value.text !== 'string') return null;
  return { nick: value.nick, text: value.text };
}
