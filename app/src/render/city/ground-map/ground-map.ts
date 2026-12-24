// The ground map in the game: keeps the blocks around the eye on the GPU, one picture per frame.
import { FRAME } from '../../light/frame-block';
import type { CityContext, CityLayer } from '../city-layer';
import { resetUnpacking } from '../gl-program';
import { UNIT } from '../texture-units';
import { BLOCKS, LEVELS, coverGrid, nextBlock, readyReach, slotOf } from './cover-levels';
import { createAnswers, type GroundAnswers } from './ground-map-answers';
import type { CoverBlock, GroundMapReply, GroundMapRequest } from './ground-map-worker';

/** Blocks that may wait for the GPU: every frame takes one picture of at most 87 kB. */
const WAITING = 4;
/** The eye has to move this far before the lists are looked through again, m. */
const STEP_M = 2;
/** Blocks the worker may owe us. */
const ON_THE_WAY = 3;
/** Layer of the kinds and rows of the finest level. */
export const DETAIL_LAYER = LEVELS;

export interface GroundMap extends CityLayer, GroundAnswers {
  /** For `renderer.setMap('uGroundMap', ...)`. */
  readonly texture: WebGLTexture;
  readonly stats: GroundMapStats;
}
export interface GroundMapStats {
  blocks: number;
  planMs: number;
  paintMs: number;
  /** Longest time one block took in the worker, and one frame of uploads on the main thread. */
  worstBlockMs: number;
  worstUploadMs: number;
  uploadMs: number;
  /** Milliseconds from the start to a complete map around the eye; 0 before. */
  completeMs: number;
  gpuBytes: number;
}

export type GroundMapFiles = Omit<Extract<GroundMapRequest, { type: 'start' }>, 'type' | 'lean'>;

export function createGroundMap(
  { gl, frame, lean, raw }: CityContext,
  files: GroundMapFiles,
  onProblem: (message: string) => void,
): GroundMap {
  const grid = coverGrid(lean);
  const { side, blockSide } = grid;
  const mipLevels = Math.log2(blockSide) + 1;
  const texture = raw(createTexture);
  const slots = Array.from({ length: LEVELS }, () =>
    Array.from({ length: BLOCKS * BLOCKS }, () => ({ bx: NaN, bz: NaN, loaded: false })),
  );
  const answers = createAnswers(grid);
  const queue: CoverBlock[] = [];
  const began = performance.now();
  const stats: GroundMapStats = {
    blocks: 0,
    planMs: 0,
    paintMs: 0,
    worstBlockMs: 0,
    worstUploadMs: 0,
    uploadMs: 0,
    completeMs: 0,
    gpuBytes: Math.round((side * side * 4 * (LEVELS + 1) * 4) / 3),
  };
  /** Block whose rows are on the GPU while its cover waits for the next frame. */
  let detailSent: CoverBlock | null = null;
  let onTheWay = 0;
  let broken = false;
  let changed = true;
  let eyeX = NaN;
  let eyeZ = NaN;

  const worker = new Worker(new URL('./ground-map-worker.ts', import.meta.url), {
    type: 'module',
  });
  const post = (message: GroundMapRequest) => worker.postMessage(message);
  post({ type: 'start', lean, ...files });
  worker.onmessage = ({ data }: MessageEvent<GroundMapReply>) => {
    if ('error' in data) return stop(data.error);
    onTheWay--;
    answers.addCells(data.cells);
    queue.push(data.block);
    if (eyeX === eyeX) ask();
  };
  worker.onerror = event => stop(event.message);

  function stop(reason: string): void {
    broken = true;
    worker.terminate();
    onProblem(`Карта дворів: ${reason}`);
  }

  function createTexture(): WebGLTexture {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, made);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mipLevels, gl.RGBA8, side, side, LEVELS + 1);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return made;
  }

  const asked = (level: number, slot: number, bx: number, bz: number): boolean => {
    const held = slots[level]![slot]!;
    return held.bx === bx && held.bz === bz;
  };
  const loadedIn = slots.map(
    level => (slot: number, bx: number, bz: number) =>
      level[slot]!.loaded && level[slot]!.bx === bx && level[slot]!.bz === bz,
  );

  function ask(): void {
    while (!broken && onTheWay < ON_THE_WAY && queue.length < WAITING) {
      const next = nextBlock(grid, eyeX, eyeZ, asked);
      if (!next) {
        if (!onTheWay && !queue.length && !stats.completeMs) {
          stats.completeMs = performance.now() - began;
          performance.mark('ground-map', { detail: { ...stats } });
        }
        return;
      }
      const slot = slotOf(next.bx, next.bz);
      const held = slots[next.level]![slot]!;
      // Its old picture is about to be painted over: from now on nobody may read it.
      [held.bx, held.bz, held.loaded] = [next.bx, next.bz, false];
      if (next.level === 0) answers.forget(slot);
      changed = true;
      onTheWay++;
      post({ type: 'block', ...next });
    }
  }

  /** Sends one picture of a block, its rows first; true when the block is done with. */
  function upload(block: CoverBlock): boolean {
    const { level, bx, bz, cover, detail } = block;
    const slot = slotOf(bx, bz);
    if (!asked(level, slot, bx, bz)) return true;
    const x = (slot % BLOCKS) * blockSide;
    const y = Math.floor(slot / BLOCKS) * blockSide;
    const send = (layer: number, mip: number, data: Uint8Array): void => {
      const size = blockSide >> mip;
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        mip,
        x >> mip,
        y >> mip,
        layer,
        size,
        size,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      );
    };
    if (detail && detailSent !== block) {
      send(DETAIL_LAYER, 0, detail);
      detailSent = block;
      return false;
    }
    cover.forEach((data, mip) => send(level, mip, data));
    slots[level]![slot]!.loaded = true;
    changed = true;
    stats.blocks++;
    stats.planMs += block.planMs;
    stats.paintMs += block.paintMs;
    stats.worstBlockMs = Math.max(stats.worstBlockMs, block.planMs + block.paintMs);
    if (level === 0) answers.keep(block);
    return true;
  }

  /** The windows of the levels in the frame block; the next frame draws with them. */
  function writeWindows(): void {
    for (let n = 0; n < LEVELS; n++) {
      const level = grid.levels[n]!;
      const at = FRAME.cover + n * 4;
      frame.values[at] = level.texelM;
      frame.values[at + 1] = 0;
      frame.values[at + 2] = 1 / (level.texelM * side);
      frame.values[at + 3] = readyReach(level, eyeX, eyeZ, loadedIn[n]!);
    }
  }

  return {
    ...answers,
    texture,
    stats,
    ready: () => true,
    prepare({ eye }) {
      const x = eye[0]!;
      const z = eye[2]!;
      if (!(Math.abs(x - eyeX) < STEP_M && Math.abs(z - eyeZ) < STEP_M)) {
        eyeX = x;
        eyeZ = z;
        ask();
        changed = true;
      }
      if (queue.length) {
        const start = performance.now();
        gl.activeTexture(gl.TEXTURE0 + UNIT.uGroundMap);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
        resetUnpacking(gl);
        if (upload(queue[0]!)) queue.shift();
        const took = performance.now() - start;
        stats.uploadMs += took;
        stats.worstUploadMs = Math.max(stats.worstUploadMs, took);
        ask();
      }
      if (changed) writeWindows();
      changed = false;
    },
    dispose() {
      broken = true;
      worker.terminate();
      gl.deleteTexture(texture);
    },
  };
}
