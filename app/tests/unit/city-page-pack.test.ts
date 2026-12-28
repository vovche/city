import { beforeAll, expect, test } from 'bun:test';
import {
  BUCKET,
  FLAG_DEPTH_MASK,
  PIECE_CLASSES,
  type CityPage,
} from '../../src/render/city/page-format';
import { packPage } from '../../src/render/city/page-pack';
import { planThings } from '../../src/render/city/page-things';
import {
  BOUNDS,
  GROUND_Y,
  inventedTile,
  readIndices,
  readRanges,
  readVertex,
  triangleKey,
} from './city-page-fixture';

let page: CityPage;
const pack = (source = inventedTile()): CityPage =>
  packPage(source, planThings(source.parts), { id: 'test', variant: 'near', bounds: BOUNDS });
const cornersAt = (index: number) =>
  [0, 1, 2].map(k => readVertex(page, readIndices(page)[index + k]!));

beforeAll(() => {
  page = pack();
});

test('every triangle of the tile is in the page once, exactly where it was', () => {
  const wanted = inventedTile().parts.flatMap(({ positions: p, indices }) =>
    Array.from({ length: indices.length / 3 }, (_, t) =>
      triangleKey(
        [0, 1, 2].map(k => {
          const v = indices[t * 3 + k]! * 3;
          return { x: p[v]!, y: p[v + 1]!, z: p[v + 2]! };
        }),
      ),
    ),
  );
  const found: string[] = [];
  for (let i = 0; i < readIndices(page).length; i += 3) found.push(triangleKey(cornersAt(i)));
  expect(found.sort()).toEqual(wanted.sort());
});

test('ranges follow each other, and their boxes hold what is in them', () => {
  let next = 0;
  for (const { first, ends, box } of readRanges(page)) {
    expect(first).toBe(next);
    expect([...ends].sort((a, b) => a - b)).toEqual(ends);
    next = first + ends[PIECE_CLASSES - 1]!;
    for (let i = first; i < next; i++) {
      const { x, y, z } = readVertex(page, readIndices(page)[i]!);
      [x, y, z].forEach((value, k) => {
        expect(value).toBeGreaterThanOrEqual(box[k]!);
        expect(value).toBeLessThanOrEqual(box[k + 3]!);
      });
    }
  }
  expect(next).toBe(readIndices(page).length);
});

test('what covers is drawn before what it covers, and the shader is told', () => {
  const ground = readRanges(page).filter(({ draws }) => draws & (1 << BUCKET.ground));
  const tops = ground.map(({ first }) => readVertex(page, readIndices(page)[first]!));
  expect(tops.map(({ material }) => material)).toEqual(['road_major', 'green_grass']);
  const [street, lawn] = tops.map(({ flags }) => flags & FLAG_DEPTH_MASK);
  expect(street!).toBeLessThan(lawn!);
});

test('small pieces come last in their range: a far range is a prefix', () => {
  const classOf = (material: string): number => {
    for (const { first, ends } of readRanges(page))
      for (let k = 0, from = 0; k < PIECE_CLASSES; from = ends[k++]!)
        if (
          ends[k]! > from &&
          readVertex(page, readIndices(page)[first + from]!).material === material
        )
          return k;
    return -1;
  };
  expect(classOf('brick_red')).toBe(0);
  expect(classOf('road_major')).toBe(0);
  expect(classOf('pole_wood')).toBe(4);
  expect(classOf('rail_steel')).toBe(4);
});

test('a thing that can be hidden owns its triangles and no others', () => {
  expect(page.things.map(({ kind, id }) => [kind, id])).toEqual([['hero', 'hero_lod_church']]);
  const [church] = page.things;
  expect(church!.box).toEqual([-6, GROUND_Y, -10, 6, GROUND_Y + 16, 10]);
  const owned = new Set<number>();
  for (const [first, count] of church!.runs)
    for (let i = first; i < first + count; i += 3) owned.add(i);
  for (let i = 0; i < readIndices(page).length; i += 3) {
    const [corner] = cornersAt(i);
    const inside = corner!.material === 'brick_red' && Math.abs(corner!.x) <= 6;
    expect(owned.has(i)).toBe(inside);
  }
});

test('normals, height above the foot and the number of the building arrive', () => {
  const seeds = new Map<string, Set<number>>();
  for (let v = 0; v < page.vertexCount; v++) {
    const { x, y, normal, foot, seed, material } = readVertex(page, v);
    if (material !== 'brick_red') continue;
    expect(foot).toBeCloseTo(y - GROUND_Y, 1);
    expect(Math.max(...normal.map(Math.abs))).toBeGreaterThan(0.999);
    const building = x < -100 ? 'house' : 'church';
    seeds.set(building, (seeds.get(building) ?? new Set()).add(seed));
  }
  expect([...seeds.values()].map(set => set.size)).toEqual([1, 1]);
  expect([...seeds.get('house')!]).not.toEqual([...seeds.get('church')!]);
});

test('ground that lies upside down in the file faces the sky', () => {
  const source = inventedTile();
  for (const { normals } of source.parts)
    for (let i = 1; i < normals.length; i += 3) normals[i]! *= -1;
  const turned = pack(source);
  for (let v = 0; v < turned.vertexCount; v++) {
    const { material, normal } = readVertex(turned, v);
    if (/^(green|road)_/.test(material)) expect(normal[1]).toBe(1);
  }
});

test('the same file gives the same page', () => {
  const again = pack();
  expect(new Uint8Array(again.vertices)).toEqual(new Uint8Array(page.vertices));
  expect(new Uint8Array(again.indices)).toEqual(new Uint8Array(page.indices));
});
