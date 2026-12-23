// Parametric body surface of a hero car (right half, x ≥ 0). `a` walks the length: [0, 1] rounds
// the nose corner (plan superellipse), [1, 2] is the straight body, [2, 3] rounds the tail.
// `b` walks a cross-section from the roof centre (0) over ten keypoints to the floor centre (9).
import type { V3 } from './hero-builder';
import { curve, type HeroSpec } from './hero-spec';

/** Keypoints: roof centre, roof edge, glass top, belt, shoulder, hip, waist, crease, sill, floor. */
export const KEY = {
  roof: 0,
  roofEdge: 1,
  glassTop: 2,
  belt: 3,
  shoulder: 4,
  hip: 5,
  waist: 6,
  crease: 7,
  sill: 8,
  floor: 9,
} as const;
export const KEY_COUNT = 10;
/** Keypoints where the section has a hard edge (two normals). */
export const CREASES: readonly boolean[] = [
  false,
  false,
  true,
  true,
  true,
  true,
  false,
  true,
  true,
  false,
];

/** Greenhouse height below which the glass band has collapsed onto the hood/trunk. */
const GREENHOUSE_FADE_M = 0.1;
/** Greenhouse height at which the side glass reaches its full lean. */
const FULL_LEAN_HEIGHT_M = 0.35;
const ROOF_CROWN_M = 0.03;

export type ArchLift = 'auto' | 'off' | 'edge';

export interface Station {
  /** Keypoints (x, y, z), right half. */
  keys: V3[];
  /** Station z before the nose/tail rake. */
  z: number;
}

export interface HeroSurface {
  spec: HeroSpec;
  station(a: number, lift?: ArchLift): Station;
  /** Point on the right half at (a, b). */
  point(a: number, b: number): V3;
  /** Station parameter of a body z (clamped to the straight part). */
  aOfZ(z: number): number;
  /** Station parameter on the nose (tail: 3 − a) where the plan width reaches `fraction`. */
  aOfCorner(fraction: number): number;
  /** Straight-body z range (between the rounded nose and tail). */
  bodyZ: readonly [number, number];
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function createHeroSurface(spec: HeroSpec): HeroSurface {
  const halfWidth = curve(spec.halfWidth);
  const deckY = curve(spec.deckY);
  const roofH = curve(spec.roofH);
  const hipY = curve(spec.hipY);
  const waistY = curve(spec.waistY);
  const creaseY = curve(spec.creaseY);
  const sillY = curve(spec.sillY);
  const floorY = curve(spec.floorY);
  const zF = spec.noseZ + spec.noseRound;
  const zR = spec.tailZ - spec.tailRound;
  const e = spec.cornerExponent;

  const base = (a: number): { z: number; sx: number } => {
    if (a > 1 && a < 2) return { z: zF + (a - 1) * (zR - zF), sx: 1 };
    const front = a <= 1;
    const theta = ((front ? a : 3 - a) * Math.PI) / 2;
    const sx = Math.pow(Math.max(Math.sin(theta), 0), 2 / e);
    const sz = 1 - Math.pow(Math.max(Math.cos(theta), 0), 2 / e);
    return front
      ? { z: spec.noseZ + spec.noseRound * sz, sx }
      : { z: spec.tailZ - spec.tailRound * sz, sx };
  };

  const archLift = (z: number, mode: ArchLift): number => {
    if (mode === 'off') return -Infinity;
    let best = -Infinity;
    for (const zA of spec.archZ) {
      const dz = Math.abs(z - zA);
      if (mode === 'edge' && Math.abs(dz - spec.archRadius) < 1e-6) best = spec.wheelRadius;
      else if (dz < spec.archRadius) {
        const lift = spec.wheelRadius + Math.sqrt(spec.archRadius ** 2 - dz * dz);
        best = Math.max(best, lift);
      }
    }
    return best;
  };

  const station = (a: number, lift: ArchLift = 'auto'): Station => {
    const { z, sx } = base(a);
    const w = halfWidth(z);
    const deck = deckY(z);
    const h = Math.max(roofH(z), 0);
    const g = smoothstep(0, GREENHOUSE_FADE_M, h);
    const lean = spec.tumble * Math.min(1, h / FULL_LEAN_HEIGHT_M);
    const beltX = w - spec.beltInset;
    const crown = spec.crown * (1 - g);
    const xy: [number, number][] = [
      [0, deck + h + crown + ROOF_CROWN_M * g],
      [lerp(beltX * 0.45, beltX - lean - 0.07, g), deck + h * 0.955 + crown * 0.8],
      [lerp(beltX * 0.82, beltX - lean, g), deck + h * 0.8 + crown * 0.4],
      [beltX, deck],
      [w - 0.018, deck - spec.shoulderDrop],
      [w, hipY(z)],
      [w - spec.scallop, waistY(z)],
      [w - 0.012, creaseY(z)],
      [w - 0.055, sillY(z)],
      [0, floorY(z)],
    ];
    const ya = archLift(z, lift);
    for (let k = KEY.hip; k < KEY_COUNT; k++) xy[k]![1] = Math.max(xy[k]![1], ya);
    const wNose = 1 - smoothstep(0, spec.rakeDepth, z - spec.noseZ);
    const wTail = 1 - smoothstep(0, spec.rakeDepth, spec.tailZ - z);
    const keys = xy.map(([x, y], k): V3 => [
      x * sx,
      y,
      z + spec.noseRake[k]! * wNose - spec.tailRake[k]! * wTail,
    ]);
    return { keys, z };
  };

  return {
    spec,
    station,
    point: (a, b) => sectionPoint(station(a).keys, b),
    aOfZ: z => 1 + Math.min(Math.max((z - zF) / (zR - zF), 0), 1),
    aOfCorner: fraction => {
      const s = Math.pow(Math.min(Math.max(fraction, 0), 1), e / 2);
      return (2 * Math.asin(s)) / Math.PI;
    },
    bodyZ: [zF, zR],
  };
}

/** Tangent direction at keypoint k for the segment leaving (out) or entering it. */
function keyTangent(keys: readonly V3[], k: number, out: boolean): V3 {
  const last = keys.length - 1;
  const p = keys[k]!;
  let prev: V3;
  let next: V3;
  if (k === 0) {
    // Mirror plane: the section crosses x = 0 horizontally.
    next = keys[1]!;
    prev = [-next[0], next[1], next[2]];
  } else if (k === last) {
    prev = keys[last - 1]!;
    next = [-prev[0], prev[1], prev[2]];
  } else if (CREASES[k]) {
    const other = out ? keys[k + 1]! : keys[k - 1]!;
    const d: V3 = out
      ? [other[0] - p[0], other[1] - p[1], other[2] - p[2]]
      : [p[0] - other[0], p[1] - other[1], p[2] - other[2]];
    return unit(d);
  } else {
    prev = keys[k - 1]!;
    next = keys[k + 1]!;
  }
  return unit([next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]]);
}

function unit(v: V3): V3 {
  const len = Math.hypot(v[0], v[1], v[2]);
  return len > 1e-12 ? [v[0] / len, v[1] / len, v[2] / len] : [0, 0, 0];
}

/** Hermite point of the section at b ∈ [0, KEY_COUNT − 1]. */
export function sectionPoint(keys: readonly V3[], b: number): V3 {
  const seg = Math.min(Math.max(Math.floor(b), 0), keys.length - 2);
  const t = Math.min(Math.max(b - seg, 0), 1);
  const p0 = keys[seg]!;
  const p1 = keys[seg + 1]!;
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
  const m0 = keyTangent(keys, seg, true);
  const m1 = keyTangent(keys, seg + 1, false);
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = (t3 - 2 * t2 + t) * len;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = (t3 - t2) * len;
  return [
    h00 * p0[0] + h10 * m0[0] + h01 * p1[0] + h11 * m1[0],
    h00 * p0[1] + h10 * m0[1] + h01 * p1[1] + h11 * m1[1],
    h00 * p0[2] + h10 * m0[2] + h01 * p1[2] + h11 * m1[2],
  ];
}
