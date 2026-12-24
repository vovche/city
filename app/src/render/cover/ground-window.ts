// The surveyed ground around the player on the GPU: a square picture of one texel per metre that
// wraps round, so that walking only replaces the blocks that come into view.
import { resetUnpacking } from '../city/gl-program';
import { BUSH_CELL_M, planBush } from './bush-plan';
import {
  DISTANCE_STEP_M,
  EDGE_FROM_M,
  HEIGHT_FROM_M,
  SURVEY_CELLS,
  sprouts,
  type GroundSurvey,
} from './ground-survey';

/** Side of the picture, m = texels; a power of two. */
export const WINDOW_M = 256;
export const BLOCK_M = 8;
const BLOCKS = WINDOW_M / BLOCK_M;
/** Squares of 4 m along the side of a block; each holds one bush at most. */
const BUSH_CELLS = BLOCK_M / BUSH_CELL_M;
/** x, height of the ground, z, species plus seed; the last one is negative where none stands. */
export const BUSH_FLOATS = 4;
/** Blocks copied to the GPU in one frame. */
const PER_FRAME = 64;

/** Reads the picture; `Ground` is what the shaders of the plants know about a place. */
export const WINDOW_GLSL = `
uniform highp usampler2D uWindow;
struct Ground { float height; vec2 slope; int kind; bool fence; float wild; float edge; float wall; };
/** xz: world, m. kind is 0 where nothing is known. */
Ground groundAt(vec2 xz) {
  vec2 p = xz - 0.5;
  ivec2 i = ivec2(floor(p));
  vec2 f = p - vec2(i);
  uvec4 a = texelFetch(uWindow, i & ${WINDOW_M - 1}, 0);
  uvec4 b = texelFetch(uWindow, (i + ivec2(1, 0)) & ${WINDOW_M - 1}, 0);
  uvec4 c = texelFetch(uWindow, (i + ivec2(0, 1)) & ${WINDOW_M - 1}, 0);
  uvec4 d = texelFetch(uWindow, (i + ivec2(1, 1)) & ${WINDOW_M - 1}, 0);
  uvec4 here = f.y < 0.5 ? (f.x < 0.5 ? a : b) : (f.x < 0.5 ? c : d);
  vec4 y = vec4(a.r + a.g * 256u, b.r + b.g * 256u, c.r + c.g * 256u, d.r + d.g * 256u) * 0.01;
  vec4 far = vec4(a.a & 15u, b.a & 15u, c.a & 15u, d.a & 15u);
  vec4 wall = vec4(a.a >> 4, b.a >> 4, c.a >> 4, d.a >> 4);
  vec4 share = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  Ground g;
  g.height = dot(y, share) + ${HEIGHT_FROM_M.toFixed(1)};
  g.slope = vec2(mix(y.y - y.x, y.w - y.z, f.y), mix(y.z - y.x, y.w - y.y, f.x));
  g.kind = min(min(y.x, y.y), min(y.z, y.w)) > 0.0 ? int(here.b & 15u) : 0;
  g.fence = (here.b & 16u) != 0u;
  g.wild = dot(vec4(a.b >> 5, b.b >> 5, c.b >> 5, d.b >> 5), share) / 7.0;
  g.edge = dot(far, share) * ${DISTANCE_STEP_M} + ${EDGE_FROM_M.toFixed(1)};
  g.wall = dot(wall, share) * ${DISTANCE_STEP_M};
  return g;
}
`;

/** Slot of a block in the wrapped window. */
export const slotOf = (bx: number, bz: number): number =>
  (bz & (BLOCKS - 1)) * BLOCKS + (bx & (BLOCKS - 1));

/** Block offsets around the player, nearest first. */
const AROUND = ((): Int8Array => {
  const list: [number, number][] = [];
  for (let z = -BLOCKS / 2; z < BLOCKS / 2; z++)
    for (let x = -BLOCKS / 2; x < BLOCKS / 2; x++) list.push([x, z]);
  list.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  return Int8Array.from(list.flat());
})();

export interface GroundWindow {
  readonly texture: WebGLTexture;
  /** Moves the window with the eye; inside the frame, binds `unit`. */
  update(x: number, z: number, unit: number): void;
  /** Whether something may grow in a block, and how high it lies, m. */
  isGreen(bx: number, bz: number): boolean;
  heightOf(bx: number, bz: number): number;
  /** The survey of this rectangle has changed. */
  refresh(bounds: readonly [number, number, number, number]): void;
  /** Grows with every change of what the window shows. */
  readonly revision: number;
  /** The block the eye is over has been surveyed. */
  readonly known: boolean;
  /** All blocks around the player are shown. */
  readonly settled: boolean;
  /** `bushesPerBlock` places of `BUSH_FLOATS` for every slot. */
  readonly bushes: Float32Array;
  readonly bushesPerBlock: number;
  /** The slots that have bushes, nearest block first. */
  readonly bushBlocks: { readonly slots: Uint16Array; count: number };
  dispose(): void;
}

/** The words of one block out of the survey of its tile; false where there is none. */
export function copyBlock(
  surveys: Iterable<GroundSurvey>,
  x: number,
  z: number,
  out: Uint32Array,
): boolean {
  for (const { x0, z0, cellM, data } of surveys) {
    const span = SURVEY_CELLS * cellM;
    if (x < x0 || z < z0 || x >= x0 + span || z >= z0 + span) continue;
    for (let dz = 0, o = 0; dz < BLOCK_M; dz++) {
      const row = Math.min(SURVEY_CELLS - 1, Math.floor((z + dz + 0.5 - z0) / cellM));
      for (let dx = 0; dx < BLOCK_M; dx++, o++) {
        const column = Math.min(SURVEY_CELLS - 1, Math.floor((x + dx + 0.5 - x0) / cellM));
        out[o] = data[row * SURVEY_CELLS + column]!;
      }
    }
    return true;
  }
  out.fill(0);
  return false;
}

export function createGroundWindow(
  gl: WebGL2RenderingContext,
  surveys: ReadonlyMap<string, GroundSurvey>,
): GroundWindow {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8UI, WINDOW_M, WINDOW_M);
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, name, gl.NEAREST);
  const count = BLOCKS * BLOCKS;
  // The block of the world every slot shows; nothing yet.
  const xs = new Int32Array(count).fill(1 << 30);
  const zs = new Int32Array(count).fill(1 << 30);
  const green = new Uint8Array(count);
  const heights = new Float32Array(count);
  const perBlock = BUSH_CELLS * BUSH_CELLS;
  const bushes = new Float32Array(count * perBlock * BUSH_FLOATS);
  const bushy = new Uint8Array(count);
  const bushBlocks = { slots: new Uint16Array(count), count: 0 };
  const words = new Uint32Array(BLOCK_M * BLOCK_M);
  const bytes = new Uint8Array(words.buffer);
  let eyeX = NaN;
  let eyeZ = NaN;
  let pending = true;
  let revision = 0;

  const wordAt = (x: number, z: number): number =>
    words[(Math.floor(z) & (BLOCK_M - 1)) * BLOCK_M + (Math.floor(x) & (BLOCK_M - 1))]!;
  function plant(slot: number, bx: number, bz: number): void {
    bushy[slot] = 0;
    for (let k = 0; k < perBlock; k++) {
      const at = (slot * perBlock + k) * BUSH_FLOATS;
      const cx = bx * BUSH_CELLS + (k % BUSH_CELLS);
      const cz = bz * BUSH_CELLS + Math.floor(k / BUSH_CELLS);
      if (planBush(cx, cz, wordAt, bushes, at)) bushy[slot] = 1;
      else bushes[at + 3] = -1;
    }
  }

  function show(slot: number, bx: number, bz: number): void {
    copyBlock(surveys.values(), bx * BLOCK_M, bz * BLOCK_M, words);
    let any = 0;
    let sum = 0;
    let known = 0;
    for (const word of words) {
      if (!word) continue;
      known++;
      sum += word & 65535;
      any |= Number(sprouts((word >>> 16) & 15));
    }
    plant(slot, bx, bz);
    xs[slot] = bx;
    zs[slot] = bz;
    green[slot] = any;
    heights[slot] = known ? (sum / known) * 0.01 + HEIGHT_FROM_M : 0;
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      (bx & (BLOCKS - 1)) * BLOCK_M,
      (bz & (BLOCKS - 1)) * BLOCK_M,
      BLOCK_M,
      BLOCK_M,
      gl.RGBA_INTEGER,
      gl.UNSIGNED_BYTE,
      bytes,
    );
  }

  return {
    texture,
    bushes,
    bushesPerBlock: perBlock,
    bushBlocks,
    get revision() {
      return revision;
    },
    get known() {
      return heights[slotOf(eyeX, eyeZ)] !== 0;
    },
    get settled() {
      return !pending;
    },
    update(x, z, unit) {
      const bx = Math.floor(x / BLOCK_M);
      const bz = Math.floor(z / BLOCK_M);
      if (bx !== eyeX || bz !== eyeZ) pending = true;
      eyeX = bx;
      eyeZ = bz;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (!pending) return;
      resetUnpacking(gl);
      let left = PER_FRAME;
      for (let i = 0; i < AROUND.length && left > 0; i += 2) {
        const wx = bx + AROUND[i]!;
        const wz = bz + AROUND[i + 1]!;
        const slot = slotOf(wx, wz);
        if (xs[slot] === wx && zs[slot] === wz) continue;
        show(slot, wx, wz);
        left--;
      }
      if (left < PER_FRAME) {
        revision++;
        bushBlocks.count = 0;
        for (let i = 0; i < AROUND.length; i += 2) {
          const slot = slotOf(bx + AROUND[i]!, bz + AROUND[i + 1]!);
          if (bushy[slot]) bushBlocks.slots[bushBlocks.count++] = slot;
        }
      }
      pending = left === 0;
    },
    isGreen(bx, bz) {
      const slot = slotOf(bx, bz);
      return green[slot] === 1 && xs[slot] === bx && zs[slot] === bz;
    },
    heightOf: (bx, bz) => heights[slotOf(bx, bz)]!,
    refresh([x0, z0, x1, z1]) {
      for (let slot = 0; slot < count; slot++) {
        const x = xs[slot]! * BLOCK_M;
        const z = zs[slot]! * BLOCK_M;
        if (x >= x0 && z >= z0 && x < x1 && z < z1) xs[slot] = 1 << 30;
      }
      pending = true;
    },
    dispose: () => gl.deleteTexture(texture),
  };
}
