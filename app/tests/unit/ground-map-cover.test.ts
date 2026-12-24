import { expect, test } from 'bun:test';
import {
  CHANNEL,
  CROP,
  EARTH,
  PHASE_STEPS,
  ROW_M,
  TURN_STEPS,
  packKinds,
  unpackKinds,
} from '../../src/render/city/ground-map/cover-kinds';
import {
  BLOCKS,
  coverGrid,
  nextBlock,
  readyReach,
  slotOf,
} from '../../src/render/city/ground-map/cover-levels';
import { paintCover, rowsOf, shrink } from '../../src/render/city/ground-map/cover-raster';
import { createAnswers, emptySample } from '../../src/render/city/ground-map/ground-map-answers';
import type { Patch } from '../../src/render/city/ground-map/plan-types';

const patch = (over: Partial<Patch> = {}): Patch => ({
  x: 0,
  z: 0,
  ux: 1,
  uz: 0,
  halfU: 5,
  halfV: 3,
  round: 0,
  channel: CHANNEL.bed,
  weight: 1,
  kind: CROP.potato,
  turned: false,
  seed: 7,
  ...over,
});

function paint(patches: Patch[], texelM: number, side: number, fine: boolean) {
  const bytes = side * side * 4;
  const half = (side * texelM) / 2;
  const cover = new Uint8Array(bytes);
  const detail = fine ? new Uint8Array(bytes) : undefined;
  paintCover(patches, { x0: -half, z0: -half, side, texelM, cover, detail });
  const at = (x: number, z: number) =>
    (Math.floor((z + half) / texelM) * side + Math.floor((x + half) / texelM)) * 4;
  return { cover, detail: detail!, at };
}

test('kinds survive the packing', () => {
  for (const [crop, earth, hard] of [
    [7, 2, 3],
    [0, 0, 0],
    [4, 1, 2],
  ] as const)
    expect(unpackKinds(packKinds(crop, earth, hard))).toEqual({ crop, earth, hard });
});

test('the finest level is a ramp with its half on the border', () => {
  const { cover, at } = paint([patch()], 0.5, 64, true);
  expect(cover[at(0, 0) + 1]).toBe(255);
  expect(cover[at(8, 0) + 1]).toBe(0);
  // The texel middles 0.25 m on either side of the border at x = 5.
  const [inside, outside] = [cover[at(4.8, 0) + 1]!, cover[at(5.2, 0) + 1]!];
  expect((inside + outside) / 2).toBeCloseTo(127.5, -0.5);
  expect(inside).toBeGreaterThan(outside);
});

test('grass between two beds is seen on phones too', () => {
  for (const shift of [0, 0.3, 0.6, 0.9]) {
    const beds = [patch({ x: -5.3 + shift, seed: 1 }), patch({ x: 5.3 + shift, seed: 2 })];
    const { cover, at } = paint(beds, 1, 32, true);
    const row = [-2, -1, 0, 1, 2].map(x => cover[at(x + 0.5, 0.5) + 1]!);
    // Clearly less than the full bed, and near or below its border value of 127.
    expect(Math.min(...row)).toBeLessThan(135);
    expect(cover[at(-4.5, 0.5) + 1]).toBe(255);
  }
});

test('coarse levels keep the area of a bed', () => {
  const { cover } = paint([patch({ x: 1.3, z: -2.1, ux: 0.8, uz: 0.6 })], 9, 16, false);
  let area = 0;
  for (let o = 1; o < cover.length; o += 4) area += (cover[o]! / 255) * 81;
  expect(area).toBeGreaterThan(60 * 0.75);
  expect(area).toBeLessThan(60 * 1.35);
});

test('sand is marked in the fourth channel, trodden soil is not', () => {
  const of = (kind: number) => {
    const { cover, at } = paint([patch({ channel: CHANNEL.earth, kind })], 0.5, 64, true);
    return cover[at(0, 0) + 3];
  };
  expect(of(EARTH.sand)).toBe(255);
  expect(of(EARTH.soil)).toBe(0);
});

test('the first row of a bed starts at its border', () => {
  const bed = patch({ x: 812.4, z: -377.7, turned: true, kind: CROP.maize });
  const { turn, phase } = rowsOf(bed);
  const angle = (turn / TURN_STEPS) * Math.PI;
  const row = ROW_M[CROP.maize]!;
  const count = Math.floor(10 / row);
  const start = bed.x - (count * row) / 2;
  const place = (start * Math.cos(angle) + bed.z * Math.sin(angle)) / row - phase / PHASE_STEPS;
  expect(Math.abs(place - Math.round(place))).toBeLessThan(0.02);
});

test('smaller copies average four texels', () => {
  const picture = new Uint8Array(4 * 4 * 4).fill(100);
  picture[0] = 200;
  const [half, one] = shrink(picture, 4);
  expect(half!.length).toBe(16);
  expect(half![0]).toBe(125);
  expect(one!.length).toBe(4);
});

test('blocks fill the place around the eye, each in a slot of its own', () => {
  for (const lean of [false, true]) {
    const grid = coverGrid(lean);
    const held = new Map<string, string>();
    const has = (level: number, slot: number, bx: number, bz: number) =>
      held.get(`${level}/${slot}`) === `${bx},${bz}`;
    let count = 0;
    for (let next; (next = nextBlock(grid, -731, 1204, has)); count++) {
      const key = `${next.level}/${slotOf(next.bx, next.bz)}`;
      expect(held.has(key)).toBe(false);
      held.set(key, `${next.bx},${next.bz}`);
    }
    expect(count).toBeLessThanOrEqual(3 * BLOCKS * BLOCKS);
    grid.levels.forEach((level, n) => {
      const loaded = (slot: number, bx: number, bz: number) => has(n, slot, bx, bz);
      expect(readyReach(level, -731, 1204, loaded)).toBe(level.reachM);
      expect(readyReach(level, -731, 1204, () => false)).toBe(0);
    });
  }
});

test('answers on the CPU come from the block that is there', () => {
  const grid = coverGrid(false);
  const answers = createAnswers(grid);
  const { blockM, texelM } = grid.levels[0]!;
  const bytes = grid.blockSide ** 2 * 4;
  const [cover, detail] = [new Uint8Array(bytes), new Uint8Array(bytes)];
  paintCover([patch({ x: -30, z: 20 })], {
    ...{ x0: -blockM, z0: 0, side: grid.blockSide },
    ...{ texelM, cover, detail },
  });
  const out = emptySample();
  expect(answers.coverAtPoint(-30, 20, out)).toBe(false);
  const heard: number[][] = [];
  answers.onBlock((...box) => heard.push(box));
  answers.keep({ level: 0, bx: -1, bz: 0, cover: [cover], detail, planMs: 0, paintMs: 0 });
  expect(heard).toEqual([[-blockM, 0, 0, blockM]]);
  expect(answers.coverAtPoint(-30, 20, out)).toBe(true);
  expect(out).toMatchObject({ bed: 1, earth: 0, crop: CROP.potato, seed: 7 });
  expect(answers.coverAtPoint(-30 + 8 * blockM, 20, out)).toBe(false);
  answers.forget(slotOf(-1, 0));
  expect(answers.coverAtPoint(-30, 20, out)).toBe(false);
});

test('things are found although they stand beyond the cell of their house', () => {
  const answers = createAnswers(coverGrid(false));
  const spot = { kind: 'shed', x: 300, z: 10, yaw: 0, seed: 0 } as const;
  answers.addCells([{ cx: 0, cz: 0, plots: [], spots: [spot] }]);
  expect(answers.spotsNear(310, 10, 15)).toEqual([spot]);
  expect(answers.spotsNear(330, 10, 15)).toEqual([]);
});
