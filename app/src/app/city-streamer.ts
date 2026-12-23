// Drives radius streaming of the OSM city around the player: one planning tick every `tickMs`,
// unloads immediately and loads the highest-priority tiles sequentially so a frame is never
// blocked by more than one import. Pure policy lives in stream-policy.ts; this class owns timing
// and the loaded set.
import {
  DEFAULT_TICK_MS,
  planStreaming,
  type TileInfo,
  type TileVariant,
  type StreamTuning,
} from './stream-policy';

export interface CityStreamerOptions {
  tiles: readonly TileInfo[];
  /** tiles already in memory when streaming starts (the spawn tile) */
  initialLoaded?: ReadonlyMap<string, TileVariant>;
  /** the player's position; undefined before the game has started */
  getPosition(): { x: number; z: number } | undefined;
  /**
   * Loads one tile and returns whether it is now in memory. When the tile is already loaded in
   * another variant, the old one must stay visible until the new one is ready and be replaced by
   * it atomically (`LoadedWorld.loadChunk` does this); a failed call must leave the old one alone.
   * Check isCurrent immediately before publication. Return 'superseded' for discarded preparation
   * so cancellation neither consumes nor resets the retry budget.
   */
  load(id: string, variant: TileVariant, isCurrent: () => boolean): Promise<boolean | 'superseded'>;
  unload(id: string): void;
  tuning: StreamTuning;
  /**
   * Live tuning override, read on every planning tick (quality switches re-cap the radii to
   * the new view distance). Falls back to `tuning` when absent.
   */
  getTuning?: () => StreamTuning;
  /** ms between streaming checks */
  tickMs?: number;
  /** one tile step, m: `worldComplete` waits for the near radius plus a tile */
  stepM?: number;
  /** called once, when every tile inside the near radius (plus a step) is loaded */
  onComplete?(): void;
  onProblem?(message: string): void;
  /** yields a frame between sequential loads; replaced in tests without requestAnimationFrame */
  yieldFrame?: () => Promise<void>;
  /** duration of the previous rendered frame, ms; slow frames defer new imports */
  getLastFrameMs?(): number;
}

export interface CityStreamStats {
  /** live tiles */
  loaded: number;
  near: number;
  far: number;
  /** tiles the last plan wanted but the concurrency limit deferred */
  deferred: number;
}

// Hidden tabs can suspend animation frames while a revision waits for the batch.
const FRAME_FALLBACK_MS = 250;
const frame = (): Promise<void> =>
  new Promise<void>(resolve => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 0);
      return;
    }
    const timeout = setTimeout(() => {
      cancelAnimationFrame(handle);
      resolve();
    }, FRAME_FALLBACK_MS);
    const handle = requestAnimationFrame(() => {
      clearTimeout(timeout);
      resolve();
    });
  });

/**
 * A tile that fails this many times in a row is set aside so `worldComplete` cannot hang on it,
 * then retried after a growing pause (`RETRY_BASE_MS` doubling up to `RETRY_MAX_MS`), never forever.
 */
const MAX_FAILURES = 3;
export const RETRY_BASE_MS = 5_000;
export const RETRY_MAX_MS = 60_000;

/**
 * A slow frame defers imports, but never longer than this since the last real tick: a device that
 * cannot hold 25 FPS still gets one import per `STARVATION_MS` instead of no streaming at all.
 */
export const STARVATION_MS = 2_000;

/**
 * The previous frame was longer than this: start no import at all on this tick. The tick is not
 * consumed, so the very next frame after the hitch tries again instead of waiting `tickMs`.
 */
export const SLOW_FRAME_MS = 40;

/** Between this and `SLOW_FRAME_MS` only one import starts per tick instead of `maxConcurrent`. */
export const TIGHT_FRAME_MS = 24;

/** Ignore sub-metre focus jitter when recovering a heading between planning ticks. */
const HEADING_NOISE_M = 0.5;

export class CityStreamer {
  private readonly loaded = new Map<string, TileVariant>();
  private readonly tickMs: number;
  private readonly yieldFrame: () => Promise<void>;
  private lastTickMs: number;
  private lastSample: { x: number; z: number; atMs: number } | null = null;
  /** time of the last real tick, or of the first update before any: the slow-frame budget clock */
  private starvedSince: number | null = null;
  private lifetime = 0;
  private stopped = false;
  private busy = false;
  private paused = false;
  private batch?: Promise<void>;
  private complete = false;
  private deferred = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** consecutive load failures per tile, and tiles given up on after `MAX_FAILURES` */
  private readonly failures = new Map<string, number>();
  /** tiles set aside after `MAX_FAILURES`: when they may be tried again, and how many times so far */
  private readonly retryAt = new Map<string, number>();
  private readonly retryRounds = new Map<string, number>();
  private clockMs = 0;

  constructor(private readonly options: CityStreamerOptions) {
    this.tickMs = options.tickMs ?? DEFAULT_TICK_MS;
    this.yieldFrame = options.yieldFrame ?? frame;
    this.lastTickMs = Number.NEGATIVE_INFINITY;
    for (const [id, variant] of options.initialLoaded ?? []) this.loaded.set(id, variant);
  }

  /** Call every rendered frame; it does nothing until the next tick is due. */
  update(nowMs: number): void {
    if (this.stopped) return;
    if (this.paused || this.busy || nowMs - this.lastTickMs < this.tickMs) return;
    // A frame over the budget is usually the tail of the previous import; another GLB on top of it
    // would turn one hitch into a freeze. Leave `lastTickMs` alone so recovery starts immediately.
    // Budget, not a switch: after `STARVATION_MS` without a tick one import goes through anyway.
    // The clock starts at the first update, so a slow start waits once, like any other hitch.
    this.starvedSince ??= nowMs;
    if (this.lastFrameMs() > SLOW_FRAME_MS && nowMs - this.starvedSince < STARVATION_MS) return;
    this.lastTickMs = nowMs;
    this.starvedSince = nowMs;
    this.batch = this.run(nowMs).catch((error: unknown) => {
      this.options.onProblem?.(`Стрімінг міста: ${String(error)}`);
      this.busy = false;
    });
  }

  /**
   * Starts a timer so streaming also advances without a render loop (frozen capture pages).
   * The render loop may keep calling `update`; the tick interval keeps both from doubling work.
   */
  start(): void {
    if (this.timer !== null) return;
    this.stopped = false;
    this.update(performance.now());
    this.timer = setInterval(() => this.update(performance.now()), this.tickMs);
  }

  stop(): void {
    this.stopped = true;
    this.lifetime++;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  /** Wait for in-flight Babylon work, then exclude both the timer and frame callbacks.
   * Callers validate the grid before the switch. A corrected file gets a clean retry budget. */
  async withPaused<T>(change: () => Promise<T>): Promise<T> {
    if (this.paused) throw new Error('Уже триває заміна карти.');
    this.paused = true;
    try {
      await this.batch;
      const result = await change();
      this.failures.clear();
      this.retryAt.clear();
      this.retryRounds.clear();
      return result;
    } finally {
      this.paused = false;
    }
  }

  /** Loaded tiles right now, for HUD/debug stats. */
  stats(): CityStreamStats {
    let near = 0;
    let far = 0;
    for (const variant of this.loaded.values()) {
      if (variant === 'near') near++;
      else far++;
    }
    return { loaded: this.loaded.size, near, far, deferred: this.deferred };
  }

  private async run(nowMs: number): Promise<void> {
    const position = this.options.getPosition() ?? this.lastSample;
    if (!position) return;
    this.clockMs = nowMs;
    const sample = { x: position.x, z: position.z, atMs: nowMs };
    const previous = this.lastSample;
    this.lastSample = sample;
    const elapsed = previous ? (nowMs - previous.atMs) / 1000 : 0;
    const velocity =
      previous && elapsed > 0
        ? { x: (sample.x - previous.x) / elapsed, z: (sample.z - previous.z) / elapsed }
        : undefined;

    const lifetime = this.lifetime;
    this.busy = true;
    try {
      const tuning = this.currentTuning();
      const plan = planStreaming({
        tiles: this.options.tiles.filter(tile => !this.isSetAside(tile.id)),
        loaded: this.loaded,
        position: sample,
        velocity,
        tuning,
      });
      // One import per tick while frames are merely tight: two GLB parses in one frame turn a
      // 30 FPS device into a stutter. A starved tick (slow frames) is also a single import.
      const limit = this.lastFrameMs() > TIGHT_FRAME_MS ? 1 : Math.max(1, tuning.maxConcurrent);
      const batch = plan.load.slice(0, limit);
      this.deferred = plan.load.length - batch.length;
      // A tile changing variant keeps its old variant until the new one is in: `load` imports the
      // replacement beside it and the loader drops the old one in the same task (no hole of sky,
      // not even for the frames an import takes). Only the batch is swapped, never the whole ring.
      const swapping = new Set(plan.load.map(item => item.id));
      for (const id of plan.unload) {
        if (!swapping.has(id)) this.unloadTile(id);
      }
      for (const item of batch) {
        const tile = this.options.tiles.find(tile => tile.id === item.id)!;
        const isCurrent = () => {
          if (lifetime !== this.lifetime) return false;
          const position = this.options.getPosition() ?? sample;
          const x = position.x - sample.x;
          const z = position.z - sample.z;
          // Preserve the planned cone at rest. For fresh displacement only direction matters:
          // the fast driving limit defers new promotions, not ones already admitted.
          const heading = Math.hypot(x, z) > HEADING_NOISE_M ? { x, z } : velocity;
          const live = planStreaming({
            tiles: [tile],
            loaded: this.loaded,
            position,
            velocity: heading,
            tuning: { ...this.currentTuning(), fastSpeedKmh: Infinity },
          });
          return live.load[0]?.variant === item.variant;
        };
        if (!isCurrent()) continue;
        let ok = false;
        let superseded = false;
        try {
          const result = await this.options.load(item.id, item.variant, isCurrent);
          superseded = result === 'superseded';
          ok = result === true;
        } catch (error) {
          this.options.onProblem?.(
            `Завантаження тайла «${item.id}»: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        if (ok) {
          this.loaded.set(item.id, item.variant);
          this.failures.delete(this.failureKey(item.id, item.variant));
          this.retryRounds.delete(item.id);
        } else if (!superseded) {
          // A failed swap leaves the old variant in place: nothing to bring back.
          this.recordFailure(item.id, item.variant);
        }
        await this.yieldFrame();
      }
      if (lifetime !== this.lifetime) return;
      if (!this.complete && this.nearComplete(sample, tuning)) {
        this.complete = true;
        this.options.onComplete?.();
      }
    } finally {
      this.busy = false;
    }
  }

  private failureKey(id: string, variant: TileVariant): string {
    return `${id}:${variant}`;
  }

  /** Counts a failure per (tile, variant); the third in a row sets the tile aside for a while. */
  private recordFailure(id: string, variant: TileVariant): void {
    const key = this.failureKey(id, variant);
    const failed = (this.failures.get(key) ?? 0) + 1;
    this.failures.set(key, failed);
    if (failed < MAX_FAILURES) return;
    this.failures.delete(key);
    const round = this.retryRounds.get(id) ?? 0;
    this.retryRounds.set(id, round + 1);
    const pause = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** round);
    this.retryAt.set(id, this.clockMs + pause);
    this.options.onProblem?.(
      `Тайл «${id}» (${variant}): ${failed} невдалих завантажень поспіль, повтор через ${Math.round(pause / 1000)} с`,
    );
  }

  /** A tile is set aside until its retry time; afterwards it is planned like any other. */
  private isSetAside(id: string): boolean {
    const at = this.retryAt.get(id);
    if (at === undefined) return false;
    if (this.clockMs >= at) {
      this.retryAt.delete(id);
      return false;
    }
    return true;
  }

  private unloadTile(id: string): void {
    try {
      this.options.unload(id);
      this.loaded.delete(id);
    } catch (error) {
      this.options.onProblem?.(
        `Вивантаження тайла «${id}»: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Previous frame duration, ms; an absent or broken source counts as a healthy frame. */
  private lastFrameMs(): number {
    const value = this.options.getLastFrameMs?.() ?? 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  private currentTuning(): StreamTuning {
    return this.options.getTuning?.() ?? this.options.tuning;
  }

  /** Near tiles are full. The one-tile buffer only extends to the live request radius. */
  private nearComplete(at: { x: number; z: number }, tuning: StreamTuning): boolean {
    const near = tuning.nearRadius;
    // Region tiles can be wider than the remaining view distance. Waiting on a
    // tile that the planner cannot request would keep worldComplete pending forever.
    const reach = Math.min(near + (this.options.stepM ?? 0), tuning.farRadius);
    for (const tile of this.options.tiles) {
      if (this.isSetAside(tile.id)) continue;
      const distance = Math.hypot(tile.centre[0] - at.x, tile.centre[1] - at.z);
      if (distance > reach) continue;
      const variant = this.loaded.get(tile.id);
      if (variant === undefined) return false;
      if (distance <= near && variant !== 'near') return false;
    }
    return true;
  }
}
