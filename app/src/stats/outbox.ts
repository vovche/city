// What has not been sent yet, kept in the browser: the window of every open tab and one packet that
// failed. A tab that ends leaves its window behind, and the next start sends it.
import {
  readPacket,
  VISIT_DAYS,
  type About,
  type Opening,
  type Packet,
  type SessionEnd,
  type SessionSummary,
  type Tally,
} from './packet';

export type StatsStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

const PREFIX = 'bell.stats.';
const TAB = `${PREFIX}tab.`;
const FAILED = `${PREFIX}failed`;
const VISITS = `${PREFIX}visits`;
const FIRSTS = `${PREFIX}firsts`;
const MUTE = `${PREFIX}mute`;
/** A tab that has not written for this long is gone; it writes every 30 s, ms. */
const SILENT_MS = 90_000;
/** What is older than this is not worth sending, ms. */
const STALE_MS = 30 * 24 * 3600_000;
const DAY_MS = 24 * 3600_000;

/** The state of one page, written every now and then. */
export interface Kept {
  at: number;
  about: About;
  tally: Tally;
  session: Omit<SessionSummary, 'end'>;
  /** Left or put into the background: no crash. */
  quiet: boolean;
  /** Left for good. */
  closed: boolean;
}

export interface Outbox {
  keep(state: Kept): void;
  /** False when another tab has taken this one for dead and sent its window. */
  owned(): boolean;
  /** Takes the windows of tabs that are gone, as packets. */
  takeLeft(now: number): Packet[];
  keepFailed(packet: Packet): void;
  takeFailed(): Packet | null;
  /** Counts a visit; the first one of a day also tells how many days have passed since the first. */
  visit(now: number): Pick<Opening, 'visit' | 'day'>;
  /** True the first time this browser ever asks about `step`. */
  first(step: string): boolean;
  mute(until: number): void;
  muted(now: number): boolean;
  /** Statistics were switched off: nothing stays behind. */
  clear(): void;
}

/** `tab` names this tab across reloads (sessionStorage): what it left itself is taken at once. */
export function createOutbox(storage: StatsStorage | null, tab: string): Outbox {
  const own = TAB + tab;
  let written = false;

  const read = (key: string): unknown => {
    try {
      return JSON.parse(storage?.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  };
  const write = (key: string, value: unknown): void => {
    try {
      storage?.setItem(key, JSON.stringify(value));
    } catch {
      // Full or forbidden: this part is lost.
    }
  };
  const remove = (key: string): void => {
    try {
      storage?.removeItem(key);
    } catch {
      // Forbidden.
    }
  };
  const keys = (prefix: string): string[] => {
    const found: string[] = [];
    try {
      for (let i = 0; i < (storage?.length ?? 0); i++) {
        const key = storage!.key(i);
        if (key?.startsWith(prefix)) found.push(key);
      }
    } catch {
      // Forbidden.
    }
    return found;
  };

  return {
    keep(state) {
      write(own, state);
      written = read(own) !== null;
    },
    owned: () => !written || read(own) !== null,
    takeLeft(now) {
      const packets: Packet[] = [];
      for (const key of keys(TAB)) {
        const left = read(key) as Partial<Kept> | null;
        const age = now - Number(left?.at);
        // A clock that was set back must not keep a window for ever.
        if (left && key !== own && !left.closed && age >= 0 && age < SILENT_MS) continue;
        remove(key);
        if (!left || !(age < STALE_MS)) continue;
        const end: SessionEnd = left.quiet ? 'normal' : 'crash';
        const { about, tally } = left;
        // Checked like on the server: what an older version wrote may not fit any more.
        const session = { ...left.session, end };
        const packet = readPacket({ v: 1, kind: 'tail', ...about, tally, session });
        if (packet) packets.push(packet);
      }
      return packets;
    },
    keepFailed: packet => write(FAILED, packet),
    takeFailed() {
      const packet = readPacket(read(FAILED));
      remove(FAILED);
      return packet;
    },
    visit(now) {
      const today = Math.floor(now / DAY_MS);
      const known = read(VISITS) as { first?: unknown; seen?: unknown } | null;
      const first = Number(known?.first ?? NaN);
      const day = today - first;
      if (!(day >= 0 && day <= VISIT_DAYS)) {
        write(VISITS, { first: today, seen: today });
        return { visit: 'new', day: 0 };
      }
      const told = known?.seen === today;
      if (!told) write(VISITS, { first, seen: today });
      return { visit: 'back', day: told ? null : day };
    },
    first(step) {
      const known = read(FIRSTS);
      const steps = Array.isArray(known) ? known : [];
      if (steps.includes(step)) return false;
      write(FIRSTS, [...steps, step]);
      // Without a memory every start would look like the first one.
      return read(FIRSTS) !== null;
    },
    mute: until => write(MUTE, until),
    muted(now) {
      const until = read(MUTE);
      return typeof until === 'number' && now < until;
    },
    clear: () => keys(PREFIX).forEach(remove),
  };
}
