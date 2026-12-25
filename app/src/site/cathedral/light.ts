// Daylight and candlelight of the interior, computed once per vertex when the church is built:
// windows and the drum as light sources, warm chandeliers, the piers' shadows and soft corners.
import { BAY, NAVE_U, NAVE_V, PIERS, type Rect } from './plan';

export type Zone = 'nave' | 'narthex' | 'passage';
export type Vec = readonly [number, number, number];

interface Lamp {
  zone: Zone;
  at: Vec;
  color: Vec;
  power: number;
  /** A window shines only into the room it faces. */
  facing?: Vec;
}

const DAY: Vec = [1, 0.97, 0.92];
const SKY: Vec = [0.86, 0.92, 1];
const FLAME: Vec = [1, 0.72, 0.4];

const window = (zone: Zone, at: Vec, facing: Vec, power: number): Lamp => ({
  zone,
  at,
  color: SKY,
  power,
  facing,
});

const drum: Lamp[] = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI) / 4;
  const [x, z] = [Math.cos(a), Math.sin(a)];
  return {
    zone: 'nave',
    at: [x * 3.4, 23.5, z * 3.4],
    color: DAY,
    power: 8,
    facing: [-x, -0.45, -z],
  };
});

const NAVE_WINDOWS: Lamp[] = [-1, 1].flatMap(sv => [
  ...[-5.6, 5.6].flatMap(u => [
    window('nave', [u, 3.4, sv * (NAVE_V - 0.2)], [0, 0, -sv], 6),
    window('nave', [u, 9, sv * (NAVE_V - 0.2)], [0, 0, -sv], 7),
  ]),
  window('nave', [0, 10.8, sv * (NAVE_V - 0.2)], [0, 0, -sv], 11),
  ...[-1, 1].map(su => window('nave', [su * 9.5, 9, sv * 9.3], [-su * 0.7, 0, -sv * 0.7], 7)),
]);

export const LAMPS: readonly Lamp[] = [
  ...drum,
  ...NAVE_WINDOWS,
  window('nave', [NAVE_U - 0.3, 14.5, 0], [-1, -0.3, 0], 8),
  { zone: 'nave', at: [0, 9.5, 0], color: FLAME, power: 10 },
  { zone: 'nave', at: [6.8, 7.5, 0], color: FLAME, power: 5 },
  { zone: 'nave', at: [8, 2, -3], color: FLAME, power: 2.2 },
  { zone: 'nave', at: [8, 2, 3], color: FLAME, power: 2.2 },
  { zone: 'nave', at: [-7.5, 7, 0], color: DAY, power: 7 },
  window('narthex', [-18, 2.8, -3.9], [0, 0, 1], 5),
  window('narthex', [-18, 2.8, 3.9], [0, 0, -1], 5),
  { zone: 'narthex', at: [-16, 4.6, 0], color: FLAME, power: 4 },
  { zone: 'narthex', at: [-21, 3.5, 0], color: DAY, power: 2 },
  { zone: 'passage', at: [-24.5, 2.8, 0], color: FLAME, power: 2 },
  { zone: 'passage', at: [0, 2.8, -12.8], color: FLAME, power: 2 },
  { zone: 'passage', at: [0, 2.8, 12.8], color: FLAME, power: 2 },
];

/** Height up to which the piers and their cornices cast shadows, m. */
const PIER_TOP = 11.3;

/** Does the segment in plan cross the rectangle below `top`. */
const blocked = (from: Vec, to: Vec, rect: Rect, top: number): boolean => {
  let t0 = 0.02;
  let t1 = 0.98;
  for (const [axis, lo, hi] of [
    [0, rect.u0 + 0.05, rect.u1 - 0.05],
    [2, rect.v0 + 0.05, rect.v1 - 0.05],
  ] as const) {
    const delta = to[axis] - from[axis];
    if (Math.abs(delta) < 1e-6) {
      if (from[axis] < lo || from[axis] > hi) return false;
      continue;
    }
    const a = (lo - from[axis]) / delta;
    const b = (hi - from[axis]) / delta;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return from[1] + (to[1] - from[1]) * t0 < top;
};

/** Light that falls on a point with this normal. */
export function lightAt(zone: Zone, p: Vec, n: Vec): [number, number, number] {
  // Bounced daylight: brighter up under the dome, a touch warmer from the floor.
  const up = Math.min(1, Math.max(0, (p[1] - 6) / 20));
  const sky = 0.5 + 0.5 * n[1];
  const base = (zone === 'nave' ? 0.45 + 0.1 * up : 0.42) + 0.08 * sky;
  const out: [number, number, number] = [base * 0.99, base * 0.99, base];
  for (const lamp of LAMPS) {
    if (lamp.zone !== zone) continue;
    const d: Vec = [lamp.at[0] - p[0], lamp.at[1] - p[1], lamp.at[2] - p[2]];
    const distance = Math.hypot(...d) || 1;
    const dir: Vec = [d[0] / distance, d[1] / distance, d[2] / distance];
    let strength = Math.max(0, n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]) * 0.75 + 0.25;
    if (lamp.facing) {
      const f = lamp.facing;
      strength *= Math.max(0, -(f[0] * dir[0] + f[1] * dir[1] + f[2] * dir[2])) * 0.85 + 0.15;
    }
    strength *= lamp.power / (lamp.power * 2.2 + distance * distance);
    if (strength < 0.004) continue;
    if (zone === 'nave' && PIERS.some(pier => blocked(p, lamp.at, pier, PIER_TOP)))
      strength *= 0.35;
    for (let i = 0; i < 3; i++) out[i]! += lamp.color[i]! * strength * 0.62;
  }
  const shade = occlusion(zone, p);
  return [out[0] * shade, out[1] * shade, out[2] * shade];
}

/** Soft darkening where the floor meets walls and piers. */
function occlusion(zone: Zone, p: Vec): number {
  let shade = 1;
  if (p[1] < 1.2) shade *= 0.84 + 0.16 * (p[1] / 1.2);
  if (zone === 'nave' && p[1] < PIER_TOP) {
    let near = Infinity;
    for (const r of PIERS) {
      const du = Math.max(r.u0 - p[0], 0, p[0] - r.u1);
      const dv = Math.max(r.v0 - p[2], 0, p[2] - r.v1);
      near = Math.min(near, Math.hypot(du, dv));
    }
    if (near > 0.02 && near < 1.4) shade *= 0.87 + 0.13 * (near / 1.4);
  }
  // Corners of the square under the drum.
  if (p[1] > 11 && Math.abs(p[0]) > BAY - 0.7 && Math.abs(p[2]) > BAY - 0.7) shade *= 0.93;
  return shade;
}
