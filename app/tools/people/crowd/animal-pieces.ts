// Dogs on a lead. Bones are rigid parts that turn about a pivot.
// Rest pose: the animal stands at the origin and looks to +z.
import { REGION, type AnimalRig } from '../../../src/render/avatars/crowd-format';
import {
  add,
  between,
  ellipsoid,
  join,
  rigid,
  smooth,
  tube,
  type Piece,
  type Skin,
  type Vec3,
} from './mesh-kit';

export interface AnimalModel {
  piece: Piece;
  bones: AnimalRig['bones'];
}

const FUR = REGION.skin;
const FUR_2 = REGION.shirt;
const COLLAR = REGION.accent;

interface DogShape {
  /** Height of the back, length from chest to rump, girth, metres. */
  height: number;
  length: number;
  girth: number;
  ears: 'up' | 'down';
  muzzle: number;
  tail: number;
}

function dog({ height, length, girth, ears, muzzle, tail }: DogShape): AnimalModel {
  const half = length / 2;
  const legLength = height - girth * 0.7;
  const neck: Vec3 = [0, height, half * 0.82];
  const head: Vec3 = [0, height + girth * 0.92, half + girth * 0.72];
  const tailRoot: Vec3 = [0, height + girth * 0.25, -half];
  const legs = [
    ['front_l', 1, half * 0.72],
    ['front_r', -1, half * 0.72],
    ['back_l', 1, -half * 0.75],
    ['back_r', -1, -half * 0.75],
  ] as const;
  const collar = add(neck, [0, (head[1] - neck[1]) * 0.45, (head[2] - neck[2]) * 0.45]);
  const bones: AnimalRig['bones'] = [
    ['body', -1, 0, height, 0],
    ['neck', 0, ...neck],
    ['head', 1, ...head],
    ['tail', 0, ...tailRoot],
    ...legs.map(([name, side, z]): AnimalRig['bones'][number] => [
      name,
      0,
      side * girth * 0.5,
      legLength,
      z,
    ]),
    // The far end of the lead: rests at the collar, drawn into the owner's hand.
    ['lead', 1, ...collar],
  ];
  const g = girth;
  const at = (region: number, bone: number) => ({ skin: rigid(bone), region });
  const trunk = tube(
    [
      [0, height, -half * 1.05],
      [0, height + g * 0.05, -half * 0.6],
      [0, height + g * 0.02, 0],
      [0, height - g * 0.05, half * 0.6],
      [0, height + g * 0.05, half],
    ],
    [g * 0.35, g * 0.72, g * 0.7, g * 0.86, g * 0.55],
    9,
    at(FUR, 0),
  );
  const throat = tube([neck, head], [g * 0.6, g * 0.46], 8, {
    skin: (p: Vec3): Skin => between(1, 2, smooth(neck[1], head[1], p[1])),
    region: FUR,
  });
  const skull = ellipsoid(
    add(head, [0, g * 0.12, g * 0.1]),
    [g * 0.5, g * 0.48, g * 0.58],
    9,
    6,
    at(FUR, 2),
  );
  const snout = tube(
    [add(head, [0, 0, g * 0.4]), add(head, [0, -g * 0.08, g * (0.7 + muzzle)])],
    [g * 0.32, g * 0.22],
    7,
    at(FUR_2, 2),
  );
  const nose = ellipsoid(
    add(head, [0, 0, g * (0.74 + muzzle)]),
    [g * 0.11, g * 0.09, g * 0.09],
    6,
    3,
    at(REGION.dark, 2),
  );
  const chest = ellipsoid(
    [0, height - g * 0.18, half * 0.82],
    [g * 0.5, g * 0.62, g * 0.4],
    7,
    5,
    at(FUR_2, 0),
  );
  const parts = [trunk, throat, skull, snout, nose, chest];
  for (const side of [-1, 1]) {
    parts.push(
      ellipsoid(
        add(head, [side * g * 0.24, g * 0.26, g * 0.55]),
        [g * 0.09, g * 0.1, g * 0.07],
        6,
        3,
        at(REGION.dark, 2),
      ),
    );
    const root = add(head, [side * g * 0.34, g * 0.42, -g * 0.05]);
    const tip =
      ears === 'up'
        ? add(root, [side * g * 0.1, g * 0.55, 0])
        : add(root, [side * g * 0.28, -g * 0.55, g * 0.06]);
    parts.push(
      tube(
        [root, add(root, [(tip[0] - root[0]) * 0.5, (tip[1] - root[1]) * 0.45, 0]), tip],
        [g * 0.16, g * 0.18, g * 0.04],
        5,
        at(FUR_2, 2),
      ),
    );
  }
  legs.forEach(([, side, z], i) => {
    const x = side * g * 0.5;
    const bend = i < 2 ? -g * 0.1 : g * 0.18;
    parts.push(
      tube(
        [
          [x, legLength + g * 0.25, z],
          [x, legLength * 0.5, z - bend],
          [x, g * 0.12, z],
        ],
        [g * 0.34, g * 0.19, g * 0.15],
        6,
        at(FUR, 4 + i),
      ),
      ellipsoid([x, g * 0.12, z + g * 0.1], [g * 0.19, g * 0.13, g * 0.26], 6, 3, at(FUR_2, 4 + i)),
    );
  });
  parts.push(
    tube(
      [0, 0.4, 0.75, 1].map((t): Vec3 =>
        add(tailRoot, [0, Math.sin(t * 1.9) * tail, -Math.sin(t * 1.35) * tail * 0.75]),
      ),
      [g * 0.2, g * 0.22, g * 0.2, g * 0.05],
      6,
      at(FUR, 3),
    ),
  );
  parts.push(
    tube(
      [add(collar, [0, -g * 0.07, -g * 0.05]), add(collar, [0, g * 0.07, g * 0.05])],
      [g * 0.59, g * 0.57],
      9,
      at(COLLAR, 1),
    ),
  );
  // The string sags a little on its way to the hand.
  const string = tube(
    [0, 0.25, 0.5, 0.75, 1].map((): Vec3 => [0, 0, 0]),
    [0.007, 0.007, 0.007, 0.007, 0.007],
    4,
    at(COLLAR, 1),
  );
  const perRow = 4;
  string.vertices.forEach((v, i) => {
    const row = Math.min(4, Math.max(0, Math.floor(i / perRow) - 1));
    const t = row / 4;
    const a = ((i % perRow) / perRow) * Math.PI * 2;
    const off: Vec3 = [Math.cos(a) * 0.007, Math.sin(a) * 0.007 - Math.sin(t * Math.PI) * 0.1, 0];
    v.p = add(collar, off);
    Object.assign(v, between(1, bones.length - 1, t));
    v.n = [Math.cos(a), Math.sin(a), 0];
  });
  // Every point of the string rests at the collar, so its faces are listed by hand.
  string.triangles = [];
  for (let row = 1; row < 5; row++)
    for (let c = 0; c < perRow; c++) {
      const [a, b] = [row * perRow + c, row * perRow + ((c + 1) % perRow)];
      string.triangles.push(a, a + perRow, b + perRow, a, b + perRow, b);
    }
  return { piece: join(...parts, string), bones };
}

export const ANIMALS: Record<string, () => AnimalModel> = {
  shepherd: () =>
    dog({ height: 0.5, length: 0.66, girth: 0.17, ears: 'up', muzzle: 0.38, tail: 0.3 }),
  spaniel: () =>
    dog({ height: 0.31, length: 0.46, girth: 0.13, ears: 'down', muzzle: 0.22, tail: 0.18 }),
  dachshund: () =>
    dog({ height: 0.19, length: 0.5, girth: 0.095, ears: 'down', muzzle: 0.45, tail: 0.17 }),
};
