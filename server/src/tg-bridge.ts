// Optional Telegram Bot API bridge helpers for GlobalChat. No secrets are stored in code.
import { cleanNick, cleanChat } from '../../app/src/net/protocol';
import type { GlobalMessage } from './chat';

export const TG_SECRET_MIN = 16;
const TG_TIMEOUT_MS = 5_000;

export interface TgEnv {
  TG_BOT_TOKEN?: string;
  TG_CHAT_ID?: string;
  TG_WEBHOOK_SECRET?: string;
}

export interface TelegramMessage {
  nick: string;
  text: string;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function tgConfigured(env: TgEnv): boolean {
  return Boolean(env.TG_BOT_TOKEN?.trim() && env.TG_CHAT_ID?.trim());
}

/** Constant-time SHA-256 comparison for Telegram's webhook secret header. */
export async function verifyWebhookSecret(
  header: string | null,
  secret: string | undefined,
): Promise<boolean> {
  if (!header || !secret || secret.length < TG_SECRET_MIN) return false;
  const digest = async (text: string): Promise<Uint8Array> =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([digest(header), digest(secret)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]!), 0) === 0;
}

/**
 * Extracts a safe `{ nick, text }` from a Telegram update's `message` or `channel_post`
 * only when it comes from `allowedChatId`, contains text, and is not from a bot.
 */
export function parseTelegramUpdate(body: unknown, allowedChatId: string): TelegramMessage | null {
  const allowed = allowedChatId.trim();
  if (!allowed || !isObject(body)) return null;
  const msg = isObject(body.message)
    ? body.message
    : isObject(body.channel_post)
      ? body.channel_post
      : null;
  if (!msg || !isObject(msg.chat)) return null;
  const chatId = msg.chat.id;
  if (chatId === undefined || chatId === null || String(chatId) !== allowed) return null;
  if (typeof msg.text !== 'string') return null;
  const from = isObject(msg.from) ? msg.from : null;
  if (from?.is_bot === true) return null;

  const text = cleanChat(msg.text);
  if (!text) return null;
  const candidates = [from?.first_name, from?.username, msg.chat.title, 'Telegram'];
  let nick: string | null = null;
  for (const candidate of candidates) {
    nick = cleanNick(candidate);
    if (nick) break;
  }
  return nick ? { nick, text } : null;
}

/** Sends a web chat message to the configured Telegram chat; never throws or logs the token. */
export async function sendToTelegram(
  env: TgEnv,
  msg: GlobalMessage,
  fetchFn: (url: string, init?: RequestInit) => Promise<Response> = fetch,
): Promise<boolean> {
  const token = env.TG_BOT_TOKEN?.trim();
  const chatId = env.TG_CHAT_ID?.trim();
  if (!token || !chatId) return false;
  try {
    const response = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `${msg.nick}: ${msg.text}`,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(TG_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}
