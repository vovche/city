// Packs one vertex of the crowd into its four words (crowd-format.ts): for the bake tool and for
// the clothes that are made while the game loads.
import { BOX_MIN, BOX_SIZE, MIX_STEPS, POSITION_STEPS, WEIGHT_STEPS } from './crowd-format';

export type Point = [number, number, number];

export interface CrowdVertex {
  p: Point;
  n: Point;
  bones: [number, number, number];
  /** Shares of the first two bones; the third one has the rest. */
  weights: readonly number[];
  region: number;
  /** Light that reaches the surface, 0 … 1. */
  shade: number;
  /** A second region and its share. */
  tint?: number;
  mix?: number;
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/** Octahedral normal, 8 bits per axis. */
function packNormal([x, y, z]: Point): number {
  const k = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
  let [u, v] = [x * k, y * k];
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
  const byte = (c: number): number => Math.round((c * 0.5 + 0.5) * 255);
  return byte(u) | (byte(v) << 8);
}

export function packVertex(v: CrowdVertex, out: Uint32Array, at: number): void {
  const [x, y, z] = v.p.map((c, i) => {
    const t = (c - BOX_MIN[i]!) / BOX_SIZE;
    if (t < 0 || t > 1) throw new Error(`vertex outside the box: ${v.p.join()}`);
    return Math.round(t * POSITION_STEPS);
  }) as Point;
  const [w0, w1] = v.weights.map(w => Math.round(clamp01(w) * WEIGHT_STEPS)) as [number, number];
  const [b0, b1, b2] = v.bones;
  out[at] = x | (y << 16);
  out[at + 1] = z | (packNormal(v.n) << 16);
  out[at + 2] =
    b0 |
    (b1 << 5) |
    (b2 << 10) |
    ((v.region & 31) << 15) |
    (w0 << 20) |
    (Math.min(w1, WEIGHT_STEPS - w0) << 26);
  out[at + 3] =
    Math.round(clamp01(v.shade) * 255) |
    (((v.tint ?? 0) & 31) << 8) |
    (Math.round(clamp01(v.mix ?? 0) * MIX_STEPS) << 13) |
    ((v.region >> 5) << 19) |
    (((v.tint ?? 0) >> 5) << 20);
}
