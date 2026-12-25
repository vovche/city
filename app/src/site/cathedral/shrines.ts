// Shrines, large and small pictures on the walls, their lamps and flowers.
import { seeded, type Region } from './atlas';
import type { Builder, Paint } from './builder';
import type { Facing, Lights } from './furnishings';
import type { Vec } from './light';
import type { Pictures } from './pictures';
import { NARTHEX, NAVE_U, NAVE_V, PIERS } from './plan';
import { BLUE_CLOTH, BLUE_PLASTER, BRASS, GOLD, IRON, LEAF, LINEN, RED, WOOD } from './palette';
import { stand } from './furnishings';
import { relief } from './walls';

/** A framed picture on a wall, `facing` into the room. */
function framed(
  builder: Builder,
  [u, y, v]: Vec,
  facing: Facing,
  w: number,
  h: number,
  region: Region,
  frame: Paint = GOLD,
): void {
  const [nu, nv] = facing;
  const du = Math.abs(nv) * (w / 2 + 0.07) + Math.abs(nu) * 0.05;
  const dv = Math.abs(nu) * (w / 2 + 0.07) + Math.abs(nv) * 0.05;
  builder.box([u - du, y - h / 2 - 0.07, v - dv], [u + du, y + h / 2 + 0.07, v + dv], frame);
  relief(builder, [u + nu * 0.015, y, v + nv * 0.015], facing, w, h, {
    color: [1, 1, 1],
    region,
    gloss: 0.1,
  });
}

/** A hanging red lamp before a picture. */
function lamp(builder: Builder, lights: Lights, [u, y, v]: Vec): void {
  builder.tube(
    [
      [u, y + 0.1, v],
      [u, y + 0.75, v],
    ],
    0.006,
    BRASS,
    3,
  );
  builder.lathe(
    [u, y, v],
    [
      [0.005, -0.1],
      [0.07, -0.02],
      [0.06, 0.06],
      [0.09, 0.1],
    ],
    RED,
    8,
  );
  lights.flame([u, y + 0.1, v], 0.5);
  lights.glow([u, y, v], 0.6, [0.25, 0.04, 0.02]);
}

export function shrines(builder: Builder, pictures: Pictures, lights: Lights): void {
  // The pale blue shrine with its arch and twisted columns, in the south-east chapel.
  const kiot = (u: number, v: number): void => {
    builder.box([u - 0.2, 0, v - 0.75], [u + 0.25, 0.9, v + 0.75], WOOD);
    builder.box([u - 0.05, 0.9, v - 0.65], [u + 0.2, 3, v + 0.65], BLUE_PLASTER);
    framed(builder, [u - 0.08, 1.9, v], [-1, 0], 0.6, 0.75, pictures.mothers[1]!);
    for (const side of [-0.55, 0.55])
      builder.lathe(
        [u - 0.12, 0.9, v + side],
        [
          [0.09, 0],
          [0.05, 0.2],
          [0.075, 0.6],
          [0.045, 1],
          [0.075, 1.4],
          [0.05, 1.75],
          [0.11, 2],
        ],
        GOLD,
        8,
      );
    builder.box([u - 0.14, 2.9, v - 0.7], [u + 0.2, 3.02, v + 0.7], GOLD);
    const bow: Vec[] = Array.from({ length: 13 }, (_, i) => {
      const t = (Math.PI * i) / 12;
      return [u - 0.05, 3 + Math.sin(t) * 0.65, v - Math.cos(t) * 0.65];
    });
    builder.tube(bow, 0.08, GOLD);
    builder.tube(
      [
        [u - 0.05, 3.65, v],
        [u - 0.05, 4.1, v],
      ],
      0.025,
      GOLD,
    );
    builder.tube(
      [
        [u - 0.05, 3.95, v - 0.14],
        [u - 0.05, 3.95, v + 0.14],
      ],
      0.022,
      GOLD,
    );
    lamp(builder, lights, [u - 0.45, 2.35, v]);
  };
  kiot(9.9, -9.2);
  // The large picture of the protecting veil in a dark pointed frame.
  for (const [u, sv] of [
    [-3, -1],
    [3.2, 1],
  ] as const) {
    const v = sv * (NAVE_V - 0.06);
    const facing: Facing = [0, -sv];
    framed(
      builder,
      [u, 2.6, v],
      facing,
      1.5,
      2.4,
      sv < 0 ? pictures.veil : pictures.mothers[2]!,
      IRON,
    );
    const gable = (du: number, y: number): Vec => [u + du, y, v - sv * 0.08];
    builder.tube([gable(-0.83, 3.85), gable(0, 4.45), gable(0.83, 3.85)], 0.09, IRON);
    lamp(builder, lights, [u, 1.75, v - sv * 0.5]);
    builder.box([u - 0.85, 0, v - 0.3], [u + 0.85, 0.85, v + 0.05], LINEN);
    for (const side of [-0.6, 0.6]) flowers(builder, [u + side, 0.85, v - sv * 0.18], 7);
  }
  // A gilded picture in a sunburst on its stand.
  const [u, v] = [3.2, 9.9];
  builder.box([u - 0.25, 0, v - 0.25], [u + 0.25, 1, v + 0.25], WOOD);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const r = i % 2 ? 0.5 : 0.7;
    builder.tube(
      [
        [u, 1.55, v],
        [u + Math.cos(a) * r, 1.55 + Math.sin(a) * r, v],
      ],
      0.025,
      GOLD,
      4,
    );
  }
  framed(builder, [u, 1.55, v - 0.08], [0, -1], 0.42, 0.52, pictures.mothers[0]!);
}

function flowers(builder: Builder, [u, y, v]: Vec, seed: number): void {
  const random = seeded(Math.round(seed + u * 13 + v * 17));
  builder.lathe(
    [u, y, v],
    [
      [0.07, 0],
      [0.12, 0.14],
      [0.06, 0.24],
      [0.09, 0.3],
    ],
    BLUE_CLOTH,
    8,
  );
  for (let i = 0; i < 11; i++) {
    const head: Vec = [
      u + (random() - 0.5) * 0.4,
      y + 0.45 + random() * 0.25,
      v + (random() - 0.5) * 0.3,
    ];
    builder.tube([[u, y + 0.28, v], head], 0.006, LEAF, 3);
    const color = (
      [
        [0.95, 0.9, 0.9],
        [0.85, 0.2, 0.35],
        [0.95, 0.75, 0.2],
      ] as const
    )[i % 3]!;
    builder.lathe(
      head,
      [
        [0.005, -0.04],
        [0.055, 0.01],
        [0.005, 0.04],
      ],
      { color },
      6,
    );
  }
}

export function wallIcons(builder: Builder, pictures: Pictures, lights: Lights): void {
  const random = seeded(17);
  const small = [...pictures.saints, ...pictures.medals, ...pictures.mothers];
  const pick = (): Region => small[Math.floor(random() * small.length)]!;
  // On the pier faces that look into the middle and at the door side.
  PIERS.forEach((r, i) => {
    const middle = (r.u0 + r.u1) / 2;
    const sv = Math.sign(r.v0 + r.v1);
    const inner = sv > 0 ? r.v0 : r.v1;
    framed(builder, [middle, 2.2, inner - sv * 0.05], [0, -sv], 0.65, 0.9, pictures.saints[i]!);
    framed(builder, [middle - 0.45, 3.45, inner - sv * 0.05], [0, -sv], 0.38, 0.48, pick());
    framed(builder, [middle + 0.45, 3.45, inner - sv * 0.05], [0, -sv], 0.38, 0.48, pick());
    if (i % 2 === 0) lamp(builder, lights, [middle, 1.55, inner - sv * 0.35]);
  });
  for (const sv of [-1, 1])
    for (const u of [-3.6, -2.7, 2.7, 3.6])
      framed(
        builder,
        [
          u,
          2 + (Math.abs(u) > 3 ? 0.35 : 0) + (sv > 0 ? 3.2 : 3.4) * Number(Math.abs(u) < 3),
          sv * (NAVE_V - 0.06),
        ],
        [0, -sv],
        0.45,
        0.6,
        pick(),
      );
  for (const v of [-5.4, 5.4]) framed(builder, [-NAVE_U + 0.06, 2.3, v], [1, 0], 0.9, 1.2, pick());
}

export function narthexIcons(builder: Builder, pictures: Pictures, lights: Lights): void {
  for (const side of [-1, 1]) {
    const v = side * 1.95;
    framed(
      builder,
      [NARTHEX.u1 - 0.06, 2.15, v],
      [-1, 0],
      0.85,
      2,
      pictures.saints[side < 0 ? 3 : 8]!,
      WOOD,
    );
    stand(builder, lights, [-15, 0, v * 0.97]);
  }
  for (const side of [-1, 1])
    framed(
      builder,
      [-18, 2.2, side * (NARTHEX.v1 - 0.06)],
      [0, -side],
      0.7,
      0.95,
      pictures.medals[side + 1]!,
    );
}
