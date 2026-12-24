// Decides how much of the picture a machine can afford, from the measured cost of its frames.
// The ladder has one rung per thing to give up; the governor stands on one rung and moves by one.
// Pure: no clock, no GPU.

/** One thing to give up. */
export interface Rung {
  name: string;
  /** The lowest goes first. */
  priority: number;
  /** Cost of a frame after it was given up, from the cost before, ms. */
  after(costMs: number): number;
  /** Frames shown per this many refreshes of the display from this rung on; absent: unchanged. */
  divisor?: number;
}

/** What two seconds of frames looked like. */
export interface FrameWindow {
  /** 75th percentile of the longer of processor and GPU time of a frame, ms. */
  costMs: number;
  /** One refresh of the display, ms. */
  displayMs: number;
  /** Share of the frames that came later than one and a half times their turn. */
  late: number;
}

export interface GovernorOptions {
  /** Good windows in a row before something comes back; phones wait longer, they heat up. */
  patience: number;
}

export interface Governor {
  /** Rungs given up, from the bottom of the ladder. */
  readonly level: number;
  readonly rungs: readonly Rung[];
  /** Refreshes of the display per frame. */
  readonly divisor: number;
  /** Replaces the ladder, for instance when a feature has joined; keeps the level. */
  setRungs(rungs: readonly Rung[], firstDivisor: number): void;
  /** Judges a window; true when the level has changed. */
  judge(window: FrameWindow): boolean;
}

/** Above this share of its time a frame is in danger, below the other one there is room. */
const DANGER = 0.9;
const ROOM = 0.8;
/** Late frames count against the picture only when it is not cheap: others can be the cause. */
const LATE_SHARE = 0.3;
const LATE_COST = 0.6;
const BAD_WINDOWS = 2;
/** Down again so soon after going up: the rung above is too much, wait longer next time. */
const REGRET_WINDOWS = 15;
const MOST_DOUBLINGS = 5;

export function createGovernor({ patience }: GovernorOptions): Governor {
  let rungs: readonly Rung[] = [];
  let level = 0;
  let firstDivisor = 1;
  let bad = 0;
  let good = 0;
  let sinceUp = Infinity;
  let doublings = 0;

  const divisorAt = (at: number): number => {
    for (let i = at - 1; i >= 0; i--) if (rungs[i]!.divisor) return rungs[i]!.divisor!;
    return firstDivisor;
  };

  /** What a frame would cost with the last rung back; the inverse of `after`, by two probes. */
  function costBefore(costMs: number): number {
    const rung = rungs[level - 1]!;
    // `after` is linear in all rungs: a * cost + b.
    const b = rung.after(0);
    const a = rung.after(1) - b;
    return a > 0 ? (costMs - b) / a : Infinity;
  }

  return {
    get level() {
      return level;
    },
    get rungs() {
      return rungs;
    },
    get divisor() {
      return divisorAt(level);
    },
    setRungs(next, divisor) {
      rungs = [...next].sort((a, b) => a.priority - b.priority);
      firstDivisor = divisor;
      level = Math.min(level, rungs.length);
    },
    judge({ costMs, displayMs, late }) {
      sinceUp++;
      const target = displayMs * divisorAt(level);
      const danger = costMs > target * DANGER || (late > LATE_SHARE && costMs > target * LATE_COST);
      if (danger) {
        good = 0;
        if (++bad < BAD_WINDOWS || level >= rungs.length) return false;
        bad = 0;
        level++;
        if (sinceUp <= REGRET_WINDOWS) doublings = Math.min(doublings + 1, MOST_DOUBLINGS);
        sinceUp = Infinity;
        return true;
      }
      bad = 0;
      const room = level > 0 && costBefore(costMs) < displayMs * divisorAt(level - 1) * ROOM;
      good = room ? good + 1 : 0;
      if (good < patience * 2 ** doublings) return false;
      good = 0;
      level--;
      sinceUp = 0;
      return true;
    },
  };
}
