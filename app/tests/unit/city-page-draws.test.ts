import { expect, test } from 'bun:test';
import { createPageDraws } from '../../src/render/city/page-draws';
import { BUCKET, GROUND_PASS } from '../../src/render/city/page-format';
import { packPage } from '../../src/render/city/page-pack';
import { boxAround, type StoredPage } from '../../src/render/city/page-store';
import { planThings } from '../../src/render/city/page-things';
import { BOUNDS, inventedTile } from './city-page-fixture';

const ground = 1 << BUCKET.ground;
const solid = 1 << BUCKET.solid;
const detail = 1 << BUCKET.detail;

function fixture() {
  const source = inventedTile();
  const packed = packPage(source, planThings(source.parts), {
    id: 'one',
    variant: 'near',
    bounds: BOUNDS,
  });
  const page = {
    ...packed,
    things: new Map(packed.things.map(thing => [thing.id, thing])),
    box: boxAround(packed.boxes),
    holes: new Uint32Array(0),
  } as unknown as StoredPage;
  const store = { revision: 1, shown: new Map([[page.id, page]]) };
  const view = {
    eye: Float64Array.of(0, 4, 0),
    planes: Float64Array.of(1, 0, 0, 5000),
    smallReach: Infinity,
    reachPerMetre: Infinity,
  };
  return { page, store, view, select: createPageDraws(store) };
}

test('reuses unchanged static draws separately for each pass and camera', () => {
  const { page, store, view, select } = fixture();
  const mirror = createPageDraws(store);
  let visits = 0;
  Object.defineProperty(page, 'box', {
    get() {
      visits++;
      return boxAround(page.boxes);
    },
  });
  const road = select(view, GROUND_PASS.sealed)[0]!;
  expect(road.runs.indices).toBe(6);
  expect(select(view, ground)[0]!.runs.indices).toBe(12);
  expect(mirror({ ...view, planes: Float64Array.of(1, 0, 0, -5000) }, ground, 120)).toBeEmpty();
  const checked = visits;
  expect(select({ ...view, planes: view.planes.slice() }, GROUND_PASS.sealed)[0]).toBe(road);
  expect(select(view, ground)[0]!.runs.indices).toBe(12);
  expect(visits).toBe(checked);
});

test('mutable camera, plane, reach and LOD changes take effect immediately', () => {
  const { view, select } = fixture();
  expect(select(view, detail)[0]!.runs.indices).toBe(60);
  view.smallReach = 200;
  expect(select(view, detail)).toBeEmpty();
  view.eye[0] = 300;
  view.eye[2] = -300;
  expect(select(view, detail)[0]!.runs.indices).toBe(30);
  view.eye[0] = 350;
  expect(select(view, detail)[0]!.runs.indices).toBe(30);
  view.reachPerMetre = 1;
  expect(select(view, detail)).toBeEmpty();
  view.reachPerMetre = Infinity;
  expect(select(view, detail)[0]!.runs.indices).toBe(30);
  expect(select(view, solid)[0]!.runs.indices).toBe(60);
  view.planes[3] = -5000;
  expect(select(view, solid)).toBeEmpty();
  view.planes = new Float64Array(0);
  expect(select(view, solid)[0]!.runs.indices).toBe(60);
  view.eye[0] = 600;
  expect(select(view, ground, 120)).toBeEmpty();
  expect(select(view, ground, 140)[0]!.runs.indices).toBe(12);
});

test('each store revision invalidates hidden runs, replacements and removals', () => {
  const { page, store, view, select } = fixture();
  expect(select(view, solid)[0]!.runs.indices).toBe(60);
  const first = page.things.values().next().value!.runs[0]![0];
  page.holes = Uint32Array.of(first, first + 3, first + 6, first + 9);
  store.revision++;
  const { runs } = select(view, solid)[0]!;
  expect(runs.indices).toBe(54);
  expect(runs.count.slice(0, runs.length).reduce((a, b) => a + b)).toBe(54);
  const replacement = { ...page, holes: new Uint32Array(0) };
  store.shown.set(page.id, replacement);
  store.revision++;
  expect(select(view, solid)[0]!.page).toBe(replacement);
  expect(select(view, solid)[0]!.runs.indices).toBe(60);
  store.shown.clear();
  store.revision++;
  expect(select(view, solid)).toBeEmpty();
});

test('orders pages by distance and preserves insertion order for ties', () => {
  const { page, store, view, select } = fixture();
  store.shown.set('two', { ...page, id: 'two', bounds: [500, -460, 1420, 460] });
  store.shown.set('three', { ...page, id: 'three' });
  const ids = () => select(view, ground).map(draw => draw.page.id);
  expect(ids()).toEqual(['one', 'three', 'two']);
  view.eye[0] = 600;
  expect(ids()).toEqual(['two', 'one', 'three']);
});

test('distant runs remain valid across camera moves only while the whole page is visible', () => {
  const { page, store, view, select } = fixture();
  view.eye[0] = 5000;
  view.smallReach = 100;
  view.reachPerMetre = 100;
  const boxes = page.boxes;
  let visits = 0;
  Object.defineProperty(page, 'boxes', {
    get() {
      visits++;
      return boxes;
    },
  });
  expect(select(view, solid)[0]!.runs.indices).toBe(60);
  const prepared = visits;
  expect(prepared).toBeGreaterThan(0);
  view.eye[0] = 6000;
  expect(select(view, solid)[0]!.runs.indices).toBe(60);
  expect(visits).toBe(prepared);
  // Only the rail remains in front of this plane. The page itself still intersects it.
  view.planes[3] = -10;
  expect(select(view, solid)).toBeEmpty();
  view.planes[0] = -1;
  view.planes[3] = -100;
  expect(select(view, solid)[0]!.runs.indices).toBeLessThan(60);
  view.planes[3] = 5000;
  expect(select(view, solid)[0]!.runs.indices).toBe(60);
  const first = page.things.values().next().value!.runs[0]![0];
  page.holes = Uint32Array.of(first, first + 3);
  store.revision++;
  expect(select(view, solid)[0]!.runs.indices).toBe(57);
});

test('an overhanging rail comes back as soon as its geometry is in reach', () => {
  const { view, select } = fixture();
  view.smallReach = 100;
  view.reachPerMetre = 100;
  view.eye[0] = 5000;
  expect(select(view, detail)).toBeEmpty();
  view.eye[0] = 3000;
  expect(select(view, detail)[0]!.runs.indices).toBe(30);
  view.eye[0] = 5000;
  expect(select(view, detail)).toBeEmpty();
  view.smallReach = Infinity;
  view.reachPerMetre = Infinity;
  expect(select(view, detail)[0]!.runs.indices).toBe(60);
});
