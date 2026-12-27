// Sample the surface once per grid point. White and amber paint use the
// local coordinates on the grid, so contact and rendering share one shape.
import type { SurfaceHeightSource } from '../drive/surface-index';
import { RISE_M, ZEBRA_HALF_M, type Bump } from '../drive/speed-bumps';

export const STRIPE_PITCH_M = 1.05;
export const AMBER_START_M = 0.22;
export const AMBER_END_M = 0.9;

export function crossingGrid(ground: SurfaceHeightSource, b: Bump) {
  const stripes = Math.floor((2 * b.half) / STRIPE_PITCH_M);
  if (stripes < 1 || b.reach <= ZEBRA_HALF_M) return null;
  const h = ZEBRA_HALF_M;
  const profile = [
    -b.reach,
    -h - AMBER_END_M,
    -h - AMBER_START_M,
    -h,
    -h / 2,
    0,
    h / 2,
    h,
    h + AMBER_START_M,
    h + AMBER_END_M,
    b.reach,
  ];
  const stride = profile.length;
  const cells = stripes * 4;
  const positions = new Float32Array((cells + 1) * stride * 3);
  const local = new Float32Array((cells + 1) * stride * 2);
  const indices = new Uint16Array(cells * (stride - 1) * 6);
  let at = 0;
  for (let i = 0; i <= cells; i++) {
    const v = b.half * ((2 * i) / cells - 1);
    for (let k = 0; k < stride; k++) {
      const u = profile[k]!;
      const x = b.x + u * b.hx - v * b.hz,
        z = b.z + u * b.hz + v * b.hx;
      const base = ground.heightAt(x, z);
      if (base === null) return null;
      const up = Math.min(1, (b.reach - Math.abs(u)) / (b.reach - h));
      const j = i * stride + k;
      // A clipped carriageway can expose the earth below the crossing.
      // Carry the adjacent road height over the gap, never down to the earth.
      const paved = !ground.kindAt || ground.kindAt(x, z) === 'asphalt';
      positions.set([x, paved ? base + RISE_M * up - 0.006 * (1 - up) : NaN, z], j * 3);
      local.set([u, v], j * 2);
      if (k === stride - 1 || i === cells) continue;
      indices.set([j, j + 1, j + stride + 1, j, j + stride + 1, j + stride], at);
      at += 6;
    }
  }
  for (let k = 0; k < stride; k++) {
    const height = (i: number) => positions[3 * (i * stride + k) + 1]!;
    let last = -1;
    for (let i = 0; i <= cells; i++) {
      if (!Number.isFinite(height(i))) continue;
      for (let j = last + 1; j < i; j++) {
        const t = last < 0 ? 1 : (j - last) / (i - last);
        positions[(j * stride + k) * 3 + 1] =
          last < 0 ? height(i) : height(last) * (1 - t) + height(i) * t;
      }
      last = i;
    }
    if (last < 0) return null;
    for (let i = last + 1; i <= cells; i++) positions[3 * (i * stride + k) + 1] = height(last);
  }
  return { positions, indices, local, profile, cells };
}

export type CrossingGrid = NonNullable<ReturnType<typeof crossingGrid>>;
