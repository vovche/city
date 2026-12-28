import { expect, test } from 'bun:test';
import { buildWaterTile } from '../../src/drive/surface-arrays';
import type { SourcePart } from '../../src/render/city/page-source';
import { floaterModels, MODEL_FLOATS } from '../../src/render/city/water/floater-models';
import {
  FLOATER,
  FLOATER_FLOATS,
  nearBoat,
  planFloaters,
} from '../../src/render/city/water/floater-planner';
import { growLakes } from '../../src/render/city/water/lake-shores';
import {
  PATCH_M,
  PLANT_KIND,
  PLANT_WORDS,
  plantAt,
  planPlants,
} from '../../src/render/city/water/plant-planner';
import { createShoreField } from '../../src/render/city/water/shore-field';
import { drawTops, topsOfTreesFile } from '../../src/render/city/water/tree-tops';
import { kindOfWater, WATER_KIND, waterKinds } from '../../src/render/city/water/water-kinds';

const LEVEL = 5;
const rectangle = (x0: number, z0: number, x1: number, z1: number): SourcePart => ({
  node: 'okhtyrka',
  material: 'water',
  look: 0,
  positions: Float32Array.from([x0, LEVEL, z0, x0, LEVEL, z1, x1, LEVEL, z1, x1, LEVEL, z0]),
  normals: new Float32Array(12),
  uv: null,
  ambient: null,
  indices: Uint16Array.from([0, 1, 2, 0, 2, 3]),
});

/** A lake of 300 x 200 m whose banks rise around it. */
function lake() {
  const ground = (x: number, z: number): number =>
    LEVEL - 0.1 * Math.min(150 - Math.abs(x), 100 - Math.abs(z));
  const { positions: p, indices } = rectangle(-160, -110, 160, 110);
  const triangles = Float32Array.from(
    [...indices].flatMap(i => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!]),
  );
  const field = createShoreField({ x0: -256, z0: -256, size: 512, texelM: 1 }, ground);
  const rect = field.addTile('lake', buildWaterTile(triangles))!;
  return { field, rect, ground };
}

test('width and area tell rivers, lakes and ponds apart', () => {
  expect(kindOfWater(14 * 900, 2 * 914)).toBe(WATER_KIND.river);
  expect(kindOfWater(300 * 200, 1000)).toBe(WATER_KIND.lake);
  expect(kindOfWater(60 * 40, 200)).toBe(WATER_KIND.pond);
  expect([...waterKinds(rectangle(0, 0, 60, 40))]).toEqual(Array(4).fill(WATER_KIND.pond));
});

test('a lake grows until the ground hides its rim, a river does not', () => {
  const part = rectangle(0, 0, 100, 100);
  const kinds = waterKinds(part);
  const bank = (x: number, z: number): number =>
    LEVEL - 1 + 0.25 * Math.max(Math.abs(x - 50) - 50, Math.abs(z - 50) - 50);
  const grown = growLakes(part, kinds, bank);
  expect(Math.max(...grown!.positions.filter((_, i) => i % 3 === 0))).toBeGreaterThan(104);
  expect(growLakes(part, kinds.fill(WATER_KIND.river), bank)).toBeNull();
});

test('reeds stand at the edge, lilies out on the water, nothing on dry land', () => {
  const at = (inside: number) => {
    const kinds = new Set<number | null>();
    for (let i = 0; i < 4000; i++)
      kinds.add(
        plantAt(i * 1.7, i * 0.9, { inside, still: true, fromSquare: 3000 }, (i % 97) / 97),
      );
    return kinds;
  };
  expect(at(0.3).has(PLANT_KIND.reed)).toBe(true);
  expect(at(0.3).has(PLANT_KIND.lilies)).toBe(false);
  expect(at(6.5)).toEqual(new Set([null, PLANT_KIND.lilies]));
  expect(at(-3)).toEqual(new Set([null]));
});

test('plants of a lake stay at its shore, are the same every time and leave room for boats', () => {
  const { field, rect, ground } = lake();
  const patches = planPlants(field, rect, ground);
  const again = planPlants(field, rect, ground);
  let count = 0;
  patches.forEach(({ plants, floaters }, k) => {
    expect(new Uint8Array(again[k]!.plants)).toEqual(new Uint8Array(plants));
    const floats = new Float32Array(plants);
    for (let i = 0; i < floats.length; i += PLANT_WORDS) {
      const [x, y, z] = floats.subarray(i, i + 3) as unknown as [number, number, number];
      expect(Math.abs(field.insideAt(x, z))).toBeLessThan(8.5);
      expect(Math.abs(y - LEVEL)).toBeLessThan(0.7);
      expect(nearBoat(floaters, x, z)).toBe(false);
      count++;
    }
  });
  expect(count).toBeGreaterThan(300);
});

test('ducks have room to swim and boats lie at the shore', () => {
  const { field } = lake();
  let ducks = 0;
  for (let z = -256; z < 256; z += PATCH_M)
    for (let x = -256; x < 256; x += PATCH_M) {
      const floaters = planFloaters(field, x, z, PATCH_M);
      for (let i = 0; i < floaters.length; i += FLOATER_FLOATS) {
        const inside = field.insideAt(floaters[i]!, floaters[i + 2]!);
        expect(floaters[i + 1]).toBe(LEVEL);
        if (floaters[i + 3] === FLOATER.boat) expect(inside).toBeLessThan(2.7);
        else expect(inside).toBeGreaterThan(2.5);
        if (floaters[i + 3] !== FLOATER.boat) ducks++;
      }
    }
  expect(ducks).toBeGreaterThan(0);
});

test('every model is made of whole triangles with unit normals', () => {
  const { vertices, ranges } = floaterModels();
  expect(ranges.length).toBe(Object.keys(FLOATER).length);
  for (const { first, count } of ranges) {
    expect(count % 3).toBe(0);
    for (let v = first; v < first + count; v++) {
      const n = vertices.subarray(v * MODEL_FLOATS + 3, v * MODEL_FLOATS + 6);
      expect(Math.hypot(...n)).toBeCloseTo(1, 3);
    }
  }
});

test('the mirrored heights hold ground, houses and crowns', () => {
  const meta = {
    ...{ size: 16, x0: 0, z0: 0, width: 64, heightScale: 80 / 255, groundRange: 100 },
  } as unknown as Parameters<typeof drawTops>[0];
  const pixels = new Uint8Array(16 * 16 * 4);
  for (let i = 0; i < 256; i++) pixels[i * 4 + 1] = 51; // ground at 20 m
  pixels[5 * 4] = 32; // a house of 10 m
  const trees = topsOfTreesFile({ species: ['oak'], trees: [[34, 20, 34, 1, 0, 0]] });
  const tops = drawTops(meta, pixels, trees, 160);
  const metres = (i: number): number => (tops[i]! / 255) * 160;
  expect(metres(0)).toBeCloseTo(20, 0);
  expect(metres(5)).toBeCloseTo(30, 0);
  expect(metres(8 * 16 + 8)).toBeGreaterThan(29);
});

test('shore patches keep seeded species and sample ground only for rooted lake plants', () => {
  function sample(still: boolean, inside: number) {
    const field = createShoreField({ x0: 3712, z0: 128, size: 64, texelM: 1 }, () => NaN);
    let waterProbes = 0,
      groundProbes = 0;
    field.insideAt = () => inside;
    field.waterNear = () => {
      waterProbes++;
      return { level: LEVEL, still };
    };
    const [patch] = planPlants(field, { x: 0, z: 0, width: 63, height: 63 }, () => {
      groundProbes++;
      return LEVEL + 0.2;
    });
    const data = new Uint8Array(patch!.plants);
    const counts = [0, 0, 0, 0];
    for (let i = 12; i < data.length; i += PLANT_WORDS * 4) counts[data[i]!]!++;
    expect(groundProbes).toBe(still ? counts[0]! + counts[1]! + counts[2]! : 0);
    return { counts, waterProbes };
  }

  // This rural square has sedge among the reeds. The river grows a thinner belt.
  expect(sample(false, 0.3).counts).toEqual([3322, 440, 1955, 0]);
  expect(sample(true, 0.3).counts).toEqual([5785, 774, 1637, 0]);
  expect(sample(true, 3.8).counts).toEqual([4512, 708, 0, 3]);
  const deep = sample(true, 6.5);
  expect(deep.counts).toEqual([0, 0, 0, 276]);
  // One square has 9,216 candidate sites. Only possible lilies and floaters need the water level.
  expect(deep.waterProbes).toBeLessThan(400);
});
