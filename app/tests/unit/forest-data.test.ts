import { describe, expect, test } from 'bun:test';
import { crownRadius, drawCrownMap, shadePlants } from '../../src/render/forest/crown-map';
import { createFarChoice } from '../../src/render/forest/far-choice';
import { BLOCK_WORDS, packFar, RECORD_WORDS } from '../../src/render/forest/far-records';
import { groundOn } from '../../src/render/forest/old-map';
import { plantsOfOldPackage } from '../../src/render/forest/old-package';
import { forRunsInBox, rowsInBox, sortPlants, type PlantRow } from '../../src/render/forest/plants';
import { SPECIES_NUMBER } from '../../src/render/forest/species';
import { readVegetation } from '../../src/render/forest/vegetation-file';

const plant = (x: number, z: number, more: Partial<PlantRow> = {}): PlantRow => ({
  x,
  z,
  y: 0,
  height: 10,
  species: SPECIES_NUMBER.linden,
  look: 1,
  ...more,
});

/** A file of vegetation.bin with 2 x 2 cells of 64 m from (-64, -64). */
function vegetationFile(plants: readonly number[][], cells: readonly number[]): ArrayBuffer {
  const file = new ArrayBuffer(20 + 8 + plants.length * 4);
  const view = new DataView(file);
  view.setUint32(0, 0x31474556, true);
  view.setUint16(4, 64, true);
  view.setUint16(6, 2, true);
  view.setInt32(8, -64, true);
  view.setInt32(12, -64, true);
  view.setUint32(16, plants.length, true);
  cells.forEach((n, c) => view.setUint16(20 + c * 2, n, true));
  plants.forEach((row, i) =>
    row.forEach((v, plane) => view.setUint8(28 + plane * plants.length + i, v)),
  );
  return file;
}

describe('vegetation.bin', () => {
  test('reads places, heights and kinds cell by cell', () => {
    const file = vegetationFile(
      [
        [0, 0, 50, 5],
        [128, 64, 25, 9 | (2 << 5) | 128],
      ],
      [1, 0, 0, 1],
    );
    const [first, second] = readVegetation(file, (x, z) => x + z);
    expect(first).toMatchObject({ species: 5, height: 10, look: 0 });
    expect(first!.x).toBeCloseTo(-63.875);
    expect(second!.x).toBeCloseTo(32.125);
    expect(second!.z).toBeCloseTo(16.125);
    expect(second!.y).toBeCloseTo(48.25);
    expect(second).toMatchObject({ species: 9, look: 2 | 4 });
  });

  test('refuses a broken file', () => {
    expect(() => readVegetation(new ArrayBuffer(40), () => 0)).toThrow('not a file');
    expect(() => readVegetation(vegetationFile([[0, 0, 5, 1]], [2, 0, 0, 0]), () => 0)).toThrow();
    const cut = vegetationFile([[0, 0, 5, 1]], [1, 0, 0, 0]).slice(0, 30);
    expect(() => readVegetation(cut, () => 0)).toThrow('cut off');
  });
});

describe('plants in cells', () => {
  const rows = Array.from({ length: 400 }, (_, i) =>
    plant(((i * 37) % 611) - 300, ((i * 91) % 577) - 280),
  );
  const plants = sortPlants(rows);

  test('a box finds exactly its trees', () => {
    const found = rowsInBox(plants, -50, -40, 120, 90);
    const wanted = rows.filter(({ x, z }) => x >= -50 && x <= 120 && z >= -40 && z <= 90);
    expect(found.length).toBe(wanted.length);
    let near = 0;
    forRunsInBox(plants, -50, -40, 120, 90, (from, to) => (near += to - from));
    expect(near).toBeGreaterThanOrEqual(found.length);
  });

  test('rows keep the shape of trees.json: scale by the old height, old species', () => {
    const [row] = rowsInBox(sortPlants([plant(5, 6, { y: 3, height: 11 })]), 0, 0, 10, 10);
    expect(row!.slice(0, 5)).toEqual([5, 3, 6, 1, 4]);
  });

  test('far records hold every plant once, in blocks that contain them', () => {
    const far = packFar(plants);
    expect(new Set(far.slotOf).size).toBe(plants.count);
    let sum = 0;
    for (let b = 0; b < far.blocks.length; b += BLOCK_WORDS) sum += far.blocks[b + 7]!;
    expect(sum).toBe(plants.count);
    const word = far.words[far.slotOf[7]! * RECORD_WORDS]!;
    expect(Math.abs((word & 0x1ffff) * 0.25 + far.x0 - plants.x[7]!)).toBeLessThanOrEqual(0.13);
  });

  test('far away a block draws only the front of its run', () => {
    const choose = createFarChoice(packFar(plants));
    const view = {
      eye: Float64Array.of(0, 10, 0),
      planes: new Float64Array(16),
      smallReach: 0,
      reachPerMetre: 0,
    };
    expect(choose(view, { thin: 5000, end: 9000 }).trees).toBe(plants.count);
    view.eye[0] = 3000;
    const thin = choose(view, { thin: 600, end: 9000 }).trees;
    expect(thin).toBeLessThan(plants.count * 0.45);
    expect(thin).toBeGreaterThan(plants.count * 0.2);
    expect(choose(view, { thin: 600, end: 1000 }).trees).toBe(0);
  });
});

describe('shade of the crowns', () => {
  const frame = { x0: -4600, z0: -4600, width: 9200 };

  test('a tree behind a taller one lies in its shade, the one in front does not', () => {
    const plants = sortPlants([
      plant(0, 0, { height: 20, species: SPECIES_NUMBER.oak }),
      plant(14, 0, { height: 8 }),
      plant(-14, 0, { height: 8 }),
    ]);
    // The sun stands in the west, 45 degrees high.
    shadePlants(plants, drawCrownMap(plants, frame), frame, [-0.707, 0.707, 0]);
    const at = (x: number): number => plants.x.indexOf(x);
    expect(plants.shade[at(14)]!).toBeGreaterThan(4);
    expect(plants.shade[at(-14)]!).toBe(0);
    expect(plants.open[at(0)]!).toBeGreaterThan(plants.open[at(14)]!);
    expect(crownRadius(plants, at(0))).toBeCloseTo(8);
  });
});

describe('the package before vegetation.bin', () => {
  const source = {
    yards: [[50, 0, 50, 1, 1, 0]],
    groundAt: () => 7,
    onRoad: () => false,
    atBlock: () => false,
  };

  test('nothing but the six old kinds in towns, fruit trees in yards', () => {
    const [spruce, yard] = plantsOfOldPackage({
      ...source,
      world: 'another',
      trees: [[0, 1, 0, 0.8, 0, 0]],
    });
    expect([0, 12, 13]).toContain(spruce!.species);
    expect(spruce!.y).toBe(7);
    expect(yard!.height).toBeLessThan(12.1);
  });

  test('spruces of the far river are no spruces, and the woods get young trees', () => {
    const trees = Array.from({ length: 90000 }, (_, i) => [i % 1000, 0, -1000, 1, 0, 0]);
    const plants = plantsOfOldPackage({ ...source, world: 'osm-okhtyrka-19bde3d952', trees });
    const wood = 75752 - 15223;
    const edge = 15223 - 7060;
    expect(plants.length).toBe(90000 + 1 + wood + edge);
    const river = plants.slice(-1 - (90000 - 88721), -1);
    expect(river.every(({ species }) => [5, 10, 4, 17].includes(species))).toBe(true);
  });

  test('a map that tells its own sites needs no ledger', () => {
    const nothing = [0, 0] as const;
    const sites = {
      edge: nothing,
      wood: nothing,
      belt: nothing,
      river: [2, 5],
      region: 9,
    } as const;
    const trees = Array.from({ length: 6 }, (_, i) => [i * 40, 0, 0, 1, 0, 0]);
    const plants = plantsOfOldPackage({ ...source, yards: [], world: 'another', trees, sites });
    const leafy = plants.map(({ species }) => [5, 10, 4, 17].includes(species));
    expect(leafy).toEqual([false, false, true, true, true, false]);
  });
});

test('ground follows the triangles of the terrain', () => {
  const grid = {
    x0: 0,
    z0: 0,
    cell: 10,
    n: 1,
    heights: [
      [0, 10],
      [0, 0],
    ],
  };
  expect(groundOn(grid, 5, 0)).toBe(5);
  expect(groundOn(grid, 5, 5)).toBe(0);
  expect(groundOn(grid, 9, 1)).toBe(8);
});
