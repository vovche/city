// Paints the patches of the plan into one block of the ground map. Pure, runs in the worker.
import { CHANNEL, PHASE_STEPS, ROW_M, TURN_STEPS, fourthOf, packKinds } from './cover-kinds';
import { depthInPolygon } from './plan-math';
import type { Patch } from './plan-types';

/**
 * The finest level stores how far the border is, not whether it was crossed: 0 this far outside,
 * 0.5 on the border, 1 this far inside. The shader finds a clean edge between two texels. A level
 * with wider texels takes one texel.
 */
export const RAMP_M = 0.75;
/** From here on a texel is wider than the grass between two beds, m. */
const WIDE_TEXEL_M = 1;

export interface CoverTarget {
  /** World place of the first texel's corner, m. */
  x0: number;
  z0: number;
  side: number;
  texelM: number;
  /** r earth, g beds, b hard ground, a leaves of beds or sand (`fourthOf`). */
  cover: Uint8Array;
  /** Kinds and rows (cover-kinds.ts), only in the finest level. */
  detail?: Uint8Array | undefined;
}

/** Rows of a bed: the direction across them, and where the first one lies. */
export function rowsOf(patch: Patch): { turn: number; phase: number } {
  const [ax, az] = patch.turned ? [patch.ux, patch.uz] : [-patch.uz, patch.ux];
  const angle = (Math.atan2(az, ax) + 2 * Math.PI) % Math.PI;
  const turn = Math.round((angle / Math.PI) * TURN_STEPS) % TURN_STEPS;
  if (patch.channel !== CHANNEL.bed) return { turn, phase: 0 };
  const stored = (turn / TURN_STEPS) * Math.PI;
  const row = ROW_M[patch.kind]!;
  const half = patch.turned ? patch.halfU : patch.halfV;
  const count = Math.max(1, Math.floor((2 * half) / row));
  const first = (patch.x * Math.cos(stored) + patch.z * Math.sin(stored) - (count * row) / 2) / row;
  return { turn, phase: Math.floor((first - Math.floor(first)) * PHASE_STEPS) % PHASE_STEPS };
}

/** Share of a stretch of length 2 * reach around `at` that lies within -half..half. */
const overlap = (at: number, half: number, reach: number): number =>
  Math.max(0, Math.min(half, at + reach) - Math.max(-half, at - reach)) / (2 * reach);

export function paintCover(patches: Iterable<Patch>, target: CoverTarget): void {
  for (const patch of patches) paintPatch(patch, target);
}

function paintPatch(patch: Patch, target: CoverTarget): void {
  const { x0, z0, side, texelM, cover, detail } = target;
  const { ux, uz, halfU, halfV, round, channel, weight, kind, points } = patch;
  const ramp = Math.max(RAMP_M, texelM);
  const margin = detail ? ramp : texelM;
  const reachX = Math.abs(ux) * halfU + Math.abs(uz) * halfV + margin;
  const reachZ = Math.abs(uz) * halfU + Math.abs(ux) * halfV + margin;
  const i0 = Math.max(0, Math.floor((patch.x - reachX - x0) / texelM));
  const i1 = Math.min(side - 1, Math.floor((patch.x + reachX - x0) / texelM));
  const j0 = Math.max(0, Math.floor((patch.z - reachZ - z0) / texelM));
  const j1 = Math.min(side - 1, Math.floor((patch.z + reachZ - z0) / texelM));
  if (i1 < i0 || j1 < j0) return;
  const { turn, phase } = rowsOf(patch);
  const fourth = fourthOf(channel, kind);
  const reach = texelM / 2;
  const wide = texelM >= WIDE_TEXEL_M;
  // Seen from far away: how much of a worn lawn is really bare.
  const worn = Math.min(1, Math.max(0, (weight - 0.2) / 0.7));
  const bared = worn * worn * (3 - 2 * worn);
  for (let j = j0; j <= j1; j++) {
    const z = z0 + (j + 0.5) * texelM;
    const dz = z - patch.z;
    for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * texelM;
      const dx = x - patch.x;
      const o = (j * side + i) * 4;
      const u = dx * ux + dz * uz;
      const v = dz * ux - dx * uz;
      if (!detail) {
        // Coarse levels hold the share of the texel that is covered.
        const share = points
          ? Math.min(1, Math.max(0, 0.5 + depthInPolygon(points, x, z) / texelM))
          : overlap(u, halfU, reach) * overlap(v, halfV, reach);
        const alpha = share * bared;
        if (alpha <= 0) continue;
        for (let k = 0; k < 3; k++)
          cover[o + k] = cover[o + k]! * (1 - alpha) + (k === channel ? 255 * alpha : 0) + 0.5;
        cover[o + 3] = cover[o + 3]! * (1 - alpha) + 255 * alpha * fourth + 0.5;
        continue;
      }
      let depth: number;
      if (points) depth = depthInPolygon(points, x, z);
      else {
        const a = Math.abs(u) - halfU + round;
        const b = Math.abs(v) - halfV + round;
        depth = round - Math.min(Math.max(a, b), 0) - Math.hypot(Math.max(a, 0), Math.max(b, 0));
      }
      const near = Math.min(1, 0.5 + depth / (2 * ramp));
      if (near <= 0) continue;
      const covers = Math.max(0, near * 2 - 1) * weight;
      const value = Math.round(255 * near * weight);
      const before = cover[o + channel]!;
      const rivals = Math.max(cover[o]!, cover[o + 1]!, cover[o + 2]!);
      for (let k = 0; k < 3; k++)
        if (k !== channel) cover[o + k] = Math.round(cover[o + k]! * (1 - covers));
      // Two beds share a wide texel: the grass between them is narrower than it, but must be seen.
      const meets = wide && channel === CHANNEL.bed && before > 0 && detail[o + 2] !== patch.seed;
      cover[o + channel] = Math.max(before, value) - (meets ? Math.min(before, value) : 0);
      cover[o + 3] = Math.max(cover[o + 3]! * (1 - covers), 255 * near * fourth);
      // The kinds reach beyond the border, so that they are known where the edge is drawn.
      if (value < before) continue;
      const kinds = detail[o]!;
      detail[o] =
        channel === CHANNEL.bed
          ? (kinds & ~15) | packKinds(kind, 0, 0)
          : channel === CHANNEL.earth
            ? (kinds & ~48) | packKinds(0, kind, 0)
            : (kinds & ~192) | packKinds(0, 0, kind);
      if (channel === CHANNEL.earth || value < rivals * 0.5) continue;
      detail[o + 1] = turn;
      detail[o + 2] = patch.seed;
      detail[o + 3] = phase;
    }
  }
}

/** The smaller copies of a square picture, each half as wide, down to `last` texels. */
export function shrink(picture: Uint8Array, side: number, last = 1): Uint8Array[] {
  const levels: Uint8Array[] = [];
  let from = picture;
  for (let size = side / 2; size >= last; size /= 2) {
    const to = new Uint8Array(size * size * 4);
    const line = size * 8;
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const o = (j * size + i) * 4;
        const p = j * 2 * line + i * 8;
        for (let k = 0; k < 4; k++)
          to[o + k] =
            (from[p + k]! + from[p + k + 4]! + from[p + k + line]! + from[p + k + line + 4]! + 2) >>
            2;
      }
    levels.push(to);
    from = to;
  }
  return levels;
}
