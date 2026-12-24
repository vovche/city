// Keeps the tiles around the player in step with `page-policy.ts`: several requests at the same
// time, the most needed first, the old tile until the new one is there.
import type { TileVariant } from '../render/world';
import { RETRY_BASE_MS, RETRY_MAX_MS, type CityStreamStats } from './city-streamer';
import {
  boxDistance,
  edgeDistance,
  fitFar,
  planPages,
  wantedVariant,
  withFar,
  type PageFocus,
  type PageReach,
  type PageTile,
} from './page-policy';

/** What the game asks of a streamer, whichever renderer it feeds. */
export interface TileStreamer {
  /** Every frame; most calls do nothing. */
  update(nowMs: number): void;
  stats(): CityStreamStats;
  stop(): void;
}

export interface PageStreamerOptions {
  tiles: readonly PageTile[];
  /** Tiles that are shown; the loader keeps it. */
  shown: ReadonlyMap<string, TileVariant>;
  /** Null until the player is somewhere. */
  focus(): PageFocus | null;
  reach(): PageReach;
  /** Same promise as for the classic streamer: true, false (failed) or 'superseded'. */
  load(id: string, variant: TileVariant, isCurrent: () => boolean): Promise<boolean | 'superseded'>;
  unload(id: string): void;
  /** Bytes the tiles take, and what they may take. */
  bytes(): number;
  limitBytes: number;
  /** Tiles in the making at the same time. */
  parallel: number;
  /** Hears how far the town reaches without a hole, m. */
  onEdge(distance: number): void;
  /** Once, when nothing is missing any more. */
  onComplete(): void;
}

export interface PageStreamer extends TileStreamer {
  start(): void;
  /** Resolves when no tile within `distance` metres is missing, or after `timeoutMs`. */
  around(distance: number, timeoutMs: number): Promise<void>;
}

/** Between two looks at the map; a finished tile looks at once, ms. */
const TICK_MS = 250;
/** Without frames (hidden tab, frozen page) the clock ticks by itself, ms. */
const TIMER_MS = 500;
const MAX_FAILURES = 3;
/** The player was put somewhere else: nothing on its way counts any more, m. */
const JUMP_M = 400;

export function createPageStreamer(options: PageStreamerOptions): PageStreamer {
  const { tiles, shown } = options;
  const byId = new Map(tiles.map(tile => [tile.id, tile]));
  const coming = new Map<string, TileVariant>();
  const failures = new Map<string, number>();
  const retryAt = new Map<string, number>();
  let far = Infinity;
  let lastTick = -Infinity;
  let lastX = NaN;
  let lastZ = NaN;
  let missing = 0;
  let complete = false;
  let stopped = true;
  let timer: ReturnType<typeof setInterval> | null = null;
  let wake: (() => void)[] = [];

  const reaches = (): PageReach => {
    const full = options.reach();
    far = fitFar(Math.min(far, full.far), full.far, options.bytes(), options.limitBytes);
    return withFar(full, far);
  };

  async function fetchTile(id: string, variant: TileVariant): Promise<void> {
    coming.set(id, variant);
    const { bounds } = byId.get(id)!;
    const isCurrent = (): boolean => {
      const focus = options.focus();
      if (stopped || !focus) return false;
      const wanted = wantedVariant(bounds, variant, focus, withFar(options.reach(), far));
      // A detailed tile is fine where the light one would do; the next look changes it back.
      return wanted === variant || (wanted === 'far' && !shown.has(id));
    };
    let ok: boolean | 'superseded' = false;
    try {
      ok = await options.load(id, variant, isCurrent);
    } catch (error) {
      console.warn(`tile ${id}: ${String(error)}`);
    } finally {
      coming.delete(id);
      if (ok === true) failures.delete(id);
      else if (ok === false) setAside(id);
      if (!stopped) look(performance.now());
    }
  }

  /** The third failure in a row lets a tile rest, longer each time. */
  function setAside(id: string): void {
    const count = (failures.get(id) ?? 0) + 1;
    failures.set(id, count);
    if (count < MAX_FAILURES) return;
    const pause = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (count - MAX_FAILURES));
    retryAt.set(id, performance.now() + pause);
  }
  function rests(id: string, now: number): boolean {
    const at = retryAt.get(id);
    if (at === undefined) return false;
    if (now < at) return true;
    retryAt.delete(id);
    return false;
  }

  function look(now: number): void {
    const focus = options.focus();
    if (!focus || stopped) return;
    lastTick = now;
    lastX = focus.x;
    lastZ = focus.z;
    const plan = planPages(tiles, shown, focus, reaches());
    for (const id of plan.drop) if (!coming.has(id)) options.unload(id);
    missing = 0;
    for (const { id, variant } of plan.load) {
      if (rests(id, now)) continue;
      missing++;
      if (coming.has(id) || coming.size >= options.parallel) continue;
      void fetchTile(id, variant);
    }
    options.onEdge(edgeDistance(tiles, shown, focus.x, focus.z, far));
    for (const check of wake) check();
    if (missing || coming.size || complete) return;
    complete = true;
    options.onComplete();
  }

  return {
    update(now) {
      if (stopped) return;
      const focus = now - lastTick < TICK_MS ? options.focus() : null;
      const jumped =
        focus !== null && Math.abs(focus.x - lastX) + Math.abs(focus.z - lastZ) > JUMP_M;
      if (jumped || now - lastTick >= TICK_MS) look(now);
    },
    start() {
      stopped = false;
      timer ??= setInterval(() => {
        const now = performance.now();
        if (now - lastTick >= TIMER_MS) look(now);
      }, TIMER_MS);
      look(performance.now());
    },
    stop() {
      stopped = true;
      if (timer) clearInterval(timer);
      timer = null;
      for (const check of wake) check();
    },
    stats() {
      let near = 0;
      for (const variant of shown.values()) if (variant === 'near') near++;
      return { loaded: shown.size, near, far: shown.size - near, deferred: missing };
    },
    around(distance, timeoutMs) {
      return new Promise(resolve => {
        const finish = (): void => {
          clearTimeout(timeout);
          wake = wake.filter(other => other !== check);
          resolve();
        };
        const check = (): void => {
          const focus = options.focus();
          const whole =
            focus !== null &&
            tiles.every(
              ({ id, bounds }) =>
                shown.has(id) ||
                failures.has(id) ||
                boxDistance(bounds, focus.x, focus.z) > distance,
            );
          if (whole || stopped) finish();
        };
        const timeout = setTimeout(finish, timeoutMs);
        wake.push(check);
        check();
      });
    },
  };
}
