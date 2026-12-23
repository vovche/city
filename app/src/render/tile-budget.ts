import type { Scene } from '@babylonjs/core/scene';

/** Main-thread budget for per-tile finishing work, so one tile never costs a whole frame. */
export const TILE_FRAME_BUDGET_MS = 4;

export interface BudgetClock {
  now(): number;
  /** resolves at the start of the next frame (or soon after, without a renderer) */
  nextFrame(): Promise<void>;
}

const FALLBACK_FRAME_MS = 16;

export const realClock: BudgetClock = {
  now: () => performance.now(),
  nextFrame: () =>
    new Promise<void>(resolve => {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
      else setTimeout(resolve, FALLBACK_FRAME_MS);
    }),
};

const PAUSED_RENDER_TIMEOUT_MS = 100;

function afterRender(scene: Scene): Promise<void> {
  return new Promise((resolve, reject) => {
    const rendered = scene.onAfterRenderObservable.add(() => finish());
    const disposed = scene.onDisposeObservable.add(() => finish(true));
    const timeout = setTimeout(finish, PAUSED_RENDER_TIMEOUT_MS);
    function finish(cancelled = false): void {
      clearTimeout(timeout);
      scene.onAfterRenderObservable.remove(rendered);
      scene.onDisposeObservable.remove(disposed);
      if (cancelled) reject(new Error('Scene disposed during tile preparation'));
      else resolve();
    }
  });
}

const tileWorkFrames = new WeakMap<Scene, number>();

const activeImports = new WeakMap<Scene, number>();

/** Probe scheduling includes pending city imports, even across otherwise idle frames. */
export function didTileWorkThisFrame(scene: Scene): boolean {
  return (
    !scene.isDisposed &&
    (activeImports.has(scene) || tileWorkFrames.get(scene) === scene.getFrameId())
  );
}

/** Per-tile handles share one scene slice, including late binds from earlier tiles. */
export class TileBudget {
  private static readonly slices = new WeakMap<
    Scene,
    { frameId: number; spent: number; allowance: number; drainFrame: number; drainLimit: number }
  >();
  private readonly slice;
  private frameId: number;

  constructor(
    private readonly scene: Scene,
    private readonly budgetMs: () => number = () => TILE_FRAME_BUDGET_MS,
    private readonly clock: BudgetClock = {
      now: realClock.now,
      nextFrame: () => afterRender(scene),
    },
  ) {
    this.frameId = scene.getFrameId();
    this.slice = TileBudget.slices.get(scene) ?? {
      frameId: this.frameId,
      spent: 0,
      drainFrame: -1,
      drainLimit: 0,
      allowance: Math.min(TILE_FRAME_BUDGET_MS, budgetMs()),
    };
    TileBudget.slices.set(scene, this.slice);
  }

  private syncFrame(): void {
    this.frameId = this.scene.getFrameId();
    if (this.slice.frameId !== this.frameId) {
      // Babylon advances the id before drawing. The passive drain still belongs to
      // the publication interval, including any work another handle did before render.
      if (this.slice.drainFrame === this.frameId)
        this.slice.drainLimit = this.slice.allowance - this.slice.spent;
      this.slice.frameId = this.frameId;
      this.slice.allowance = Math.min(TILE_FRAME_BUDGET_MS, this.budgetMs());
      this.slice.spent = 0;
    }
  }

  private hasSliceTime(): boolean {
    return this.slice.spent === 0 || this.slice.spent < this.slice.allowance;
  }

  /** Passive render callbacks never wait on a promise or a paused-render timeout. */
  hasTime(): boolean {
    this.syncFrame();
    return (
      this.hasSliceTime() &&
      (this.slice.drainFrame !== this.frameId || this.slice.spent < this.slice.drainLimit)
    );
  }

  /** Check before starting work. Only an exhausted slice or explicit yield allocates a promise. */
  checkpoint(force = false): Promise<void> | undefined {
    if (this.scene.isDisposed) throw new Error('Scene disposed during tile preparation');
    const previous = this.frameId;
    this.syncFrame();
    if (!this.hasSliceTime() || (force && previous === this.frameId)) {
      const frame = this.frameId;
      return this.clock.nextFrame().then(() => {
        if (this.scene.isDisposed) throw new Error('Scene disposed during tile preparation');
        // Only a paused renderer (or a test clock) needs fallback progress.
        // A real render may already have spent this frame's slice on bound materials.
        if (frame === this.scene.getFrameId()) {
          this.slice.spent = 0;
          this.slice.allowance = Math.min(TILE_FRAME_BUDGET_MS, this.budgetMs());
        }
        return this.checkpoint();
      });
    }
  }

  /** Keep probes deferred during I/O without charging elapsed time to the CPU budget. */
  async trackImport<T>(load: () => Promise<T>): Promise<T> {
    activeImports.set(this.scene, (activeImports.get(this.scene) ?? 0) + 1);
    try {
      return await load();
    } finally {
      const remaining = activeImports.get(this.scene)! - 1;
      if (remaining) activeImports.set(this.scene, remaining);
      else activeImports.delete(this.scene);
    }
  }

  /** For async work only its synchronous launch is charged. */
  charge<T, R>(item: T, work: (item: T) => R, phase?: 'publication'): R {
    // An import may span renders without an intervening checkpoint.
    this.syncFrame();
    tileWorkFrames.set(this.scene, this.frameId);
    const start = this.clock.now();
    try {
      return work(item);
    } finally {
      this.slice.spent += this.clock.now() - start;
      if (phase === 'publication') this.slice.drainFrame = this.frameId + 1;
    }
  }
}

/**
 * Runs `work` over `items`, yielding to the next frame whenever `budgetMs` of the current frame is
 * spent. Always makes progress (at least one item per frame). Returns the number of frames used.
 */
export async function runBudgeted<T>(
  items: readonly T[],
  work: (item: T) => void,
  budgetMs: number | TileBudget = TILE_FRAME_BUDGET_MS,
  clock: BudgetClock = realClock,
): Promise<number> {
  let frames = 1;
  if (typeof budgetMs !== 'number') {
    for (const item of items) {
      const wait = budgetMs.checkpoint();
      if (wait) {
        await wait;
        frames++;
      }
      budgetMs.charge(item, work);
    }
    return frames;
  }
  let started = clock.now();
  for (const item of items) {
    work(item);
    if (clock.now() - started >= budgetMs) {
      await clock.nextFrame();
      frames++;
      started = clock.now();
    }
  }
  return frames;
}
