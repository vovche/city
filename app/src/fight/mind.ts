// The fighter nobody steers: sees the other one a little late, as people do, and decides in moments.
// The same seed fights the same way. Pure.
import type { Bout } from './bout';
import type { Corner } from './events';
import { NO_ORDERS, stands, type Fighter, type Orders, type Phase } from './fighter';
import { MOVES, type Button, type MoveId } from './moves';

export interface Temper {
  /** How late they see what the other one does, frames. */
  lateF: number;
  /** How much longer they think before they begin something, frames. */
  restsF: number;
  /** Shares of the blows they guard, of the openings they use and of the chains they finish. */
  guards: number;
  /** How much of the time within reach their hands are up before anything comes. */
  covers: number;
  punishes: number;
  chains: number;
  /** How often they go forward rather than wait, 0 … 1. */
  bold: number;
  /** Shares of kicks and of holds among what they begin. */
  kicks: number;
  holds: number;
}

export const TEMPERS = {
  easy: {
    lateF: 28,
    restsF: 30,
    guards: 0.3,
    covers: 0.1,
    punishes: 0.15,
    chains: 0.2,
    bold: 0.35,
    kicks: 0.45,
    holds: 0.05,
  },
  medium: {
    lateF: 15,
    restsF: 5,
    guards: 0.68,
    covers: 0.34,
    punishes: 0.55,
    chains: 0.6,
    bold: 0.55,
    kicks: 0.45,
    holds: 0.1,
  },
  hard: {
    lateF: 9,
    restsF: 0,
    guards: 0.92,
    covers: 0.62,
    punishes: 0.95,
    chains: 0.85,
    bold: 0.75,
    kicks: 0.5,
    holds: 0.14,
  },
} satisfies Record<string, Temper>;
export type Skill = keyof typeof TEMPERS;

interface Sight {
  phase: Phase;
  move: MoveId | null;
  /** How far the seen move is, share of its way to the first blow. */
  low: boolean;
  gap: number;
  y: number;
  /** Its blow has passed: nothing protects it for a moment. */
  spent: boolean;
}

/** Distances at which a punch and a kick land, m. */
const PUNCH_M = 0.98;
const KICK_M = 1.3;
const HOLD_M = 0.95;
/** Share of the openings that get an uppercut from who uses every opening. */
const UPPERCUTS = 0.45;
/** Hands that are up stay up for so long, frames; this share of them low. */
const COVER_F = { least: 12, most: 34 };
const COVERS_LOW = 0.22;
/** Frames between decisions. */
const THINK_F = { least: 9, most: 26 };
/** A chosen way is walked for so long, frames. */
const WAY_F = { least: 14, most: 42 };

export function random(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Mind = (bout: Bout) => Orders;

export function createMind(corner: Corner, temper: Temper, seed: number): Mind {
  const rand = random(seed);
  const between = ({ least, most }: { least: number; most: number }): number =>
    least + Math.floor(rand() * (most - least));
  const seen: Sight[] = [];
  let thinkF = 30;
  let wayF = 0;
  let way = 0;
  let lowF = 0;
  let guardF = 0;
  /** The hands went up before any blow came. */
  let covering = false;
  /** The blow already decided about. */
  let judged: string | null = null;
  let chained = false;

  const look = (other: Fighter, gap: number): Sight => {
    seen.push({
      phase: other.phase,
      move: other.move,
      low: other.low,
      gap,
      y: other.y,
      spent: other.phase === 'attack' && other.spent > 0,
    });
    if (seen.length > temper.lateF) seen.shift();
    return seen[0]!;
  };

  /** What to begin from here. */
  const choose = (gap: number, sight: Sight, open: boolean): Partial<Orders> => {
    if (sight.phase === 'air') {
      if (sight.y > 1.1 || gap > KICK_M) return gap > PUNCH_M ? { forward: 1 } : {};
      return { pressed: gap > PUNCH_M ? 'lk' : rand() < 0.5 ? 'lp' : 'rp' };
    }
    if (gap < HOLD_M && rand() < temper.holds * (sight.phase === 'guarding' ? 2.5 : 1))
      return { pressed: 'hold' };
    // An open chin is what an uppercut is for.
    if (open && gap < PUNCH_M && rand() < temper.punishes * UPPERCUTS)
      return { pressed: 'rp', low: true };
    const kick = gap > PUNCH_M || rand() < temper.kicks;
    const r = rand();
    if (!kick) {
      if (r < 0.42) return { pressed: 'lp' };
      if (r < 0.58) return { pressed: 'rp' };
      if (r < 0.72) return { pressed: 'lp', low: true };
      if (r < 0.86) return { pressed: 'rp', low: true };
      return { pressed: 'rp', forward: 1 };
    }
    if (r < 0.3) return { pressed: 'rk', low: true };
    if (r < 0.41) return { pressed: 'lk', low: true };
    if (r < 0.64) return { pressed: 'rk' };
    if (r < 0.87) return { pressed: 'lk' };
    if (r < 0.95) return { pressed: 'rk', forward: 1 };
    return { pressed: 'rk', forward: -1 };
  };

  return bout => {
    const me = bout.fighters[corner];
    const other = bout.fighters[corner ? 0 : 1];
    const gap = bout.distance();
    const sight = look(other, gap);
    const orders: Orders = { ...NO_ORDERS };
    thinkF--;
    wayF--;
    lowF--;
    guardF--;

    if (me.phase === 'attack' && me.move) {
      const { chain, chainS = 0 } = MOVES[me.move];
      if (!chain || !me.touched) chained = false;
      else if (!chained && me.clipS >= chainS - 0.05) {
        chained = true;
        const ways = Object.keys(chain) as Button[];
        if (rand() < temper.chains) orders.pressed = ways[Math.floor(rand() * ways.length)]!;
      }
      return orders;
    }
    chained = false;
    if (me.phase === 'held') {
      if (me.frames === Math.min(15, temper.lateF - 4) && rand() < temper.guards * 0.6)
        orders.pressed = 'hold';
      return orders;
    }
    if (me.phase === 'down') {
      if (me.frames > 34 + temper.lateF * rand() * 4) orders.guard = true;
      return orders;
    }

    // A blow on its way: guard it, high or low, duck it or step aside.
    const threat = sight.phase === 'attack' && sight.move ? sight.move : null;
    if (threat && judged !== threat && gap < KICK_M + 0.25) {
      judged = threat;
      if (rand() < temper.guards) {
        guardF = 24 + Math.floor(rand() * 12);
        covering = false;
        const { level } = MOVES[threat].blows[0]!;
        // Everybody is fooled by a low one now and then.
        lowF = level === 'low' && rand() < 0.35 + temper.guards * 0.6 ? guardF : 0;
        if (level === 'high' && rand() < 0.16) lowF = guardF;
        else if (rand() < 0.14) orders.side = rand() < 0.5 ? 1 : -1;
      }
    } else if (!threat) judged = null;
    if (guardF > 0) {
      orders.guard = true;
      orders.low = lowF > 0;
      // The other one has finished and stands open.
      if (!covering && sight.phase === 'ready' && rand() < temper.punishes * 0.2) guardF = 0;
      else return orders;
    }

    if (me.phase !== 'ready' || !(stands(other) || other.phase === 'air')) {
      // Somebody on the floor is given room.
      if (me.phase === 'ready' && gap < 1.5) orders.forward = -1;
      return orders;
    }
    if (gap > KICK_M + 0.15) {
      if (wayF <= 0) {
        wayF = between(WAY_F);
        const r = rand();
        way = r < 0.35 + temper.bold * 0.6 ? 1 : r < 0.9 ? 0 : -1;
        if (way === 1 && gap > 1.9 && rand() < temper.bold * 0.6) orders.dash = 1;
        if (way === 0 && rand() < 0.5) orders.side = rand() < 0.5 ? 1 : -1;
      }
      orders.forward = way;
      if (orders.dash && rand() < 0.4) orders.pressed = rand() < 0.5 ? 'rk' : 'rp';
      return orders;
    }
    const open = sight.phase === 'reel' || sight.phase === 'air';
    if (thinkF > 0 && !(open && rand() < temper.punishes * 0.3)) {
      if (!open && rand() < temper.covers * 0.12) {
        guardF = between(COVER_F);
        covering = true;
        lowF = rand() < COVERS_LOW ? guardF : 0;
      }
      orders.forward = wayF > 0 && gap > PUNCH_M ? way : 0;
      return orders;
    }
    thinkF = between(THINK_F) + temper.restsF;
    if (rand() > 0.35 + temper.bold * 0.6 && !open) {
      const r = rand();
      wayF = between(WAY_F);
      way = r < 0.5 ? -1 : 0;
      if (r > 0.75) orders.side = rand() < 0.5 ? 1 : -1;
      else if (r > 0.62) orders.dash = -1;
      return orders;
    }
    return { ...orders, ...choose(gap, sight, open || sight.spent) };
  };
}
