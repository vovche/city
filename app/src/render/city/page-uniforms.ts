// One vec4 array for the page vertex shader. The first two vectors locate the tile and its
// fine cells. The remaining vectors locate the larger frames of roads and other long pieces.
import { CELLS_PER_SIDE, FRAME_WORDS, type CityPage } from './page-format';

export const PAGE_HEADER_VECTORS = 2;
const HEADER = PAGE_HEADER_VECTORS * 4;

export interface PagePlacement {
  readonly middleX: number;
  readonly middleZ: number;
  readonly firstLook: number;
  readonly uniforms: Float32Array;
}

export function placePage(
  {
    bounds: [x0, z0, x1, z1],
    frames,
    fineSteps,
  }: Pick<CityPage, 'bounds' | 'frames' | 'fineSteps'>,
  firstLook: number,
): PagePlacement {
  const middleX = (x0 + x1) / 2;
  const middleZ = (z0 + z1) / 2;
  let used = frames.length;
  while (used >= FRAME_WORDS && !frames[used - FRAME_WORDS + 2]) used -= FRAME_WORDS;
  const uniforms = new Float32Array(HEADER + used);
  uniforms[3] = firstLook;
  uniforms[4] = (x1 - x0) / CELLS_PER_SIDE;
  uniforms[5] = 1 / fineSteps;
  uniforms[6] = middleX;
  uniforms[7] = middleZ;
  for (let o = 0; o < used; o += FRAME_WORDS) {
    if (!frames[o + 2]) continue;
    uniforms[HEADER + o] = frames[o]! - middleX;
    uniforms[HEADER + o + 1] = frames[o + 1]! - middleZ;
    uniforms[HEADER + o + 2] = frames[o + 2]!;
  }
  return { middleX, middleZ, firstLook, uniforms };
}

/** Subtract in double precision before rounding to shader floats, even far from town. */
export function pageAtEye(page: PagePlacement, eye: ArrayLike<number>): Float32Array {
  const data = page.uniforms;
  data[0] = page.middleX - eye[0]!;
  data[1] = -eye[1]!;
  data[2] = page.middleZ - eye[2]!;
  return data;
}
