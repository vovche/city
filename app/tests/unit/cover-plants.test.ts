import { describe, expect, test } from 'bun:test';
import manifest from '../../public/assets/plants/plants.json';
import { bushMesh, BUSH_CARDS, BUSH_CORNER_BYTES } from '../../src/render/cover/bush-mesh';
import { BUSHES, BUSH_CELL_M, onStadium, planBush } from '../../src/render/cover/bush-plan';
import { createCellRing } from '../../src/render/cover/cell-ring';
import { HEDGE_VERTEX_BYTES, hedgeMesh, type HedgeRow } from '../../src/render/cover/hedge-mesh';
import { HEIGHT_FROM_M, SURVEY_CELLS } from '../../src/render/cover/ground-survey';
import { BLOCK_M, copyBlock, slotOf, WINDOW_M } from '../../src/render/cover/ground-window';
import { coverageLevels, seenShare } from '../../src/render/cover/mip-coverage';
import { pressBox } from '../../src/render/cover/pressed-grass';
import {
  HABITAT,
  HABITATS,
  MIX_SLOTS,
  MIXES,
  mixWords,
  RINGS,
  SPECIES,
  SPECIES_NAMES,
  SPECIES_VECTORS,
  speciesFloats,
} from '../../src/render/cover/species';
import { GROUND_KIND } from '../../src/render/city/ground-kinds';
import type { PlantManifest } from '../../src/render/cover/plant-pictures';

const pictures = manifest.pictures as unknown as PlantManifest['pictures'];
/** A surveyed cell: 20 m high, `kind`, far from edges, `wallSteps` of 0.25 m from a wall. */
const word = (kind: number, wallSteps: number, extra = 0): number =>
  (Math.round((20 - HEIGHT_FROM_M) * 100) |
    ((kind | extra) << 16) |
    (15 << 24) |
    (wallSteps << 28)) >>>
  0;

describe('plants', () => {
  test('every species and bush has its picture', () => {
    for (const { picture } of Object.values(SPECIES)) expect(pictures[picture]).toBeDefined();
    for (const { picture } of BUSHES) expect(pictures[picture]).toBeDefined();
    const floats = speciesFloats(pictures);
    expect(floats.length).toBe(SPECIES_NAMES.length * SPECIES_VECTORS * 4);
    expect(floats.every(Number.isFinite)).toBe(true);
  });

  test('no bush grows on the pitch of the stadium', () => {
    const lawn = word(GROUND_KIND.lawn, 15);
    const out = new Float32Array(4);
    let beside = 0;
    for (let x = 30; x < 74; x++)
      for (let z = 340; z < 385; z++) {
        if (!planBush(x, z, () => lawn, out, 0)) continue;
        expect(onStadium(out[0]!, out[2]!)).toBeFalse();
        beside++;
      }
    expect(beside).toBeGreaterThan(0);
    // Both goals of the map.
    expect(onStadium(189.8, 1485.4) && onStadium(222.3, 1413.5)).toBeTrue();
  });

  test('the shader finds the mix of a ring and a habitat where the table has it', () => {
    const bytes = new Uint8Array(mixWords().buffer);
    const ring = RINGS.indexOf('plants');
    const at = (ring * HABITATS + HABITAT.fence) * MIX_SLOTS;
    const names = [...bytes.subarray(at, at + MIX_SLOTS)].map(n => SPECIES_NAMES[n]);
    expect(names.filter(name => name === 'nettles').length).toBe(MIXES.plants.fence!.nettles!);
    const none = (ring * HABITATS + HABITAT.none) * MIX_SLOTS;
    expect(bytes.subarray(none, none + MIX_SLOTS).every(n => n === 255)).toBe(true);
  });

  test('a ring takes the seen green cells around the eye, nearest first', () => {
    const ring = createCellRing(8, 40);
    // Everything east of x = 1000 is seen, by a plane that is not normalised.
    const planes = new Float64Array(16);
    for (let p = 0; p < 4; p++) planes.set([3, 0, 0, -3000], p * 4);
    const view = { eye: [1004, 20, -500], planes } as unknown as Parameters<typeof ring.choose>[0];
    const window = { isGreen: (bx: number) => bx !== 126, heightOf: () => 19 };
    ring.choose(view, window, 40);
    expect(ring.count).toBeGreaterThan(20);
    const cells = [...Array(ring.count).keys()].map(i => [
      ring.cells[i * 2]!,
      ring.cells[i * 2 + 1]!,
    ]);
    expect(cells[0]).toEqual([125, -63]);
    expect(cells.every(([x]) => x !== 126)).toBe(true);
    expect(cells.every(([x]) => (x! + 0.5) * 8 > 990)).toBe(true);
    ring.choose(view, { ...window, heightOf: () => 90 }, 40);
    expect(ring.count).toBe(0);
  });
});

describe('window of the ground', () => {
  test('slots wrap round, also west and north of zero', () => {
    const blocks = WINDOW_M / BLOCK_M;
    expect(slotOf(-1, -1)).toBe(blocks * blocks - 1);
    expect(slotOf(5 + blocks, 3 - blocks)).toBe(slotOf(5, 3));
  });

  test('a block is copied out of the tile it lies in', () => {
    const data = new Uint32Array(SURVEY_CELLS ** 2);
    data[8 * SURVEY_CELLS + 17] = 7;
    const survey = { x0: -920, z0: 0, cellM: 1, data };
    const out = new Uint32Array(BLOCK_M * BLOCK_M);
    expect(copyBlock([survey], -920 + 16, 8, out)).toBe(true);
    expect(out[1]).toBe(7);
    expect(copyBlock([survey], 0, 8, out)).toBe(false);
    expect(out[1]).toBe(0);
  });
});

describe('bushes', () => {
  const planted = (cell: number): number => {
    const out = new Float32Array(4);
    let count = 0;
    for (let z = 0; z < 100; z++)
      for (let x = 0; x < 100; x++)
        if (planBush(x, z, () => cell, out, 0)) {
          count++;
          expect(out[1]).toBeCloseTo(20, 2);
          expect(Math.floor(out[0]! / BUSH_CELL_M)).toBe(x);
          expect(BUSHES[Math.floor(out[3]!)]).toBeDefined();
        }
    return count;
  };
  test('stand by walls, seldom in the open, never on paving or against a wall', () => {
    expect(planted(word(GROUND_KIND.lawn, 6))).toBeGreaterThan(
      5 * planted(word(GROUND_KIND.lawn, 15)),
    );
    expect(planted(word(GROUND_KIND.paving, 6))).toBe(0);
    expect(planted(word(GROUND_KIND.lawn, 1))).toBe(0);
    expect(planted(0)).toBe(0);
  });

  test('the far bush is the first part of the near one', () => {
    const { corners, indices } = bushMesh();
    expect(corners.length).toBe(BUSH_CARDS.near * 4 * BUSH_CORNER_BYTES);
    expect(Math.max(...indices.subarray(0, BUSH_CARDS.far * 6))).toBe(BUSH_CARDS.far * 4 - 1);
  });
});

test('a hedge stands on its line, closed, in squares that hold all its triangles', () => {
  const row: HedgeRow = {
    kind: 'clipped',
    height: 1.2,
    width: 0.8,
    points: [60, 5, 70, 5, 70, 20],
  };
  const { vertices, indices, squares } = hedgeMesh([row], pictures);
  const floats = new Float32Array(vertices);
  const stride = HEDGE_VERTEX_BYTES / 4;
  for (let i = 0; i < floats.length; i += stride) {
    expect(floats[i]!).toBeWithin(59, 71);
    expect(floats[i + 1]!).toBeWithin(4, 21);
    expect(floats[i + 2]!).toBeWithin(0, 1.9);
  }
  expect(squares.length).toBe(2);
  expect(squares.reduce((sum, square) => sum + square.indices, 0)).toBe(indices.length);
  expect(Math.max(...indices)).toBe(floats.length / stride - 1);
});

test('a car presses the grass under it along its way, across the seam of the picture too', () => {
  const texels = new Uint8Array(128 * 128);
  const at = (x: number, z: number): number =>
    texels[(Math.floor(z / 0.5) & 127) * 128 + (Math.floor(x / 0.5) & 127)]!;
  // yaw 90 degrees: the car looks along x.
  expect(pressBox(texels, 64, 10, Math.PI / 2, 0.9, 2.2)).toBe(true);
  expect(at(65.7, 10)).toBe(255);
  expect(at(62.3, 10)).toBe(255);
  expect(at(64, 12.3)).toBe(0);
  expect(pressBox(texels, 64, 10, Math.PI / 2, 0.9, 2.2)).toBe(false);
});

test('thin blades keep their share of the picture in small levels', () => {
  const side = 64;
  const picture = new Uint8Array(side * side * 4);
  // One blade of one pixel in every six.
  for (let i = 0; i < side * side; i++) picture[i * 4 + 3] = (i % side) % 6 === 0 ? 255 : 0;
  const whole = [0, 0, 1, 1] as const;
  const levels = coverageLevels(picture, side, [whole]);
  const seen = seenShare(levels[0]!, side, whole);
  for (const [level, data] of levels.slice(1, 4).entries())
    expect(seenShare(data, side >> (level + 1), whole)).toBeGreaterThan(seen * 0.6);
});
