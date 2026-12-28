import { expect, test } from 'bun:test';
import {
  createDrawRuns,
  pageRanges,
  selectRuns,
  type CullView,
} from '../../src/render/city/page-cull';
import { BUCKET, BUCKETS, GROUND_PASS, type CityPage } from '../../src/render/city/page-format';
import { packPage } from '../../src/render/city/page-pack';
import { boxAround, mergeRuns, type StoredPage } from '../../src/render/city/page-store';
import { planThings } from '../../src/render/city/page-things';
import { BOUNDS, inventedTile, readIndices, readVertex } from './city-page-fixture';

const source = inventedTile();
const page: CityPage = packPage(source, planThings(source.parts), {
  id: 'test',
  variant: 'near',
  bounds: BOUNDS,
});
const stored = (holes: Uint32Array = new Uint32Array(0)): StoredPage =>
  ({ ...page, box: boxAround(page.boxes), holes }) as unknown as StoredPage;
const EVERYTHING: number = (1 << BUCKETS) - 1;

const view = (over: Partial<CullView> = {}): CullView => ({
  eye: Float64Array.of(0, 4, 0),
  planes: new Float64Array(0),
  smallReach: Infinity,
  reachPerMetre: Infinity,
  ...over,
});

/** Triangles per material that would be drawn. */
function drawn(over: Partial<CullView> = {}, holes?: Uint32Array, buckets = EVERYTHING) {
  const runs = createDrawRuns();
  const target = stored(holes);
  selectRuns(target, pageRanges(target, buckets), view(over), runs);
  const out: Record<string, number> = {};
  let total = 0;
  for (let r = 0; r < runs.length; r++)
    for (let i = 0; i < runs.count[r]!; i += 3) {
      const { material } = readVertex(
        page,
        readIndices(page)[runs.first[r]! / page.indexBytes + i]!,
      );
      out[material] = (out[material] ?? 0) + 1;
      total += 3;
    }
  expect(total).toBe(runs.indices);
  return out;
}

const ALL = { green_grass: 2, road_major: 2, brick_red: 20, pole_wood: 10, rail_steel: 10 };

test('an open view draws the whole page', () => {
  expect(drawn()).toEqual(ALL);
});

test('only the wanted draw classes', () => {
  expect(drawn({}, undefined, 1 << BUCKET.ground)).toEqual({ green_grass: 2, road_major: 2 });
});

test('ground programs skip ranges that only the other program can draw', () => {
  expect(drawn({}, undefined, GROUND_PASS.sealed)).toEqual({ road_major: 2 });
  expect(drawn({}, undefined, GROUND_PASS.soil)).toEqual({ green_grass: 2 });
});

test('same-level mixed ranges still reach both programs without changing their bounds', () => {
  const tile = inventedTile();
  const surface = tile.parts[1]!;
  surface.material = 'yard_asphalt';
  // As with raised crossings, the shader uses the look, not the geometry's material name.
  tile.looks[surface.look]!.name = 'road_marking_raised';
  tile.parts.push({ ...surface, look: 0 });
  const mixed = packPage(tile, planThings(tile.parts), {
    id: 'yard',
    variant: 'near',
    bounds: BOUNDS,
  });
  const target = {
    ...mixed,
    box: boxAround(mixed.boxes),
    holes: new Uint32Array(),
  } as unknown as StoredPage;
  const runs = createDrawRuns();
  selectRuns(target, pageRanges(target, GROUND_PASS.sealed), view(), runs);
  expect(runs.indices).toBe(12);
  selectRuns(target, pageRanges(target, GROUND_PASS.soil), view(), runs);
  expect(runs.indices).toBe(18);
  selectRuns(target, pageRanges(target, 1 << BUCKET.ground), view(), runs);
  expect(runs.indices).toBe(18);
});

test('what lies behind a plane of the view is left out', () => {
  // Everything with x < 50 is behind this one.
  expect(drawn({ planes: Float64Array.of(1, 0, 0, -50) })).toEqual({
    green_grass: 2,
    road_major: 2,
    pole_wood: 10,
    rail_steel: 10,
  });
});

test('small things end at their reach, everything ends when it is too small to see', () => {
  const { pole_wood: _pole, rail_steel: _rail, ...big } = ALL;
  expect(drawn({ smallReach: 200 })).toEqual(big);
  // A quarter of a metre is gone after 100 m, a wall of three metres after 1200 m.
  expect(drawn({ reachPerMetre: 400 })).toEqual(big);
  expect(drawn({ reachPerMetre: 400, eye: Float64Array.of(300, 4, -300) })).toEqual({
    ...big,
    pole_wood: 10,
  });
});

test('hidden things leave holes, their neighbours stay', () => {
  const [church] = page.things;
  const holes = mergeRuns([...church!.runs]);
  expect(drawn({}, holes)).toEqual({ ...ALL, brick_red: 10 });
});

test('holes are sorted and joined', () => {
  expect([...mergeRuns([])]).toEqual([]);
  expect([
    ...mergeRuns([
      [30, 6],
      [0, 12],
      [12, 3],
      [33, 9],
    ]),
  ]).toEqual([0, 15, 30, 42]);
});
