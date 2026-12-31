// bun tools/things/fair/build.ts
// The stalls of the seasonal fair in Batiuka street: a table with a canopy or without, and what lies
// on it. Drawn here from scratch, with lettering of our own; writes public/assets/things/fair.
// Counts of triangles belong into EQUIPMENT (src/render/city/things/equipment.ts).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Vec3 } from '../../cars/soup';
import { EQUIPMENT } from '../../../src/render/city/things/equipment';
import type { LibraryJson } from '../../../src/render/city/things/library-types';
import { chance } from '../../../src/render/city/ground-map/plan-math';
import { lettering } from '../cafe/letters';
import { CANVAS, Mesh } from '../cafe/mesh';

const STEEL = 0x8f979a;
const CLOTH = 0xe4e1d6;
const WOOD = 0xb08a58;
const WOOD_DARK = 0x8c6a40;
const CARD = 0xf1eee2;
const INK = 0x2b3a30;
const SCALE = 0x5f8fa8;
const ENAMEL = 0xe6e6df;
const FOOT_M = -0.2;

const HALF_X = 1;
const HALF_Z = 0.4;
const TOP_M = 0.78;
/** The cloth hangs down to here, m. */
const HEM_M = 0.3;

const CANOPY = { halfX: 1.25, front: -0.85, back: 1.15, eave: 2.12, ridge: 2.55, skirt: 0.16 };

/** A table with its cloth, a scale on it and two crates behind it: the seller stands between. */
function table(m: Mesh, far: boolean, cloth: number | typeof CANVAS): void {
  m.box(cloth, [0, HEM_M, 0], [2 * HALF_X, TOP_M - HEM_M, 2 * HALF_Z], { bottom: !far });
  if (far) return;
  for (const x of [-HALF_X + 0.06, HALF_X - 0.06])
    for (const z of [-HALF_Z + 0.06, HALF_Z - 0.06])
      m.box(STEEL, [x, FOOT_M, z], [0.035, HEM_M - FOOT_M, 0.035]);
  // The scale: a body, a dial towards the buyer and the pan.
  m.box(SCALE, [0.8, TOP_M, 0.2], [0.26, 0.1, 0.26]);
  m.box(ENAMEL, [0.8, TOP_M + 0.1, 0.24], [0.2, 0.17, 0.05], { slant: 0.03 });
  m.box(STEEL, [0.8, TOP_M + 0.1, 0.1], [0.28, 0.015, 0.2]);
  crate(m, [-0.82, FOOT_M + 0.2, 0.9], 0.1);
  crate(m, [-0.8, 0.2, 0.9], -0.08);
}

/** An open crate of slats, 0.5 by 0.34 m, its floor at `y`. */
function crate(m: Mesh, [x, y, z]: Vec3, yaw = 0, w = 0.5, d = 0.34, h = 0.17): void {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
  const at = (u: number, v: number, up: number): Vec3 => [
    x + u * cos + v * sin,
    y + up,
    z - u * sin + v * cos,
  ];
  m.box(WOOD_DARK, at(0, 0, 0), [w - 0.02, 0.015, d - 0.02], { yaw });
  for (const up of [0.01, 0.095]) {
    for (const side of [-1, 1]) {
      m.box(WOOD, at(0, (side * d) / 2, up), [w, h / 2 - 0.02, 0.014], { yaw });
      m.box(WOOD, at((side * w) / 2, 0, up), [0.014, h / 2 - 0.02, d], { yaw });
    }
  }
}

function tent(far: boolean): Mesh {
  const m = new Mesh();
  table(m, far, CLOTH);
  const { halfX, front, back, eave, ridge, skirt } = CANOPY;
  const middle = (front + back) / 2;
  const sheet = (...points: Vec3[]): void =>
    far ? m.face(CANVAS, ...points) : m.cloth(CANVAS, CANVAS, ...points);
  sheet(
    [halfX, eave, front],
    [-halfX, eave, front],
    [-halfX, ridge, middle],
    [halfX, ridge, middle],
  );
  sheet([-halfX, eave, back], [halfX, eave, back], [halfX, ridge, middle], [-halfX, ridge, middle]);
  sheet([halfX, eave, back], [halfX, eave, front], [halfX, ridge, middle]);
  sheet([-halfX, eave, front], [-halfX, eave, back], [-halfX, ridge, middle]);
  sheet(
    [halfX, eave - skirt, front],
    [-halfX, eave - skirt, front],
    [-halfX, eave, front],
    [halfX, eave, front],
  );
  if (!far)
    m.stroke(
      CLOTH,
      [0, eave - skirt + 0.03, front - 0.008],
      [-1, 0, 0],
      [
        [-halfX + 0.01, 0],
        [halfX - 0.01, 0],
      ],
      0.035,
    );
  for (const x of [-halfX + 0.04, halfX - 0.04])
    for (const z of [front + 0.4, back - 0.04]) {
      const top = z < middle ? eave + ((ridge - eave) * (z - front)) / (middle - front) : eave;
      m.box(STEEL, [x, FOOT_M, z], [0.035, top - FOOT_M, 0.035]);
    }
  return m;
}

function openTable(far: boolean): Mesh {
  const m = new Mesh();
  table(m, far, CANVAS);
  return m;
}

type Round = readonly (readonly [along: number, radius: number])[];

/** A ball that stands, open below: nobody sees what it lies on. */
const dome = (long: number, wide: number): Round =>
  [-0.6, 0.15, 0.85, Math.PI / 2].map((a, i) => [
    long * Math.sin(a),
    i === 3 ? 0 : wide * Math.cos(a),
  ]);

/** What one grain looks like: axis 1 stands, 0 and 2 lie. */
interface Grain {
  shape: Round;
  /** Half of the room it takes, across and up, m. */
  room: number;
  up: number;
  colours: readonly number[];
  axis?: 0 | 1 | 2;
  sides?: number;
  /** Long ones keep so much further from the front and the back of a crate, m. */
  inset?: number;
  /** What sticks out of its top: a tail, a stalk. */
  tip?: { colour: number; from: number; to: number; radius: number };
}

let salt = 0;
const roll = (): number => chance(++salt, 17);
const shuffled = (from: number, to: number): number => from + (to - from) * roll();

function grain(m: Mesh, g: Grain, [x, y, z]: Vec3): void {
  const colour = g.colours[Math.floor(roll() * g.colours.length)]!;
  m.lathe(colour, [x, y, z], g.axis ?? 1, g.shape, g.sides ?? 6, true);
  if (!g.tip) return;
  const { from, to, radius } = g.tip;
  m.lathe(
    g.tip.colour,
    [x, y, z],
    1,
    [
      [from, radius],
      [to, 0],
    ],
    3,
  );
}

/** A crate on the table, heaped: rows of grains, and fewer of them in a second layer. */
function heap(m: Mesh, far: boolean, x: number, z: number, g: Grain, layers = 2): void {
  const [w, d] = [0.52, 0.36];
  if (far) {
    m.box(WOOD, [x, TOP_M, z], [w, 0.15, d]);
    m.box(g.colours[0]!, [x, TOP_M + 0.15, z], [w - 0.08, 0.05, d - 0.06]);
    return;
  }
  crate(m, [x, TOP_M, z], shuffled(-0.03, 0.03), w, d);
  m.box(g.colours[0]!, [x, TOP_M + 0.015, z], [w - 0.03, 0.1, d - 0.03]);
  for (let layer = 0; layer < layers; layer++) {
    const [halfX, halfZ] = [
      w / 2 - 0.02 - layer * g.room,
      d / 2 - 0.02 - (g.inset ?? 0) - layer * g.room,
    ];
    const across = Math.max(1, Math.floor(halfX / g.room));
    const deep = Math.max(1, Math.floor(halfZ / g.room));
    for (let i = 0; i < across; i++)
      for (let k = 0; k < deep; k++)
        grain(m, g, [
          x + ((i + 0.5) / across - 0.5) * 2 * halfX + shuffled(-0.006, 0.006),
          TOP_M + 0.125 + g.up * (1 + layer * 1.25) + shuffled(-0.008, 0.008),
          z + ((k + 0.5) / deep - 0.5) * 2 * halfZ + shuffled(-0.006, 0.006),
        ]);
  }
}

const LETTERS_M = 0.125;
const BRUSH_M = 0.02;

/** A card on the cloth with what is sold, towards the buyers. */
function card(m: Mesh, far: boolean, text: string): void {
  const faces = lettering(text, LETTERS_M, BRUSH_M, far ? 1 : 3);
  const half = Math.max(...faces.flat().map(([u]) => u)) + 0.07;
  const [low, high] = [0.46, 0.7];
  const z = -HALF_Z - 0.012;
  m.box(CARD, [0, low, z], [2 * half, high - low, 0.012], { bottom: !far });
  const ink = z - (far ? 0.03 : 0.009);
  m.sign(INK, [0, (low + high - LETTERS_M) / 2, ink], [-1, 0, 0], faces);
}

/** Three crates in a row; the scale stands at the right end. */
const crates = (m: Mesh, far: boolean, ...grains: [Grain, Grain, Grain]): void =>
  grains.forEach((g, i) => heap(m, far, -0.7 + i * 0.57, -0.16, g));

const STEM = { colour: 0x5c4630, from: 0.026, to: 0.05, radius: 0.004 };
const APPLES: Grain[] = [
  {
    shape: dome(0.034, 0.041),
    tip: STEM,
    room: 0.043,
    up: 0.03,
    colours: [0xb5302a, 0xc24a32, 0xa82a28],
  },
  {
    shape: dome(0.034, 0.041),
    tip: STEM,
    room: 0.043,
    up: 0.03,
    colours: [0xc9b545, 0xd4c25a, 0xc98f45],
  },
  {
    shape: dome(0.032, 0.039),
    tip: STEM,
    room: 0.042,
    up: 0.03,
    colours: [0x8fae48, 0x9dba58, 0xa9b95a],
  },
];
const potato = (...colours: number[]): Grain => ({
  shape: [
    [-0.05, 0],
    [-0.03, 0.031],
    [0.03, 0.031],
    [0.05, 0],
  ],
  axis: 0,
  room: 0.047,
  up: 0.026,
  colours,
});
const ONION: Grain = {
  shape: dome(0.034, 0.042),
  tip: { colour: 0xa9823f, from: 0.028, to: 0.064, radius: 0.009 },
  room: 0.044,
  up: 0.032,
  colours: [0xc08a3e, 0xb47a34, 0xcb9a4c],
};
const GARLIC: Grain = {
  ...ONION,
  tip: { ...ONION.tip!, colour: 0xd2c8b4 },
  colours: [0xe6dfd0, 0xdcd2c4],
};
const BEET: Grain = {
  shape: dome(0.044, 0.052),
  tip: { colour: 0x7d4a4a, from: 0.036, to: 0.062, radius: 0.014 },
  room: 0.056,
  up: 0.045,
  colours: [0x5e1f33, 0x6b2639, 0x54202f],
};
const CARROT: Grain = {
  shape: [
    [-0.1, 0],
    [-0.04, 0.014],
    [0.05, 0.022],
    [0.08, 0],
  ],
  inset: 0.05,
  axis: 2,
  room: 0.04,
  up: 0.021,
  sides: 5,
  colours: [0xd9732a, 0xe07f35, 0xcf6824],
};
const TOMATO: Grain = {
  shape: dome(0.032, 0.043),
  tip: { colour: 0x55783a, from: 0.029, to: 0.038, radius: 0.017 },
  room: 0.044,
  up: 0.029,
  colours: [0xc1301f, 0xcd3d28, 0xb82a1e],
};
const PINK: Grain = { ...TOMATO, colours: [0xc95a52, 0xd06a5e] };
const CUCUMBER: Grain = {
  shape: [
    [-0.074, 0],
    [-0.05, 0.023],
    [0.05, 0.023],
    [0.074, 0],
  ],
  inset: 0.02,
  axis: 2,
  room: 0.042,
  up: 0.022,
  sides: 5,
  colours: [0x4e7a35, 0x5b8740, 0x446d30],
};

/** Grains straight on the cloth: `rows` of x, z and the layer they lie in. */
function pile(m: Mesh, far: boolean, g: Grain, at: readonly (readonly [number, number, number])[]) {
  for (const [x, z, layer] of at) {
    const y = TOP_M + g.up * (1 + layer * 1.45);
    if (far) m.box(g.colours[0]!, [x, y - g.up, z], [g.room * 1.7, g.up * 1.8, g.room * 1.7]);
    else grain(m, g, [x, y, z]);
  }
}
const grid = (nx: number, nz: number, step: number, x: number, z: number, layer = 0) =>
  Array.from(
    { length: nx * nz },
    (_, i) =>
      [
        x + ((i % nx) - (nx - 1) / 2) * step,
        z + (Math.floor(i / nx) - (nz - 1) / 2) * step,
        layer,
      ] as const,
  );

function cabbage(m: Mesh, far: boolean): void {
  const g: Grain = {
    shape: dome(0.095, 0.114),
    room: 0.112,
    up: 0.09,
    sides: 10,
    colours: [0xa9c07c, 0xb8ca8c, 0x9ab56e],
  };
  // From afar the front row and the top one are all there is to see.
  if (far)
    pile(m, far, g, [...grid(7, 1, 0.225, -0.18, -0.24), ...grid(6, 1, 0.225, -0.18, -0.12, 1)]);
  else pile(m, far, g, [...grid(7, 3, 0.225, -0.18, -0.12), ...grid(6, 2, 0.225, -0.18, -0.12, 1)]);
}

function pumpkins(m: Mesh, far: boolean): void {
  const pumpkin = (r: number, ...colours: number[]): Grain => ({
    shape: [
      [-0.72 * r, 0],
      [-0.66 * r, 0.5 * r],
      [-0.2 * r, 0.97 * r],
      [0.2 * r, 0.97 * r],
      [0.62 * r, 0.55 * r],
      [0.55 * r, 0.12 * r],
    ],
    room: r,
    up: 0.72 * r,
    sides: 11,
    colours,
  });
  const orange = [0xcf7a2a, 0xd98a36, 0xc46f28];
  for (const [r, x, z, ...colours] of [
    [0.19, -0.76, -0.14, ...orange],
    [0.15, -0.4, -0.2, ...orange],
    [0.17, -0.06, -0.14, 0x8f9f7c, 0x9aa886],
    [0.14, 0.27, -0.22, ...orange],
    [0.12, -0.42, 0.14, ...orange],
    [0.12, 0.22, 0.12, 0xd7b25c],
    [0.11, 0.55, -0.2, ...orange],
  ] as const) {
    pile(m, far, pumpkin(r, ...colours), [[x, z, 0]]);
    if (!far) m.box(0x7c7a4c, [x, TOP_M + 1.24 * r, z], [0.03, 0.06, 0.03], { yaw: r * 30 });
  }
}

/** Jars of three sizes in rows, light honey and dark. */
function honey(m: Mesh, far: boolean): void {
  const jar = (x: number, z: number, r: number, h: number, colour: number, lid: number): void => {
    if (far) return m.box(colour, [x, TOP_M, z], [r * 1.8, h, r * 1.8]);
    m.lathe(
      colour,
      [x, TOP_M, z],
      1,
      [
        [0, r * 0.92],
        [0.012, r],
        [h * 0.8, r],
        [h * 0.9, r * 0.82],
      ],
      9,
    );
    m.lathe(
      lid,
      [x, TOP_M + h * 0.9, z],
      1,
      [
        [0, r * 0.88],
        [0.016, r * 0.88],
        [0.018, 0],
      ],
      9,
    );
  };
  const amber = [0xd08a1e, 0xe0ab3c, 0xa9621a, 0xe6c266];
  const lids = [0xe3e0d4, 0xd9b83a, 0xc9ccca];
  const rows = [
    [0.1, 0.062, 0.2, 8],
    [-0.07, 0.05, 0.14, 10],
    [-0.21, 0.04, 0.1, 12],
  ] as const;
  for (const [n, [z, r, h, count]] of rows.entries()) {
    const step = 1.44 / count;
    for (let i = 0; i < count; i += far ? 2 : 1)
      jar(-0.9 + step * (i + 0.5), z, r, h, amber[Math.floor((i / count) * 4 + n) % 4]!, lids[n]!);
  }
}

const signed =
  (text: string, draw: (m: Mesh, far: boolean) => void) =>
  (far: boolean): Mesh => {
    const m = new Mesh();
    draw(m, far);
    card(m, far, text);
    return m;
  };

const MODELS = {
  'fair-tent': tent,
  'fair-table': openTable,
  'fair-honey': signed('МЕД', honey),
  'fair-potatoes': signed('КАРТОПЛЯ', (m, far) =>
    crates(
      m,
      far,
      potato(0xb8965e, 0xc2a26a, 0xad8a54),
      potato(0xa8665a, 0xb27264),
      potato(0xc4aa74, 0xb8965e),
    ),
  ),
  'fair-apples': signed('ЯБЛУКА', (m, far) => crates(m, far, APPLES[0]!, APPLES[1]!, APPLES[2]!)),
  'fair-cabbage': signed('КАПУСТА', cabbage),
  'fair-carrots': signed('МОРКВА', (m, far) => crates(m, far, CARROT, CARROT, BEET)),
  'fair-beets': signed('БУРЯК', (m, far) => crates(m, far, BEET, BEET, CARROT)),
  'fair-onions': signed('ЦИБУЛЯ', (m, far) => crates(m, far, ONION, ONION, GARLIC)),
  'fair-pumpkins': signed('ГАРБУЗИ', pumpkins),
  'fair-tomatoes': signed('ПОМІДОРИ', (m, far) => crates(m, far, TOMATO, PINK, TOMATO)),
  'fair-cucumbers': signed('ОГІРКИ', (m, far) => crates(m, far, CUCUMBER, CUCUMBER, TOMATO)),
};
for (const [name, draw] of Object.entries(MODELS)) {
  const about: LibraryJson['things'][string] = EQUIPMENT[name as keyof typeof MODELS];
  const counts: number[] = [];
  for (const far of [false, true]) {
    salt = 0;
    const mesh = draw(far);
    counts.push(mesh.count);
    const file = `${name}${far ? '_far' : ''}`;
    const glb = await mesh.glb(file, about.paint ?? '');
    writeFileSync(join(import.meta.dir, `../../../public/assets/things/fair/${file}.glb`), glb);
    console.log(file, mesh.count, glb.length);
  }
  if (`${counts}` !== `${about.triangles}`) console.warn(`${name}: EQUIPMENT wants [${counts}]`);
}
