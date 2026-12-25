// The rounded fuselage, lofted from cross-sections: painted skin, the glazed cockpit with its
// frames and the tail boom. The nose looks to -z, y is the height above the skids.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { custom, tube, type Point, type Rgb } from './helicopter-parts';

export const LIVERY = {
  blue: [0.05, 0.36, 0.72] as Rgb,
  yellow: [1, 0.76, 0.06] as Rgb,
  white: [0.93, 0.94, 0.9] as Rgb,
  dark: [0.07, 0.09, 0.12] as Rgb,
  glass: [0.45, 0.72, 0.85] as Rgb,
};
const GLASS_ALPHA = 0.3;

/** Cross-sections of the cabin: z, middle height, half width, half height. */
const SECTIONS = [
  [-2.55, 1.45, 0.02, 0.02],
  [-2.42, 1.48, 0.38, 0.3],
  [-2.1, 1.56, 0.66, 0.54],
  [-1.6, 1.68, 0.86, 0.76],
  [-1.0, 1.77, 0.95, 0.89],
  [-0.3, 1.8, 0.97, 0.93],
  [0.45, 1.8, 0.93, 0.9],
  [1.1, 1.84, 0.76, 0.74],
  [1.65, 1.9, 0.48, 0.48],
  [2.1, 1.94, 0.25, 0.27],
] as const;
/** Points around one section, starting on the right and going over the top. */
const AROUND = 24;
/** Faces ahead of this section and above the sill are glass. */
const GLASS_TO = 4;
const SILL = -0.2;
/** Squarer than an ellipse: a roomy cabin. */
const SQUARENESS = 0.8;

const power = (v: number): number => Math.sign(v) * Math.abs(v) ** SQUARENESS;

function ringPoint(section: number, k: number): Point {
  const [z, y, halfW, halfH] = SECTIONS[section]!;
  const a = (k / AROUND) * Math.PI * 2;
  return [power(Math.cos(a)) * halfW, y + power(Math.sin(a)) * halfH, z];
}

const isGlass = (section: number, k: number): boolean => {
  const up = Math.sin(((k + 0.5) / AROUND) * Math.PI * 2);
  return section >= 1 && section < GLASS_TO && up > SILL;
};

/** White roof, blue sides, a sunflower stripe along the waist and a dark belly. */
function skinColour(k: number): Rgb {
  const up = Math.sin(((k + 0.5) / AROUND) * Math.PI * 2);
  if (up > 0.82) return LIVERY.white;
  if (up > -0.05) return LIVERY.blue;
  if (up > -0.6) return LIVERY.yellow;
  return LIVERY.blue;
}

function loft(scene: Scene, glass: boolean): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const colours: number[] = [];
  // Points are shared between faces of one colour, so the hull shades smooth with crisp stripes.
  const known = new Map<string, number>();
  const vertex = (section: number, k: number, colour: Rgb): number => {
    const key = `${section}/${k % AROUND}/${colour.join()}`;
    let index = known.get(key);
    if (index === undefined) {
      index = positions.length / 3;
      known.set(key, index);
      positions.push(...ringPoint(section, k % AROUND));
      colours.push(...colour, glass ? GLASS_ALPHA : 1);
    }
    return index;
  };
  for (let s = 0; s + 1 < SECTIONS.length; s++)
    for (let k = 0; k < AROUND; k++) {
      if (isGlass(s, k) !== glass) continue;
      const colour = glass ? LIVERY.glass : skinColour(k);
      const a = vertex(s, k, colour);
      const b = vertex(s, k + 1, colour);
      const c = vertex(s + 1, k + 1, colour);
      const d = vertex(s + 1, k, colour);
      indices.push(a, b, c, a, c, d);
    }
  return custom(scene, positions, indices, colours);
}

export const hullSkin = (scene: Scene): Mesh => loft(scene, false);
export const hullGlass = (scene: Scene): Mesh => loft(scene, true);

/** Frames around the panes and the seams of the two doors. */
export function hullFrames(scene: Scene): Mesh[] {
  const along = (k: number, from: number, to: number): Point[] =>
    Array.from({ length: to - from + 1 }, (_, i) => ringPoint(from + i, k));
  const around = (section: number, from: number, to: number): Point[] =>
    Array.from({ length: to - from + 1 }, (_, i) => ringPoint(section, from + i));
  const sillRight = AROUND - 1;
  const sillLeft = AROUND / 2 + 1;
  const frames = [
    tube(scene, along(AROUND / 4, 1, GLASS_TO), 0.035, LIVERY.dark),
    tube(scene, along(AROUND / 8, 1, GLASS_TO), 0.03, LIVERY.dark),
    tube(scene, along((AROUND * 3) / 8, 1, GLASS_TO), 0.03, LIVERY.dark),
    tube(scene, along(sillRight, 1, GLASS_TO), 0.035, LIVERY.dark),
    tube(scene, along(sillLeft, 1, GLASS_TO), 0.035, LIVERY.dark),
    tube(scene, around(GLASS_TO, -1, sillLeft), 0.045, LIVERY.dark),
    tube(scene, around(1, -1, sillLeft), 0.03, LIVERY.dark),
  ];
  // Rear door with its window, on both sides.
  for (const [low, high] of [
    [-3, 3],
    [AROUND / 2 - 3, AROUND / 2 + 3],
  ] as const) {
    for (const s of [GLASS_TO + 0, GLASS_TO + 2])
      frames.push(tube(scene, around(s, low, high), 0.018, LIVERY.dark, 4));
    frames.push(tube(scene, along(low, GLASS_TO, GLASS_TO + 2), 0.018, LIVERY.dark, 4));
    frames.push(tube(scene, along(high, GLASS_TO, GLASS_TO + 2), 0.018, LIVERY.dark, 4));
  }
  return frames;
}

/** The tapered tail boom, from inside the cabin to the tail. */
export function tailBoom(scene: Scene): Mesh[] {
  const stations = [
    [1.5, 1.92, 0.36],
    [2.6, 2.0, 0.24],
    [4.0, 2.08, 0.17],
    [5.25, 2.15, 0.1],
  ] as const;
  const sides = 12;
  const positions: number[] = [];
  const indices: number[] = [];
  const colours: number[] = [];
  stations.forEach(([z, y, r], s) => {
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      positions.push(Math.cos(a) * r, y + Math.sin(a) * r, z);
      colours.push(...(s === 2 ? LIVERY.yellow : LIVERY.blue), 1);
    }
    if (s === 0) return;
    for (let k = 0; k < sides; k++) {
      const a = (s - 1) * sides + k;
      const b = (s - 1) * sides + ((k + 1) % sides);
      indices.push(a, b, b + sides, a, b + sides, a + sides);
    }
  });
  const cap = positions.length / 3 - sides;
  for (let k = 1; k + 1 < sides; k++) indices.push(cap, cap + k, cap + k + 1);
  return [custom(scene, positions, indices, colours)];
}
