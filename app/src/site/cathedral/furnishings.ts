// What stands and hangs in the church: chandeliers, candle stands, the lecterns, the altar rail,
// shrines, large and small pictures, lamps, flowers and the candle counter.
import { seeded } from './atlas';
import type { Builder } from './builder';
import type { Vec } from './light';
import type { Pictures } from './pictures';
import { COUNTER, RAIL_HALF, RAIL_U, STANDS } from './plan';
import { BLUE_CLOTH, BLUE_PLASTER, BRASS, GOLD, IVORY, LEAF, LINEN, WAX, WOOD } from './palette';
import { narthexIcons, shrines, wallIcons } from './shrines';
import { relief } from './walls';

export interface Lights {
  /** A candle flame with its halo at the top of the wick. */
  flame(at: Vec, size: number): void;
  /** A soft light without a flame. */
  glow(at: Vec, size: number, color: readonly [number, number, number]): void;
}

export type Facing = readonly [number, number];

export function furnishings(builder: Builder, pictures: Pictures, lights: Lights): void {
  builder.room('nave');
  chandelier(builder, lights, [0, 7.6, 0], 1.7, 37.1, [16, 12, 9, 6]);
  chandelier(builder, lights, [6.8, 7, 0], 1.2, 16.9, [8, 6, 4]);
  for (const at of STANDS.slice(0, 4)) stand(builder, lights, [at.u, 0, at.v]);
  for (const at of STANDS.slice(6, 8)) stand(builder, lights, [at.u, 0, at.v]);
  lectern(builder, [5.9, 0, 0]);
  table(builder, pictures, lights, [7.4, 0, 0]);
  rail(builder);
  shrines(builder, pictures, lights);
  wallIcons(builder, pictures, lights);
  counter(builder, lights);
  plants(builder, [
    [9, -5.9],
    [9, 5.9],
    [-11.2, -6.8],
    [-11.2, 4.6],
  ]);
  builder.room('narthex');
  chandelier(builder, lights, [-18, 4.6, 0], 0.7, 7.4, [6, 4]);
  stand(builder, lights, [-20.9, 0, -3.2]);
  narthexIcons(builder, pictures, lights);
  builder.room('nave');
}

/** A brass chandelier: a turned stem and rings of curved arms with candles. */
function chandelier(
  builder: Builder,
  lights: Lights,
  [u, y, v]: Vec,
  radius: number,
  hook: number,
  tiers: readonly number[],
): void {
  const height = radius * 1.7;
  builder.tube(
    [
      [u, y + height, v],
      [u, hook, v],
    ],
    0.025,
    BRASS,
    4,
  );
  builder.lathe(
    [u, y, v],
    [
      [0.02, -0.2],
      [0.07, -0.08],
      [0.02, 0.02],
      [0.16, 0.12],
      [0.19, 0.28],
      [0.06, 0.42],
      [0.04, height * 0.35],
      [0.13, height * 0.42],
      [0.04, height * 0.55],
      [0.1, height * 0.68],
      [0.03, height * 0.8],
      [0.07, height * 0.9],
      [0.01, height],
    ],
    BRASS,
    8,
  );
  tiers.forEach((count, tier) => {
    const reach = radius * (1 - tier * 0.22);
    const level = y + 0.3 + (tier * height * 0.8) / tiers.length;
    for (let i = 0; i < count; i++) {
      const a = ((i + tier * 0.5) / count) * Math.PI * 2;
      const at = (r: number, dy: number): Vec => [
        u + Math.cos(a) * r,
        level + dy,
        v + Math.sin(a) * r,
      ];
      builder.tube(
        [
          at(0.06, 0.12),
          at(reach * 0.3, -0.12),
          at(reach * 0.6, -0.16),
          at(reach * 0.88, -0.05),
          at(reach, 0.14),
        ],
        0.022 * Math.sqrt(radius),
        BRASS,
        4,
      );
      builder.tube(
        [at(reach * 0.45, -0.14), at(reach * 0.5, 0.12), at(reach * 0.36, 0.14)],
        0.012,
        BRASS,
        3,
      );
      builder.lathe(
        at(reach, 0.14),
        [
          [0.02, 0],
          [0.08, 0.04],
          [0.02, 0.05],
        ],
        BRASS,
        6,
      );
      builder.tube([at(reach, 0.18), at(reach, 0.4)], 0.017, WAX, 4);
      lights.flame(at(reach, 0.41), 1.3);
    }
  });
  lights.glow([u, y + height * 0.4, v], radius * 2.6, [0.16, 0.1, 0.04]);
}

/** A tall brass candle stand with a dish of thin candles. */
export function stand(builder: Builder, lights: Lights, [u, y, v]: Vec): void {
  builder.lathe(
    [u, y, v],
    [
      [0.24, 0],
      [0.22, 0.05],
      [0.07, 0.12],
      [0.04, 0.5],
      [0.09, 0.56],
      [0.035, 0.66],
      [0.03, 1.08],
      [0.26, 1.14],
      [0.28, 1.18],
      [0.02, 1.19],
    ],
    BRASS,
    12,
  );
  const random = seeded(Math.round(u * 97 + v * 31));
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4;
    const r = 0.035 + 0.2 * Math.sqrt(i / 17);
    const top = 1.34 + random() * 0.16;
    const at = (h: number): Vec => [u + Math.cos(a) * r, y + h, v + Math.sin(a) * r];
    builder.tube([at(1.18), at(top)], 0.008, WAX, 3);
    lights.flame(at(top), 0.6);
  }
  lights.glow([u, y + 1.45, v], 1.1, [0.2, 0.12, 0.04]);
}

/** The slanted stand in the middle, under a blue cover with a gold cross. */
function lectern(builder: Builder, [u, y, v]: Vec): void {
  builder.box([u - 0.25, y, v - 0.34], [u + 0.25, y + 1.05, v + 0.34], WOOD);
  builder.box([u - 0.32, y + 1.05, v - 0.42], [u + 0.32, y + 1.16, v + 0.42], BLUE_CLOTH);
  builder.box([u - 0.33, y + 0.82, v - 0.43], [u - 0.3, y + 1.08, v + 0.43], BLUE_CLOTH);
  builder.box([u - 0.262, y + 0.3, v - 0.025], [u - 0.25, y + 0.75, v + 0.025], GOLD);
  builder.box([u - 0.262, y + 0.55, v - 0.13], [u - 0.25, y + 0.6, v + 0.13], GOLD);
}

function table(builder: Builder, pictures: Pictures, lights: Lights, [u, y, v]: Vec): void {
  builder.box([u - 0.4, y, v - 0.55], [u + 0.4, y + 0.9, v + 0.55], IVORY);
  builder.box([u - 0.44, y + 0.9, v - 0.6], [u + 0.44, y + 0.98, v + 0.6], GOLD);
  relief(builder, [u - 0.4, y + 0.45, v], [-1, 0], 0.7, 0.6, {
    color: [1, 0.78, 0.3],
    region: pictures.crest,
    gloss: 0.6,
  });
  builder.face([u - 0.1, y + 1, v - 0.25], [0, 0, 0.5], [0.28, 0.34, 0], {
    color: [1, 1, 1],
    region: pictures.mothers[0]!,
  });
  for (const side of [-1, 1]) {
    builder.lathe(
      [u, y + 0.98, v + side * 0.45],
      [
        [0.08, 0],
        [0.02, 0.06],
        [0.015, 0.3],
        [0.04, 0.33],
      ],
      BRASS,
      6,
    );
    lights.flame([u, y + 1.38, v + side * 0.45], 0.8);
  }
}

/** The low rail in front of the step: posts, turned balusters and a wooden hand rail. */
function rail(builder: Builder): void {
  for (let v = -RAIL_HALF; v <= RAIL_HALF + 0.01; v += 0.32) {
    if (Math.abs(v) < 0.95) continue;
    builder.lathe(
      [RAIL_U + 0.15, 0, v],
      [
        [0.05, 0],
        [0.03, 0.15],
        [0.06, 0.35],
        [0.025, 0.55],
        [0.035, 0.8],
      ],
      GOLD,
      5,
    );
  }
  for (const side of [-1, 1]) {
    const [a, b] = side < 0 ? [-RAIL_HALF, -0.95] : [0.95, RAIL_HALF];
    builder.box([RAIL_U + 0.08, 0.8, a], [RAIL_U + 0.22, 0.88, b], WOOD);
    builder.box([RAIL_U + 0.1, 0, a], [RAIL_U + 0.2, 0.06, b], WOOD);
  }
}

function counter(builder: Builder, lights: Lights): void {
  const { u0, u1, v0, v1 } = COUNTER;
  builder.box([u0, 0, v0], [u1, 1.05, v1], WOOD);
  for (let u = u0 + 0.15; u < u1 - 0.3; u += 0.55)
    builder.box([u, 0.15, v0 - 0.015], [u + 0.4, 0.9, v0], BLUE_PLASTER);
  builder.box([u0 - 0.08, 1.05, v0 - 0.1], [u1 + 0.08, 1.12, v1 + 0.08], WOOD);
  const random = seeded(3);
  for (let i = 0; i < 40; i++) {
    const at: Vec = [u0 + 0.2 + random() * 0.5, 1.12, v0 + 0.1 + random() * 0.5];
    builder.tube([at, [at[0], 1.14 + random() * 0.02, at[2] + 0.28]], 0.012, WAX, 3);
  }
  lights.glow([u0 + 1.4, 1.5, v0 + 0.3], 0.8, [0.18, 0.12, 0.05]);
}

function plants(builder: Builder, spots: readonly Facing[]): void {
  const random = seeded(8);
  for (const [u, v] of spots) {
    builder.lathe(
      [u, 0, v],
      [
        [0.14, 0],
        [0.24, 0.4],
        [0.21, 0.42],
      ],
      LINEN,
      9,
    );
    for (let i = 0; i < 22; i++) {
      const a = random() * Math.PI * 2;
      const r = 0.25 + random() * 0.4;
      const top = 0.7 + random() * 0.9;
      builder.tube(
        [
          [u, 0.4, v],
          [u + Math.cos(a) * r * 0.5, top, v + Math.sin(a) * r * 0.5],
          [u + Math.cos(a) * r, top - 0.25, v + Math.sin(a) * r],
        ],
        0.022,
        LEAF,
        3,
      );
    }
  }
}
