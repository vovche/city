import { afterEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { BakeOutlines } from '../../src/build/bake-outlines';
import { EMPTY_SESSION, type EditSession } from '../../src/build/session';
import { SessionStore } from '../../src/build/session-store';

const SHA = 'a'.repeat(64);
const footprint = (x: number) => [x, 20, x + 8, 20, x + 8, 24, x, 24];
const row = (id: string, x: number) => [id, ...footprint(x)];
const doc = (...buildings: unknown[]) => ({
  format: 'bell-okhtyrka.contours',
  version: 1,
  editsSha256: SHA,
  buildings,
});
const placed = (id: string, x: number) => ({
  id,
  x: x + 4,
  z: 22,
  length: 8,
  width: 4,
  yaw: 0,
  levels: 1,
  roof: 'roof_red',
  wall: 'house_brick_red',
});

let engine: NullEngine | undefined;
afterEach(() => engine?.dispose());

function fixture(applied: EditSession = EMPTY_SESSION) {
  engine = new NullEngine();
  const scene = new Scene(engine);
  const store = new SessionStore({
    drive: {
      spawn: { x: 0, z: 0, yaw: 0 },
      terrain: {
        x0: 0,
        z0: 0,
        cell: 250,
        n: 2,
        heights: [
          [0, 0],
          [0, 0],
        ],
      },
      buildings: [10, 50, 90, 130, 170].map(x => [...footprint(x), 0, 4]),
    },
    ids: ['osm/1', 'infill/1', 'osm/2', 'edit/1', null],
    world: {},
    worldHash: null,
    applied,
  });
  const outlines = new BakeOutlines(scene, store);
  const mesh = () => scene.getMeshByName('edit/bake-outlines');
  const xs = () =>
    mesh()
      ?.getVerticesData('position')
      ?.filter((_, i) => i % 3 === 0) ?? [];
  return { scene, store, outlines, mesh, xs };
}

test('compares every named row against baked geometry regardless of corner order', () => {
  const applied = {
    ...EMPTY_SESSION,
    buildings: [{ id: 'osm/1', dx: 2 }],
    added: [placed('edit/1', 120)],
  };
  const { outlines, mesh, xs, scene } = fixture(applied);
  const same = ['osm/1', 18, 24, 18, 20, 10, 20, 10, 24];
  expect(
    outlines.draw(doc(same, row('infill/1', 50), row('osm/2', 90), row('edit/1', 130)), SHA),
  ).toEqual({ added: 0, changed: 0, removed: 0 });
  expect(mesh()).toBeNull();

  const altered = doc(same, row('infill/1', 60), row('infill/new', 210), row('edit/1', 140));
  expect(outlines.draw(altered, SHA)).toEqual({ added: 1, changed: 2, removed: 1 });
  expect(scene.meshes).toHaveLength(1);
  expect(mesh()?.isPickable).toBe(false);
  expect(Math.min(...xs())).toBeGreaterThan(40);
  expect(Math.max(...xs())).toBeGreaterThan(210);
  expect(xs().some(x => x >= 90 && x <= 98)).toBe(true);
  expect(xs().some(x => x >= 130 && x <= 138)).toBe(true);
  expect(xs().some(x => x >= 170 && x <= 178)).toBe(false);
});

test('keeps real diff counts while suppressing matching explicit building drawings', () => {
  const { outlines, store, mesh, xs } = fixture();
  store.session.replace({
    ...EMPTY_SESSION,
    buildings: [
      { id: 'osm/1', dx: 2 },
      { id: 'osm/2', remove: true },
    ],
    added: [placed('edit/2', 199.997)],
  });
  const rows = [row('osm/1', 12), row('infill/1', 50), row('edit/1', 130)];
  expect(outlines.draw(doc(...rows, row('edit/2', 200)), SHA)).toEqual({
    added: 1,
    changed: 1,
    removed: 1,
  });
  expect(mesh()).toBeNull();

  expect(outlines.draw(doc(...rows, row('edit/2', 205)), SHA)).toEqual({
    added: 1,
    changed: 1,
    removed: 1,
  });
  expect(Math.min(...xs())).toBeGreaterThan(204);
});

test('an applied edit/n that disappears is marked at its real baked location', () => {
  const { outlines, store, xs } = fixture({
    ...EMPTY_SESSION,
    added: [placed('edit/1', 120)],
  });
  store.session.replace(EMPTY_SESSION);
  expect(outlines.draw(doc(row('osm/1', 10), row('infill/1', 50), row('osm/2', 90)), SHA)).toEqual({
    added: 0,
    changed: 0,
    removed: 1,
  });
  expect(Math.min(...xs())).toBeGreaterThan(129);
  expect(Math.max(...xs())).toBeLessThan(139);
});

test('invalid documents preserve the last geometry and visibility', () => {
  const { outlines, mesh, xs } = fixture();
  const valid = doc(row('osm/1', 10), row('infill/1', 61));
  outlines.draw(valid, SHA);
  const batch = mesh()!;
  const positions = Array.from(xs());
  outlines.show(false);

  for (const invalid of [
    null,
    { ...valid, format: 'other' },
    { ...valid, version: '1' },
    { ...valid, buildings: {} },
    { ...valid, editsSha256: 'b'.repeat(64) },
    doc(...valid.buildings, row('osm/1', 10)),
    doc(...valid.buildings, [null, ...footprint(70)]),
    doc(...valid.buildings, row('', 70)),
    doc(...valid.buildings, ['osm/3', 0]),
    doc(...valid.buildings, row('osm/3', Infinity)),
    doc(...valid.buildings, ['osm/3', '1', ...footprint(70).slice(1)]),
  ]) {
    expect(() => outlines.draw(invalid, SHA)).toThrow();
    expect(mesh()).toBe(batch);
    expect(Array.from(xs())).toEqual(positions);
    expect(batch.isEnabled()).toBe(false);
  }
  expect(() => outlines.draw({ ...valid, editsSha256: 'bogus' }, 'bogus')).toThrow();

  outlines.draw(doc(row('osm/1', 10), row('infill/1', 65)), SHA);
  expect(batch.isEnabled()).toBe(false);
  outlines.show(true);
  expect(batch.isEnabled()).toBe(true);

  outlines.draw(
    doc(row('osm/1', 10), row('infill/1', 50), row('osm/2', 90), row('edit/1', 130)),
    SHA,
  );
  outlines.show(true);
  expect(batch.isEnabled()).toBe(false);
  outlines.dispose();
  expect(mesh()).toBeNull();
});
