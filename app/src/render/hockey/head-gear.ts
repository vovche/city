// Helmets, a visor and the mask of a goalkeeper, around the head of the body. Pure.
import { REGION } from '../avatars/crowd-format';
import { BONE } from '../avatars/people-bones';
import { add, rigid, type GearKit } from './gear-kit';
import type { Point } from '../avatars/crowd-vertex';
import type { Joint } from './skater-gear';

/** Middle of the skull from the joint of the head, m. */
const SKULL: Point = [0, 0.06, 0.018];
const SHELL: Point = [0.108, 0.122, 0.132];

interface Dome {
  middle: Point;
  size: Point;
  /** Height of the rim over the middle, by the angle from the face, rad. */
  rim: (angle: number) => number;
}

/** A point of the dome: `down` 0 at the crown, 1 at the rim. */
function onDome({ middle, size, rim }: Dome, angle: number, down: number, swell = 1): Point {
  const low = Math.acos(Math.max(-1, Math.min(1, rim(angle) / size[1])));
  const tilt = low * down;
  // Below the widest place the shell falls straight.
  const wide = tilt > Math.PI / 2 ? 1 - 0.25 * (1 - Math.sin(tilt)) : Math.sin(tilt);
  return [
    middle[0] + Math.sin(angle) * wide * size[0] * swell,
    middle[1] + Math.cos(tilt) * size[1] * swell,
    middle[2] + Math.cos(angle) * wide * size[2] * swell,
  ];
}

function shell(kit: GearKit, dome: Dome, region: number, from = -Math.PI, to = Math.PI): void {
  const around = kit.round + 4;
  const closed = to - from > 6;
  const count = closed ? around : Math.round((around * (to - from)) / 6.28) + 1;
  const angle = (k: number): number => from + ((to - from) * k) / (closed ? count : count - 1);
  const steps = kit.round > 8 ? 6 : 4;
  const rows = Array.from({ length: steps + 1 }, (_, i) =>
    Array.from({ length: count }, (_, k) => onDome(dome, angle(k), i / steps)),
  );
  // The turned-in edge gives the shell its thickness.
  rows.push(
    Array.from({ length: count }, (_, k) => {
      const p = onDome(dome, angle(k), 1, 0.9);
      return [p[0], rows[steps]![k]![1] + 0.004, p[2]] as Point;
    }),
  );
  const out = (p: Point): Point => [
    p[0] - dome.middle[0],
    p[1] - dome.middle[1],
    p[2] - dome.middle[2],
  ];
  kit.sheet(rows, out, region, rigid(BONE.head), closed);
}

export function helmet(kit: GearKit, joint: Joint): void {
  const middle = add(joint(BONE.head), SKULL);
  const head = rigid(BONE.head);
  // High over the brow, down over the ears and the back of the head.
  const rim = (angle: number): number => {
    const away = Math.abs(angle);
    return away < 0.95 ? 0.03 : away < 1.25 ? 0.03 - ((away - 0.95) / 0.3) * 0.1 : -0.07;
  };
  shell(kit, { middle, size: SHELL, rim }, REGION.accent);
  if (kit.round > 8) {
    // The ridges and the vents that tell a hockey helmet from any other one.
    for (const side of [-1, 1])
      kit.box(
        add(middle, [side * 0.045, 0.1, -0.005]),
        ...([
          [0.012, -side * 0.005, 0],
          [0, 0.012, 0],
          [0, 0, 0.055],
        ] as [Point, Point, Point]),
        ...([REGION.accent, head] as const),
      );
    for (const side of [-1, 1])
      for (const back of [0, 1])
        kit.box(
          add(middle, [side * 0.088, 0.07, 0.025 - back * 0.06]),
          ...([
            [0.006, 0.009, 0],
            [-0.004, 0.005, 0],
            [0, 0, 0.018],
          ] as [Point, Point, Point]),
          ...([REGION.dark, head] as const),
        );
  }
  // Two straps and a cup under the chin.
  for (const side of [-1, 1])
    kit.box(
      add(middle, [side * 0.072, -0.1, 0.045]),
      ...([
        [0.003, 0, 0],
        [side * 0.02, 0.045, -0.014],
        [0, 0, 0.007],
      ] as [Point, Point, Point]),
      ...([REGION.dark, head] as const),
    );
}

/** A clear half visor over the eyes. */
export function visor(kit: GearKit, joint: Joint): void {
  const middle = add(joint(BONE.head), SKULL);
  const wide = 1.05;
  const count = kit.round > 8 ? 9 : 5;
  const rows = [0.045, 0.0, -0.05].map((y, i) =>
    Array.from({ length: count }, (_, k): Point => {
      const angle = -wide + (2 * wide * k) / (count - 1);
      const swell = 1.03 + i * 0.03;
      return add(middle, [Math.sin(angle) * 0.108 * swell, y, Math.cos(angle) * 0.132 * swell]);
    }),
  );
  kit.sheet(
    rows,
    p => [p[0] - middle[0], 0, p[2] - middle[2]],
    REGION.glassesLens,
    rigid(BONE.head),
  );
}

/** The mask: a painted shell over the whole head and a cage before the face. */
export function mask(kit: GearKit, joint: Joint): void {
  const middle = add(joint(BONE.head), add(SKULL, [0, -0.02, 0.01]));
  const head = rigid(BONE.head);
  const size: Point = [0.118, 0.14, 0.145];
  const opening = 0.82;
  const rim = (angle: number): number => {
    const away = Math.abs(angle);
    if (away < opening) return 0.072;
    return away < opening + 0.25 ? 0.072 - ((away - opening) / 0.25) * 0.16 : -0.088;
  };
  shell(kit, { middle, size, rim }, REGION.mask);
  // The chin.
  const chin = [-0.07, -0.1, -0.135].map((y, i) =>
    Array.from({ length: 7 }, (_, k): Point => {
      const angle = -1.25 + (2.5 * k) / 6;
      const swell = 1.02 - i * 0.07;
      return add(middle, [Math.sin(angle) * 0.118 * swell, y, Math.cos(angle) * 0.15 * swell]);
    }),
  );
  kit.sheet(chin, p => [p[0] - middle[0], -0.05, p[2] - middle[2]], REGION.maskTrim, head);
  // The mane of colour over the crown.
  kit.box(
    add(middle, [0, 0.136, -0.01]),
    ...([
      [0.02, 0, 0],
      [0, 0.008, 0],
      [0, 0, 0.07],
    ] as [Point, Point, Point]),
    ...([REGION.maskTrim, head] as const),
  );
  const bar = 0.0032;
  const cage = (angle: number, y: number): Point =>
    add(middle, [Math.sin(angle) * 0.121, y, Math.cos(angle) * 0.158]);
  for (let k = -2; k <= 2; k++) {
    const angle = (k / 2) * 0.62;
    const p = cage(angle, 0);
    kit.box(p, [bar, 0, 0], [0, 0.078, 0], [0, 0, bar], REGION.metal, head);
  }
  for (const y of [-0.05, -0.02, 0.018, 0.05])
    for (let k = -2; k < 2; k++) {
      const a = cage((k / 2) * 0.82, y);
      const b = cage(((k + 1) / 2) * 0.82, y);
      const half: Point = [(b[0] - a[0]) / 2, 0, (b[2] - a[2]) / 2];
      kit.box(add(a, half), half, [0, bar, 0], [0, 0, bar], REGION.metal, head);
    }
}
