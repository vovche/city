// The ceiling of the nave as heights over the plan: barrel vaults over the four arms of the
// cross, groin vaults over the side bays, nothing over the piers and under the drum.
import type { Builder } from './builder';
import { BAY, NAVE_U, NAVE_V, PIER } from './plan';
import { WHITE } from './palette';

export const SPRING = 11;
const ARM_RISE = 6.5;
const SIDE_RISE = 5;

/** Slightly pointed arch: 1 in the middle (t = 0), 0 at both springings (|t| = 1). */
export const arch = (t: number): number => {
  const k = 0.25;
  const a = Math.min(Math.abs(t), 1);
  return Math.sqrt(Math.max(0, (1 + k) ** 2 - (a + k) ** 2) / ((1 + k) ** 2 - k * k));
};
export const armHeight = (across: number): number => SPRING + ARM_RISE * arch(across / BAY);

export const U_CUTS = [-NAVE_U, -PIER, -BAY, BAY, PIER, NAVE_U] as const;
export const V_CUTS = [-NAVE_V, -PIER, -BAY, BAY, PIER, NAVE_V] as const;

export type Kind = 'dome' | 'pier' | 'armU' | 'armV' | 'side';
export const cellKind = (i: number, j: number): Kind => {
  if (i === 2 && j === 2) return 'dome';
  if (j === 2) return 'armU';
  if (i === 2) return 'armV';
  return (i === 1 || i === 3) && (j === 1 || j === 3) ? 'pier' : 'side';
};

/** Ceiling of cell (i, j) at a point of it; null for the piers and the drum. */
export function cellHeight(i: number, j: number, u: number, v: number): number | null {
  const kind = cellKind(i, j);
  if (kind === 'armU') return armHeight(v);
  if (kind === 'armV') return armHeight(u);
  if (kind !== 'side') return null;
  const tu = (2 * u - U_CUTS[i]! - U_CUTS[i + 1]!) / (U_CUTS[i + 1]! - U_CUTS[i]!);
  const tv = (2 * v - V_CUTS[j]! - V_CUTS[j + 1]!) / (V_CUTS[j + 1]! - V_CUTS[j]!);
  return SPRING + SIDE_RISE * Math.max(arch(tu), arch(tv));
}

/** Half width of the octagon at `u`: the corners are cut. */
export const limitV = (u: number): number => {
  const over = Math.max(0, Math.abs(u) - PIER) / (NAVE_U - PIER);
  return NAVE_V - over * (NAVE_V - PIER);
};

const cellOf = (cuts: readonly number[], x: number): number => {
  for (let i = 0; i < 5; i++) if (x >= cuts[i]! && x <= cuts[i + 1]!) return i;
  return -1;
};

/** Ceiling at any point of the nave; the springing height where there is none. */
export const ceilingAt = (u: number, v: number): number => {
  const i = cellOf(U_CUTS, u);
  const j = cellOf(V_CUTS, v);
  return (i < 0 || j < 0 ? null : cellHeight(i, j, u, v)) ?? SPRING;
};

const EPS = 1e-3;

export function vaults(builder: Builder): void {
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++) {
      const kind = cellKind(i, j);
      if (kind === 'dome' || kind === 'pier') continue;
      const [u0, u1, v0, v1] = [U_CUTS[i]!, U_CUTS[i + 1]!, V_CUTS[j]!, V_CUTS[j + 1]!];
      const at = (s: number, t: number): [number, number, number] => {
        const u = u0 + (u1 - u0) * s;
        const limit = limitV(u);
        const v = Math.max(-limit, Math.min(limit, v0 + (v1 - v0) * t));
        return [u, cellHeight(i, j, u, v)!, v];
      };
      builder.sheet(
        (s, t) => {
          const h = 0.02;
          const [s0, s1] = [Math.max(0, s - h), Math.min(1, s + h)];
          const [t0, t1] = [Math.max(0, t - h), Math.min(1, t + h)];
          const a = at(s0, t);
          const b = at(s1, t);
          const c = at(s, t0);
          const d = at(s, t1);
          const slopeU = (b[1] - a[1]) / (b[0] - a[0] || 1);
          const slopeV = (d[1] - c[1]) / (d[2] - c[2] || 1);
          const length = Math.hypot(slopeU, 1, slopeV);
          return { p: at(s, t), n: [slopeU / length, -1 / length, slopeV / length] };
        },
        12,
        12,
        WHITE,
      );
    }
  steps(builder);
}

/** The upright faces where two neighbouring bays meet at different heights. */
function steps(builder: Builder): void {
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 5; j++)
      for (const [di, dj] of [
        [1, 0],
        [0, 1],
      ] as const) {
        const [i2, j2] = [i + di, j + dj];
        if (i2 > 4 || j2 > 4) continue;
        const kinds = [cellKind(i, j), cellKind(i2, j2)];
        if (kinds.includes('dome') || kinds.includes('pier')) continue;
        const from = di ? V_CUTS[j]! : U_CUTS[i]!;
        const to = di ? V_CUTS[j + 1]! : U_CUTS[i + 1]!;
        const line = di ? U_CUTS[i2]! : V_CUTS[j2]!;
        builder.sheet(
          (s, t) => {
            const along = from + (to - from) * (EPS + s * (1 - 2 * EPS));
            const [u, v] = di ? [line, along] : [along, line];
            const a = cellHeight(i, j, u, v)!;
            const b = cellHeight(i2, j2, u, v)!;
            // It faces the side whose ceiling is higher there.
            const way = a > b ? -1 : 1;
            const limit = limitV(u);
            return {
              p: [u, a + (b - a) * t, Math.max(-limit, Math.min(limit, v))],
              n: di ? [way, 0, 0] : [0, 0, way],
            };
          },
          12,
          1,
          WHITE,
        );
      }
}
