// From the borders of a plot to what lies in it: drive, paths, beaten yard, beds with rows, orchard.
// The shares are what gardens of the region look like, not data. Pure, runs in the worker.
import { CHANNEL, CROP, EARTH, HARD, type Channel } from './cover-kinds';
import { chance } from './plan-math';
import type { Plot, SpotKind, YardPlan } from './plan-types';

const DRIVE_HALF_M = 1.3;
/** Middle of the car to the middle of a wheel track, and half of its width. */
const TRACK_M = 0.78;
const TRACK_HALF_M = 0.32;
const DRIVE_HARD = [HARD.gravel, HARD.gravel, HARD.slabs, HARD.concrete] as const;
/** Free grass between two beds, m. */
const BED_GAP_M = 0.55;
/** Steps between fruit trees, m. */
const TREE_STEP_M = 5.2;

/** Main crops of a kitchen garden; potatoes take most of it. */
const FIELD_CROPS = [
  CROP.potato,
  CROP.potato,
  CROP.potato,
  CROP.potato,
  CROP.maize,
  CROP.sunflower,
  CROP.bare,
  CROP.cabbage,
] as const;
const SMALL_CROPS = [
  CROP.cabbage,
  CROP.onion,
  CROP.onion,
  CROP.berry,
  CROP.bare,
  CROP.flowers,
  CROP.potato,
] as const;

interface Extra {
  weight?: number;
  round?: number;
  turned?: boolean;
}

export function layYard(plot: Plot, plan: YardPlan): void {
  const { patches, spots } = plan;
  const { left, right, front, back, halfS, halfB, ux, uz, vx, vz } = plot;
  const roll = (n: number): number => chance(plot.seed, n + 100);
  const seedOf = (n: number): number => Math.floor(roll(n) * 256);

  /** A box from s0, b0 to s1, b1. */
  const put = (
    s0: number,
    s1: number,
    b0: number,
    b1: number,
    channel: Channel,
    kind: number,
    { weight = 1, round = 0, turned = false }: Extra = {},
  ): void => {
    if (s1 - s0 < 0.4 || b1 - b0 < 0.4) return;
    const s = (s0 + s1) / 2;
    const b = (b0 + b1) / 2;
    const halfU = (s1 - s0) / 2;
    const halfV = (b1 - b0) / 2;
    patches.push({
      x: plot.x + ux * s + vx * b,
      z: plot.z + uz * s + vz * b,
      ux,
      uz,
      halfU,
      halfV,
      round: Math.min(round, halfU, halfV),
      channel,
      weight,
      kind,
      turned,
      seed: seedOf(patches.length % 97),
    });
  };
  /** A path from one place to another. */
  const walk = (
    s0: number,
    b0: number,
    s1: number,
    b1: number,
    half: number,
    channel: Channel,
    kind: number,
    weight = 1,
  ): void => {
    const length = Math.hypot(s1 - s0, b1 - b0);
    if (length < 0.3) return;
    const as = (s1 - s0) / length;
    const ab = (b1 - b0) / length;
    const s = (s0 + s1) / 2;
    const b = (b0 + b1) / 2;
    patches.push({
      x: plot.x + ux * s + vx * b,
      z: plot.z + uz * s + vz * b,
      ux: ux * as + vx * ab,
      uz: uz * as + vz * ab,
      halfU: length / 2 + half,
      halfV: half,
      round: half,
      channel,
      weight,
      kind,
      turned: false,
      seed: seedOf(patches.length % 97),
    });
  };
  /** `turn`: quarter turns from "front to the street". */
  const stand = (kind: SpotKind, s: number, b: number, turn = 0): void => {
    spots.push({
      kind,
      x: plot.x + ux * s + vx * b,
      z: plot.z + uz * s + vz * b,
      yaw: Math.atan2(vx, vz) + (turn * Math.PI) / 2,
      seed: seedOf(300 + spots.length),
    });
  };

  const depth = back - halfB;
  const side = plot.drive === null ? (right > -left ? 1 : -1) : Math.sign(plot.drive);
  const yard = Math.min(depth, 5 + 4.5 * roll(1));
  const yardEnd = halfB + yard;
  // Which part of the plot people really use: behind the house and on the side of the drive.
  const reach = plot.drive === null ? side * (halfS + 2) : plot.drive + side * DRIVE_HALF_M;
  const yardLeft = Math.max(left + 0.6, Math.min(-halfS - 0.5, reach - 0.4));
  const yardRight = Math.min(right - 0.6, Math.max(halfS + 0.5, reach + 0.4));

  // Worn grass all around, beaten earth in the middle of it.
  put(yardLeft - 0.8, yardRight + 0.8, halfB - 2, yardEnd + 1.2, CHANNEL.earth, EARTH.soil, {
    weight: 0.55,
    round: 2.5,
  });
  put(yardLeft, yardRight, halfB - 1, halfB + yard * 0.8, CHANNEL.earth, EARTH.soil, {
    weight: 0.78 + 0.22 * roll(2),
    round: 1.8,
  });

  // The drive: from the asphalt through the gate, beside the house, into the yard.
  if (plot.drive !== null) {
    const end = halfB + yard * 0.55;
    const { drive, gate, driveKind } = plot;
    const straight = Math.abs(gate - drive) < 0.5;
    const enter = straight ? drive : gate;
    const legs: [number, number, number, number][] = straight
      ? [[drive, plot.road - 0.4, drive, end]]
      : [
          [enter, plot.road - 0.4, enter, front + 1.2],
          [enter, front + 1.2, drive, -halfB + 1.2],
          [drive, -halfB + 1.2, drive, end],
        ];
    for (const [s0, b0, s1, b1] of legs) {
      if (driveKind > 0) {
        walk(s0, b0, s1, b1, DRIVE_HALF_M, CHANNEL.hard, DRIVE_HARD[driveKind]!);
        continue;
      }
      walk(s0, b0, s1, b1, DRIVE_HALF_M + 0.2, CHANNEL.earth, EARTH.gravelly, 0.5);
      const length = Math.hypot(s1 - s0, b1 - b0) || 1;
      const [os, ob] = [(-(b1 - b0) / length) * TRACK_M, ((s1 - s0) / length) * TRACK_M];
      for (const track of [-1, 1])
        walk(
          s0 + os * track,
          b0 + ob * track,
          s1 + os * track,
          b1 + ob * track,
          TRACK_HALF_M,
          CHANNEL.earth,
          EARTH.gravelly,
        );
    }
  } else
    walk(plot.gate, plot.road - 0.4, plot.gate, front + 0.6, 0.6, CHANNEL.earth, EARTH.soil, 0.9);

  // From the gate to the door, and flowers under the front windows.
  const door = -side * halfS * 0.35;
  const paving = roll(4) < 0.45 ? HARD.slabs : HARD.concrete;
  if (-halfB - front > 1.6) {
    if (roll(5) < 0.7)
      walk(plot.gate, front + 0.6, door, -halfB - 0.6, 0.55, CHANNEL.hard, paving, 0.95);
    else walk(plot.gate, front + 0.6, door, -halfB - 0.6, 0.55, CHANNEL.earth, EARTH.soil, 0.9);
    if (roll(6) < 0.7 && -halfB - front > 2.4) {
      const [s0, s1] =
        plot.gate > door
          ? [left + 0.8, door - 0.9]
          : [Math.max(door, plot.gate) + 1.8, right - 0.8];
      const from = Math.max(s0, -halfS - 1.5);
      const to = Math.min(s1, halfS + 1.5);
      put(from, to, front + 0.4, front + 1.5, CHANNEL.bed, CROP.flowers);
      if (roll(7) < 0.5) put(from, to, -halfB - 1.7, -halfB - 0.75, CHANNEL.bed, CROP.flowers);
    }
  }

  layQuietSide();
  layGarden();

  /** The free strip beside the house, away from the drive: berries, herbs, flowers. */
  function layQuietSide(): void {
    const [s0, s1] = side > 0 ? [left + 0.7, -halfS - 1.3] : [halfS + 1.3, right - 0.7];
    if (s1 - s0 < 1.6 || roll(15) > 0.72) return;
    const count = Math.max(1, Math.round((s1 - s0) / 3.4));
    const each = (s1 - s0) / count;
    for (let i = 0; i < count; i++) {
      const crop = SMALL_CROPS[Math.floor(roll(16 + i) * SMALL_CROPS.length)]!;
      put(s0 + i * each, s0 + (i + 1) * each - 0.45, front + 0.9, halfB - 1, CHANNEL.bed, crop, {
        turned: true,
      });
    }
  }

  function layGarden(): void {
    const b0 = yardEnd + 0.9;
    let b1 = back - 0.9;
    const s0 = left + 0.55;
    const s1 = right - 0.55;
    const wide = s1 - s0;
    // The shed closes the yard on the quiet side; its path leads on to the end of the garden.
    const quiet = -side;
    const shedS = quiet > 0 ? Math.min(right - 2.6, halfS + 3) : Math.max(left + 2.6, -halfS - 3);
    const shedB = Math.min(yardEnd - 0.4, back - 2.2);
    if (depth > 7) {
      stand('shed', shedS, shedB, 0);
      put(shedS - 2.6, shedS + 2.6, shedB - 2.4, shedB + 2.2, CHANNEL.earth, EARTH.soil, {
        weight: 0.8,
        round: 1.2,
      });
      if (roll(8) < 0.6) stand('woodpile', shedS + quiet * -3.1, shedB, 0);
      if (roll(9) < 0.35) stand('kennel', side * halfS * 0.5, halfB + 1.6, 2);
      if (roll(10) < 0.4) stand('table', -side * halfS * 0.3, halfB + yard * 0.45, 1);
      if (roll(11) < 0.3) stand('well', side * (halfS - 0.5), yardEnd - 1, 0);
    }
    if (b1 - b0 < 3.5 || wide < 5) return;
    // One garden in nine has gone back to grass.
    if (roll(12) < 0.07) {
      walk(shedS, b0 - 1, shedS, b1, 0.35, CHANNEL.earth, EARTH.soil, 0.7);
      return;
    }
    const path = Math.max(s0 + 1, Math.min(s1 - 1, shedS));
    if (roll(13) < 0.45 && b1 - b0 > 16) {
      // Fruit trees at the far end stand in grass.
      const cut = b1 - (b1 - b0) * (0.25 + 0.2 * roll(14));
      const across = Math.max(1, Math.floor(wide / TREE_STEP_M));
      const rows = Math.max(1, Math.floor((b1 - cut) / TREE_STEP_M));
      for (let i = 0; i < across; i++)
        for (let k = 0; k < rows; k++) {
          const n = 400 + i * 16 + k;
          if (roll(n) < 0.12) continue;
          stand(
            'fruit_tree',
            s0 + ((i + 0.5) * wide) / across + (roll(n + 1) - 0.5) * 1.2,
            cut + ((k + 0.5) * (b1 - cut)) / rows + (roll(n + 2) - 0.5) * 1.2,
          );
        }
      walk(path, cut - 1, path, b1 - 2, 0.35, CHANNEL.earth, EARTH.soil, 0.6);
      b1 = cut - 0.6;
    } else stand('compost', quiet > 0 ? s1 - 0.8 : s0 + 0.8, b1 - 0.6);
    layBeds(s0, s1, b0, b1, path);
  }

  /** Small beds near the house, the long rows of potatoes behind them. */
  function layBeds(s0: number, s1: number, b0: number, b1: number, path: number): void {
    const pathHalf = 0.32;
    walk(path, b0 - 1.4, path, b1 - 0.3, pathHalf, CHANNEL.earth, EARTH.soil, 0.95);
    const kitchen = b1 - b0 > 11 ? b0 + 3 + 2.5 * roll(20) : b0;
    const strips: [number, number][] = [
      [s0, path - pathHalf - 0.15],
      [path + pathHalf + 0.15, s1],
    ];
    strips.forEach(([from, to], n) => {
      const wide = to - from;
      if (wide < 1.4) return;
      if (kitchen > b0) {
        // Narrow beds side by side, 1.3 m each, as far as an arm reaches from both sides.
        const count = Math.max(1, Math.floor(wide / 1.95));
        const each = wide / count;
        let crop: number = CROP.onion;
        for (let i = 0; i < count; i++) {
          if (i % 2 === 0)
            crop = SMALL_CROPS[Math.floor(roll(30 + n * 20 + i) * SMALL_CROPS.length)]!;
          const at = from + i * each;
          put(at + 0.2, at + each - 0.35, b0, kitchen - 0.5, CHANNEL.bed, crop, { turned: true });
        }
      }
      if (b1 - kitchen < 2) return;
      const fields = wide > 13 ? 2 : 1;
      const cut = from + wide * (0.4 + 0.25 * roll(60 + n));
      const parts: [number, number][] =
        fields === 2
          ? [
              [from, cut - BED_GAP_M],
              [cut, to],
            ]
          : [[from, to]];
      const turned = roll(61) < 0.72;
      parts.forEach(([a, b], k) => {
        const crop = FIELD_CROPS[Math.floor(roll(70 + n * 8 + k) * FIELD_CROPS.length)]!;
        const split = b1 - kitchen > 12 && roll(80 + n * 8 + k) < 0.45;
        const middle = split ? kitchen + (b1 - kitchen) * (0.35 + 0.3 * roll(90 + n * 8 + k)) : b1;
        put(a, b, kitchen, middle, CHANNEL.bed, crop, { turned });
        if (!split) return;
        const second = FIELD_CROPS[Math.floor(roll(75 + n * 8 + k) * FIELD_CROPS.length)]!;
        put(a, b, middle + BED_GAP_M, b1, CHANNEL.bed, second, { turned });
      });
      // A line of sunflowers or berries along the fence.
      if (roll(95 + n) < 0.35) {
        const edge = n ? s1 : s0;
        const crop = roll(97 + n) < 0.5 ? CROP.sunflower : CROP.berry;
        put(edge - (n ? 1.1 : 0), edge + (n ? 0 : 1.1), kitchen, b1, CHANNEL.bed, crop, {
          turned: true,
        });
      }
    });
  }
}
