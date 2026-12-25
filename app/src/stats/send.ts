// Sends packets behind the back of the game: nobody waits for the answer, a failure is silent.
import type { Outbox } from './outbox';
import type { Packet } from './packet';

const DAY_MS = 24 * 3600_000;
const TOO_MANY = 429;

export type Send = (packet: Packet) => Promise<void>;

/** When the daily limits of the server start again: midnight UTC. */
export const nextDay = (now: number): number => (Math.floor(now / DAY_MS) + 1) * DAY_MS;

export function createSend(
  url: string,
  outbox: Outbox,
  request: typeof fetch = fetch,
  now: () => number = Date.now,
): Send {
  const post = async (packet: Packet): Promise<void> => {
    let status = 0;
    try {
      const response = await request(url, {
        method: 'POST',
        body: JSON.stringify(packet),
        // A plain text needs no extra request that asks for permission first.
        headers: { 'content-type': 'text/plain' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        keepalive: true,
        priority: 'low',
      });
      status = response.status;
    } catch {
      // Offline or blocked.
    }
    if (status === TOO_MANY) outbox.mute(nextDay(now()));
    else if (status === 0 || status >= 500) outbox.keepFailed(packet);
  };
  return async packet => {
    if (outbox.muted(now())) return;
    const failed = outbox.takeFailed();
    await Promise.all([post(packet), failed && post(failed)]);
  };
}
