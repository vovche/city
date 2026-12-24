/** Where the dense grass around the player stands. Pure: triangles in, instance buffers out. */
import { lawnTint } from '../lawn-look';
import { OBSTACLES, PATCH_M, patchKey } from './detail-field';
import { heightAt, read, touches, type TileIndex, type Triangle } from './detail-index';
import { citySurface, LAWN_NAMES, LAWN_TONE } from './surfaces';

/** Side of the square of grass that is one draw call. */
export const MEADOW_CELL_M = 16;
/** Kept clear around roads, walls and fences: half a tuft. */
const CLEARANCE_M = 0.22;
/** Obstacles this far below the soil are buried; props this far above it are overhead. */
const BURIED_M = 0.3;
const OVERHEAD_M = 1.5;
/** Ground steeper than about 32° grows nothing. */
const MIN_NORMAL_Y = 0.85;
/** Triangles handled between two looks at the clock. */
const TRIANGLES_PER_SLICE = 160;
/** Tufts written between two looks at the clock. */
const TUFTS_PER_SLICE = 400;
/** Share of the tufts that flower: anywhere, and extra in clover. */
const FLOWER_SHARE = 0.045;
const CLOVER_FLOWER_SHARE = 0.3;
/** Kinds of flowers the shader paints: dandelion, daisy, clover, chicory. */
export const FLOWER_KINDS = 4;
const CLOVER_KIND = 2;

/** Height of the grass relative to a mown lawn, by zone material. */
const HEIGHT: [name: RegExp, height: number][] = [
  [/^green_meadow/, 1.75],
  [/^green_(forest|cemetery)$/, 1.25],
  [/^green_park$/, 0.8],
];

export interface MeadowPlan {
  count: number;
  /** World matrices, most important tufts first. */
  matrices: Float32Array;
  /** r, g, b of the lawn at the tuft; w = flower kind + 1, or 0 without a flower. */
  tints: Float32Array;
  minY: number;
  maxY: number;
}

function hash(x: number, z: number, salt: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const meadowPatchKey = (cx: number, cz: number) =>
  patchKey(Math.floor((cx * MEADOW_CELL_M) / PATCH_M), Math.floor((cz * MEADOW_CELL_M) / PATCH_M));

/** Slope of the soil under a tuft, metres of height per metre along x and z. */
interface Soil {
  y: Float32Array;
  slopeX: Float32Array;
  slopeZ: Float32Array;
  height: Float32Array;
  /** Which of the `zones` seen so far the tuft stands in. */
  zone: Uint8Array;
  zones: string[];
}

/** Plans one cell in small steps; returns null when nothing grows there. */
export function* planMeadowCell(
  tiles: readonly TileIndex[],
  cx: number,
  cz: number,
  spacing: number,
): Generator<void, MeadowPlan | null> {
  const n = Math.floor(MEADOW_CELL_M / spacing);
  const step = MEADOW_CELL_M / n;
  const x0 = cx * MEADOW_CELL_M,
    z0 = cz * MEADOW_CELL_M;
  const px = new Float32Array(n * n),
    pz = new Float32Array(n * n);
  const soil: Soil = {
    y: new Float32Array(n * n).fill(-Infinity),
    slopeX: new Float32Array(n * n),
    slopeZ: new Float32Array(n * n),
    height: new Float32Array(n * n),
    zone: new Uint8Array(n * n),
    zones: [],
  };
  for (let i = 0; i < n * n; i++) {
    const ix = i % n,
      iz = (i / n) | 0;
    px[i] = x0 + (ix + hash(cx * n + ix, cz * n + iz, 1)) * step;
    pz[i] = z0 + (iz + hash(cx * n + ix, cz * n + iz, 2)) * step;
  }
  yield;

  const t: Triangle = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  /** Calls `visit` for the lattice points whose square a triangle may reach. */
  const near = (reach: number, visit: (i: number) => void) => {
    const from = (a: number, b: number, c: number, origin: number) =>
      Math.max(0, Math.floor((Math.min(a, b, c) - reach - origin) / step));
    const to = (a: number, b: number, c: number, origin: number) =>
      Math.min(n - 1, Math.floor((Math.max(a, b, c) + reach - origin) / step));
    const ax = from(t[0], t[3], t[6], x0),
      bx = to(t[0], t[3], t[6], x0);
    const az = from(t[2], t[5], t[8], z0),
      bz = to(t[2], t[5], t[8], z0);
    for (let iz = az; iz <= bz; iz++) for (let ix = ax; ix <= bx; ix++) visit(iz * n + ix);
  };

  const key = meadowPatchKey(cx, cz);
  let grows = false;
  let seen = 0;
  for (const tile of tiles) {
    const bucket = tile.buckets.get(key) ?? [];
    for (let b = 0; b < bucket.length; b += 2) {
      const soup = tile.soups[bucket[b]!]!;
      if (!soup.near || !LAWN_NAMES.has(soup.material)) continue;
      if (++seen % TRIANGLES_PER_SLICE === 0) yield;
      read(soup, bucket[b + 1]!, t);
      const ux = t[3] - t[0],
        uy = t[4] - t[1],
        uz = t[5] - t[2];
      const vx = t[6] - t[0],
        vy = t[7] - t[1],
        vz = t[8] - t[2];
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      if (!(Math.abs(ny) >= MIN_NORMAL_Y * Math.hypot(nx, ny, nz)) || !ny) continue;
      const height = HEIGHT.find(([name]) => name.test(soup.material))?.[1] ?? 1;
      let zone = soil.zones.indexOf(soup.material);
      if (zone < 0) zone = soil.zones.push(soup.material) - 1;
      near(0, i => {
        const y = heightAt(t, px[i]!, pz[i]!);
        if (y === undefined || y <= soil.y[i]!) return;
        soil.y[i] = y;
        soil.slopeX[i] = -nx / ny;
        soil.slopeZ[i] = -nz / ny;
        soil.height[i] = height;
        soil.zone[i] = zone;
        grows = true;
      });
    }
  }
  if (!grows) return null;

  for (const tile of tiles) {
    const bucket = tile.buckets.get(key) ?? [];
    for (let b = 0; b < bucket.length; b += 2) {
      const soup = tile.soups[bucket[b]!]!;
      if (LAWN_NAMES.has(soup.material)) continue;
      if (++seen % TRIANGLES_PER_SLICE === 0) yield;
      read(soup, bucket[b + 1]!, t);
      if (!OBSTACLES.has(soup.layer)) {
        // Another soil hides the lawn only where it lies on top of it.
        near(0, i => {
          const y = heightAt(t, px[i]!, pz[i]!);
          if (y !== undefined && y >= soil.y[i]!) soil.y[i] = -Infinity;
        });
        continue;
      }
      const low = Math.min(t[1], t[4], t[7]),
        high = Math.max(t[1], t[4], t[7]);
      const overhead = soup.layer === 'props' ? OVERHEAD_M : Infinity;
      near(CLEARANCE_M, i => {
        const y = soil.y[i]!;
        if (y === -Infinity || high < y - BURIED_M || low > y + overhead) return;
        if (touches(t, px[i]!, pz[i]!, CLEARANCE_M)) soil.y[i] = -Infinity;
      });
    }
  }
  yield;
  return yield* writeTufts(px, pz, soil, cx, cz);
}

function* writeTufts(
  px: Float32Array,
  pz: Float32Array,
  soil: Soil,
  cx: number,
  cz: number,
): Generator<void, MeadowPlan | null> {
  const order: number[] = [];
  for (let i = 0; i < px.length; i++) if (soil.y[i] !== -Infinity) order.push(i);
  const count = order.length;
  if (!count) return null;
  // Far cells draw only the first tufts, so the order has to be a fair draw over the square.
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(hash(cx, cz, i + 11) * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const matrices = new Float32Array(count * 16);
  const tints = new Float32Array(count * 4);
  const tint = [0, 0, 0];
  const tones = soil.zones.map(name => citySurface(name)?.tone ?? LAWN_TONE);
  let minY = Infinity,
    maxY = -Infinity;
  for (let k = 0; k < count; k++) {
    if (k % TUFTS_PER_SLICE === TUFTS_PER_SLICE - 1) yield;
    const i = order[k]!;
    const x = px[i]!,
      y = soil.y[i]!,
      z = pz[i]!;
    const yaw = hash(i, cx, cz + 3) * Math.PI * 2;
    const spread = 0.85 + 0.35 * hash(i, cx, cz + 5);
    const tall = soil.height[i]! * (0.7 + 0.6 * hash(i, cx, cz + 7));
    const c = Math.cos(yaw) * spread,
      s = Math.sin(yaw) * spread;
    const slopeX = soil.slopeX[i]!,
      slopeZ = soil.slopeZ[i]!;
    // Rows are the images of the tuft's x, y and z axes; the soil's slope shears the feet.
    matrices.set([c, c * slopeX - s * slopeZ, -s, 0, 0, tall, 0, 0], k * 16);
    matrices.set([s, s * slopeX + c * slopeZ, c, 0, x, y, z, 1], k * 16 + 8);
    const clover = lawnTint(x, z, tint);
    const chance = hash(i, cx, cz + 13);
    const share = FLOWER_SHARE + CLOVER_FLOWER_SHARE * clover;
    let flower = 0;
    if (chance < share)
      flower = 1 + (clover > 0.4 ? CLOVER_KIND : Math.floor((chance / share) * FLOWER_KINDS));
    const [r, g, b] = tones[soil.zone[i]!]!;
    tints.set([tint[0]! * r, tint[1]! * g, tint[2]! * b, flower], k * 4);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  return { count, matrices, tints, minY, maxY };
}
