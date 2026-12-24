// Works off the pictures for the texture arrays between the frames, in small steps, so that no
// frame waits for them.
import type { LayerArray, LayerPicture, LayerPress, PressStep } from './blocks/layer-press';
import type { RawGl } from './city-layer';

/** Behind the loading screen nothing moves, and a step may follow the other, ms. */
const LOADING_BUDGET_MS = 8;
/** Layers whose blocks are on their way at the same time. */
const MOST_WAITING = 3;
const HIDDEN_PAGE_PAUSE_MS = 50;

/** upload: pixels to the GPU. encode: starts the encoder too. copy: blocks into the layer. */
export type StepKind = 'upload' | 'encode' | 'copy';
export interface QueueReport {
  layers: number;
  /** Processor time of the steps while the game was running, ms. */
  steps: Record<StepKind, { count: number; totalMs: number; worstMs: number }>;
}

export interface LayerQueue {
  /** Many steps per frame, while the loading screen is up. */
  hurry: boolean;
  add(array: LayerArray, layer: number, picture: LayerPicture): Promise<void>;
  readonly report: QueueReport;
  dispose(): void;
}

interface Task {
  begin(): Generator<PressStep, void, void>;
  done(): void;
}
interface Running {
  steps: Generator<PressStep, void, void>;
  task: Task;
}

const nextTick = (work: () => void): void => {
  if (document.hidden) setTimeout(work, HIDDEN_PAGE_PAUSE_MS);
  else requestAnimationFrame(work);
};

export function createLayerQueue(
  raw: RawGl,
  press: LayerPress,
  schedule: (work: () => void) => void = nextTick,
): LayerQueue {
  const tasks: Task[] = [];
  const waiting: Running[] = [];
  const none = () => ({ count: 0, totalMs: 0, worstMs: 0 });
  const report: QueueReport = {
    layers: 0,
    steps: { upload: none(), encode: none(), copy: none() },
  };
  let active: Running | null = null;
  let scheduled = false;
  let disposed = false;

  /** One step of one layer; null when there is nothing to do but wait. */
  function step(): StepKind | null {
    for (const [i, { steps, task }] of waiting.entries()) {
      if (!steps.next().done) continue;
      waiting.splice(i, 1);
      report.layers++;
      task.done();
      return 'copy';
    }
    if (!active) {
      if (waiting.length >= MOST_WAITING) return null;
      const task = tasks.shift();
      if (!task) return null;
      active = { steps: task.begin(), task };
    }
    const { done, value } = active.steps.next();
    if (done) {
      report.layers++;
      active.task.done();
      active = null;
      return 'encode';
    }
    if (value === 'work') return 'upload';
    waiting.push(active);
    active = null;
    return 'encode';
  }

  function timedStep(): boolean {
    const start = performance.now();
    const kind = step();
    if (!kind) return false;
    if (queue.hurry) return true;
    const spent = performance.now() - start;
    const sum = report.steps[kind];
    sum.count++;
    sum.totalMs += spent;
    sum.worstMs = Math.max(sum.worstMs, spent);
    return true;
  }

  function run(): void {
    scheduled = false;
    if (disposed) return;
    if (press.ready()) {
      const start = performance.now();
      raw(() => {
        while (timedStep() && queue.hurry && performance.now() - start < LOADING_BUDGET_MS);
        if (!active && !waiting.length && !tasks.length) press.rest();
      });
    }
    if (active || waiting.length || tasks.length) wake();
  }

  function wake(): void {
    if (scheduled) return;
    scheduled = true;
    schedule(run);
  }

  const queue: LayerQueue = {
    hurry: true,
    report,
    add: (array, layer, picture) =>
      new Promise(done => {
        tasks.push({ begin: () => press.press(array, layer, picture), done });
        wake();
      }),
    dispose() {
      disposed = true;
      tasks.length = waiting.length = 0;
    },
  };
  return queue;
}
