// Main and tail rotor: hub, shaped blades with yellow tips and the discs that stand for the blades
// at full speed. All around the rotor's own origin.
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import { LIVERY } from './helicopter-hull';
import { ball, box, custom, tube, type Rgb } from './helicopter-parts';

const BLADE: Rgb = [0.16, 0.18, 0.22];
const MAIN_BLADES = 3;
/** Blade sections: distance from the hub, chord, thickness, twist. */
const MAIN_SECTIONS = [
  [0.45, 0.16, 0.06, 0.2],
  [0.9, 0.36, 0.06, 0.16],
  [3.7, 0.3, 0.04, 0.08],
  [4.1, 0.28, 0.035, 0.06],
  [4.3, 0.14, 0.02, 0.05],
] as const;
const TIP_FROM = 3;

function blade(scene: Scene, turn: number): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const colours: number[] = [];
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  MAIN_SECTIONS.forEach(([r, chord, thick, twist], s) => {
    // A diamond section: leading edge, top, trailing edge, bottom.
    for (const [across, up] of [
      [-0.5, 0],
      [-0.15, 0.5],
      [0.5, 0],
      [-0.15, -0.5],
    ] as const) {
      const z = across * chord;
      const y = up * thick - across * chord * twist;
      positions.push(r * cos + z * sin, y, -r * sin + z * cos);
      colours.push(...(s >= TIP_FROM ? LIVERY.yellow : BLADE), 1);
    }
    if (s === 0) return;
    for (let k = 0; k < 4; k++) {
      const a = (s - 1) * 4 + k;
      const b = (s - 1) * 4 + ((k + 1) % 4);
      indices.push(a, b, b + 4, a, b + 4, a + 4);
    }
  });
  const end = (MAIN_SECTIONS.length - 1) * 4;
  indices.push(end, end + 1, end + 2, end, end + 2, end + 3);
  return custom(scene, positions, indices, colours);
}

export function mainBlades(scene: Scene): Mesh[] {
  const parts: Mesh[] = [
    ball(scene, [0.46, 0.24, 0.46], [0, 0, 0], LIVERY.yellow, 8),
    ball(scene, [0.18, 0.22, 0.18], [0, 0.11, 0], LIVERY.dark, 6),
  ];
  for (let i = 0; i < MAIN_BLADES; i++) {
    const turn = (i * Math.PI * 2) / MAIN_BLADES;
    parts.push(blade(scene, turn));
    parts.push(
      tube(
        scene,
        [
          [0.15 * Math.cos(turn), 0, -0.15 * Math.sin(turn)],
          [0.55 * Math.cos(turn), 0, -0.55 * Math.sin(turn)],
        ],
        0.045,
        BLADE,
      ),
    );
  }
  return parts;
}

export function tailBlades(scene: Scene): Mesh[] {
  return [
    ball(scene, [0.14, 0.17, 0.17], [0, 0, 0], LIVERY.yellow, 6),
    box(scene, [0.035, 1.24, 0.13], [0, 0, 0], BLADE),
    box(scene, [0.045, 0.2, 0.14], [0, 0.7, 0], LIVERY.yellow),
    box(scene, [0.045, 0.2, 0.14], [0, -0.7, 0], LIVERY.yellow),
  ];
}

/** Rings of the disc: share of the radius, colour and how solid it is. */
const RINGS: readonly [number, Rgb, number][] = [
  [0.12, BLADE, 0],
  [0.5, BLADE, 0.1],
  [0.86, BLADE, 0.2],
  [0.9, LIVERY.yellow, 0.42],
  [0.98, LIVERY.yellow, 0.34],
  [1, LIVERY.yellow, 0],
];
const DISC_SIDES = 32;

export function discMesh(scene: Scene, radius: number, axis: 'x' | 'y'): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const colours: number[] = [];
  RINGS.forEach(([share, colour, alpha], ring) => {
    for (let k = 0; k < DISC_SIDES; k++) {
      const a = (k / DISC_SIDES) * Math.PI * 2;
      const u = Math.cos(a) * radius * share;
      const v = Math.sin(a) * radius * share;
      positions.push(...(axis === 'y' ? [u, 0.02, v] : [0, u, v]));
      colours.push(...colour, alpha);
    }
    if (ring === 0) return;
    for (let k = 0; k < DISC_SIDES; k++) {
      const a = (ring - 1) * DISC_SIDES + k;
      const b = (ring - 1) * DISC_SIDES + ((k + 1) % DISC_SIDES);
      indices.push(a, b, b + DISC_SIDES, a, b + DISC_SIDES, a + DISC_SIDES);
    }
  });
  return custom(scene, positions, indices, colours);
}
