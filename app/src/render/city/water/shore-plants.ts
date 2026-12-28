// Draws the plants of the shore: at most two instanced draws, refilled when the player has moved.
import { createCityProgram, type CityContext, type CityLayer } from '../city-layer';
import { resetUnpacking } from '../gl-program';
import { FIRST_LAYER_UNIT } from '../texture-units';
import { PATCH_M, PLANT_WORDS, type PlantPatch } from './plant-planner';
import {
  FAR_CORNERS,
  NEAR_CORNERS,
  PLANT_ATTRIBUTE,
  PLANTS_FRAGMENT,
  PLANTS_VERTEX,
} from './plants-shader';

const PICTURE = '/assets/water/shore-plants.webp';
const BYTES = PLANT_WORDS * 4;
const RANK_BYTE = 15;

export interface PlantReach {
  /** Crossed cards end here, m. */
  nearM: number;
  /** Everything ends here, m. */
  farM: number;
  /** Share of the plants that is left at the end. */
  farShare: number;
  /** Most plants drawn at once. */
  most: number;
}
export const PLANT_REACH: PlantReach = { nearM: 55, farM: 420, farShare: 0.16, most: 9000 };
export const PLANT_REACH_LEAN: PlantReach = { nearM: 24, farM: 150, farShare: 0.2, most: 2200 };

/** The choice is made anew after this way, m. */
const REFILL_M = 7;

export interface ShorePlants extends CityLayer {
  set(patches: readonly PlantPatch[]): void;
  readonly drawn: { near: number; far: number };
}

export function createShorePlants(
  context: CityContext,
  origin: readonly [x0: number, z0: number],
  allowed: (x: number, z: number) => boolean,
  onProblem: (message: string) => void,
  signal: AbortSignal,
): ShorePlants {
  const { gl, raw, lean } = context;
  const reach = lean ? PLANT_REACH_LEAN : PLANT_REACH;
  const smooth = !lean && context.canvasSamples > 0;
  const program = createCityProgram(context, {
    name: 'shore plants',
    vertex: PLANTS_VERTEX,
    fragment: PLANTS_FRAGMENT,
    defines: ['SUN_MAP', ...(smooth ? ['SMOOTH'] : [])],
    units: { uPlants: FIRST_LAYER_UNIT },
  });
  const patches = new Map<number, PlantPatch>();
  const keyOf = (column: number, row: number): number => row * 4096 + column;

  const near = new Uint8Array(reach.most * BYTES);
  const far = new Uint8Array(reach.most * BYTES);
  const nearWords = new Uint32Array(near.buffer);
  const farWords = new Uint32Array(far.buffer);
  const drawn = { near: 0, far: 0 };
  let texture: WebGLTexture | null = null;
  let disposed = false;
  let stale = true;
  let lastX = Infinity;
  let lastZ = Infinity;

  const [buffers, arrays] = raw(() => {
    const both = [gl.createBuffer(), gl.createBuffer()] as const;
    const vaos = both.map(buffer => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, near.byteLength, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(PLANT_ATTRIBUTE.place);
      gl.vertexAttribPointer(PLANT_ATTRIBUTE.place, 3, gl.FLOAT, false, BYTES, 0);
      gl.vertexAttribDivisor(PLANT_ATTRIBUTE.place, 1);
      gl.enableVertexAttribArray(PLANT_ATTRIBUTE.more);
      gl.vertexAttribPointer(PLANT_ATTRIBUTE.more, 4, gl.UNSIGNED_BYTE, false, BYTES, 12);
      gl.vertexAttribDivisor(PLANT_ATTRIBUTE.more, 1);
      return vao;
    });
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return [both, vaos] as const;
  });

  async function loadPicture(): Promise<void> {
    const response = await fetch(PICTURE, { signal });
    if (!response.ok) throw new Error(`${response.status} ${PICTURE}`);
    const bitmap = await createImageBitmap(await response.blob(), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
    if (disposed || signal.aborted) {
      bitmap.close();
      return;
    }
    const { width, height } = bitmap;
    raw(() => {
      texture = gl.createTexture();
      resetUnpacking(gl);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 8, gl.SRGB8_ALPHA8, width, height);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
    });
    bitmap.close();
  }
  loadPicture().catch((error: unknown) => {
    if (!disposed && !signal.aborted) onProblem(String(error));
  });

  /** Same thinning as in the shader, a step ahead of the player. */
  const shareAt = (distance: number): number => {
    const from = reach.nearM * 0.5;
    const t = Math.max(0, Math.min(1, (distance - REFILL_M - from) / (reach.farM - from)));
    return 1 + (reach.farShare - 1) * t * t * (3 - 2 * t);
  };

  function fill(x: number, z: number): void {
    drawn.near = drawn.far = 0;
    const column = (x - origin[0]) / PATCH_M;
    const row = (z - origin[1]) / PATCH_M;
    const span = reach.farM / PATCH_M;
    for (let r = Math.floor(row - span); r <= row + span; r++)
      for (let c = Math.floor(column - span); c <= column + span; c++) {
        const patch = patches.get(keyOf(c, r));
        if (!patch) continue;
        const floats = new Float32Array(patch.plants);
        const words = new Uint32Array(patch.plants);
        const bytes = new Uint8Array(patch.plants);
        for (let i = 0; i < floats.length; i += PLANT_WORDS) {
          const distance = Math.hypot(floats[i]! - x, floats[i + 2]! - z);
          if (distance > reach.farM) continue;
          if (bytes[i * 4 + RANK_BYTE]! / 256 >= shareAt(distance)) continue;
          const isNear = distance < reach.nearM;
          const at = isNear ? drawn.near : drawn.far;
          if (at >= reach.most || !allowed(floats[i]!, floats[i + 2]!)) continue;
          (isNear ? nearWords : farWords).set(words.subarray(i, i + PLANT_WORDS), at * PLANT_WORDS);
          if (isNear) drawn.near++;
          else drawn.far++;
        }
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    if (drawn.near) gl.bufferSubData(gl.ARRAY_BUFFER, 0, near, 0, drawn.near * BYTES);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[1]);
    if (drawn.far) gl.bufferSubData(gl.ARRAY_BUFFER, 0, far, 0, drawn.far * BYTES);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  function drawCards(which: 0 | 1, count: number, corners: number): void {
    if (!count) return;
    const { nearM, farM, farShare } = reach;
    gl.uniform4f(program.uniform('uReach'), nearM, farM, farShare, which);
    gl.bindVertexArray(arrays[which]!);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, corners, count);
  }

  return {
    drawn,
    ready: () => program.ready() && texture !== null,
    set(next) {
      for (const patch of next) {
        const key = keyOf(patch.column, patch.row);
        if (patch.plants.byteLength) patches.set(key, patch);
        else patches.delete(key);
      }
      stale = true;
    },
    prepare({ eye }) {
      const x = eye[0]!;
      const z = eye[2]!;
      if (!stale && Math.hypot(x - lastX, z - lastZ) < REFILL_M) return;
      stale = false;
      lastX = x;
      lastZ = z;
      fill(x, z);
    },
    drawLate() {
      if (!drawn.near && !drawn.far) return;
      gl.useProgram(program.program);
      gl.activeTexture(gl.TEXTURE0 + FIRST_LAYER_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (smooth) {
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true, true, true, false);
      }
      drawCards(0, drawn.near, NEAR_CORNERS);
      drawCards(1, drawn.far, FAR_CORNERS);
      gl.bindVertexArray(null);
      if (smooth) {
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true, true, true, true);
      }
    },
    dispose() {
      disposed = true;
      for (const array of arrays) gl.deleteVertexArray(array);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
      gl.deleteTexture(texture);
      gl.deleteProgram(program.program);
    },
  };
}
