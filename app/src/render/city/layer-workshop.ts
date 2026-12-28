// Everything that fills texture arrays: the press and its queue, shared by the scanned surfaces and
// the pictures of the map.
import { chooseFamily, type BlockFamily, type LayerKind } from './blocks/block-formats';
import { createLayerPress, type LayerArray } from './blocks/layer-press';
import { pressWorks } from './blocks/press-test';
import type { RawGl } from './city-layer';
import { createLayerQueue, type LayerQueue } from './layer-queue';

/** Without compression a layer takes four times the memory: half the side makes up for it. */
const PLAIN_SHARE = 0.5;
export const REPORT_NAME = 'city texture layers';

export interface LayerSides {
  /** Side of a colour layer, pixels. */
  colour: number;
  /** Side of a relief layer, pixels. */
  pair: number;
}

export interface LayerWorkshop {
  readonly family: BlockFamily;
  readonly sides: LayerSides;
  readonly queue: LayerQueue;
  createArray(kind: LayerKind, layers: number): LayerArray;
  /** GPU memory of all arrays it made, bytes. */
  bytes(): number;
  /** Leaves a measure named `REPORT_NAME` with its numbers in the performance log of the page. */
  report(): void;
  dispose(): void;
}

const pause = (): Promise<void> => new Promise(done => setTimeout(done, 4));

export async function openLayerWorkshop(
  gl: WebGL2RenderingContext,
  raw: RawGl,
  wanted: LayerSides,
  /** Leaves the compression out, to compare. */
  plain = false,
  graphicsLost?: AbortSignal,
): Promise<LayerWorkshop> {
  const opened = performance.now();
  let press = createLayerPress(gl, plain ? 'plain' : chooseFamily(gl));
  if (press.family !== 'plain') {
    const test = pressWorks(gl, press, wanted);
    let works = false;
    try {
      let result = raw(() => test.next());
      while (!result.done) {
        await pause();
        // Even the probe's cleanup would use handles from the previous context.
        if (graphicsLost?.aborted) break;
        result = raw(() => test.next());
      }
      works = result.value === true;
    } catch (error) {
      // The driver refuses a program of the press.
      console.warn('Поверхні без стискання:', error);
    }
    if (!graphicsLost?.aborted) {
      raw(press.rest);
      if (!works) {
        raw(press.dispose);
        press = createLayerPress(gl, 'plain');
      }
    }
  }
  const { family } = press;
  const share = family === 'plain' ? PLAIN_SHARE : 1;
  const sides = { colour: wanted.colour * share, pair: wanted.pair * share };
  const queue = createLayerQueue(raw, press, undefined, graphicsLost);
  let bytes = 0;
  return {
    family,
    sides,
    queue,
    createArray(kind, layers) {
      const array = raw(() => press.createArray(kind, sides[kind], layers));
      bytes += array.bytes;
      return array;
    },
    bytes: () => bytes,
    report() {
      const detail = { family, sides, bytes, ...queue.report };
      performance.measure(REPORT_NAME, { start: opened, end: performance.now(), detail });
    },
    dispose() {
      queue.dispose();
      if (!graphicsLost?.aborted) press.dispose();
    },
  };
}
