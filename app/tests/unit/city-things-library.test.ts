// The library of things as it lies in public/: every model packs into the buffers of the layer.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readTile } from '../../src/render/city/page-source';
import { packLibrary } from '../../src/render/city/things/library-pack';
import {
  PAINTED_BIT,
  PLACE_STEPS,
  VERTEX_BYTES,
  type LibraryJson,
} from '../../src/render/city/things/library-types';
import { kindOf } from '../../src/render/city/things/thing-town';

const ROOT = join(import.meta.dir, '../../public/assets/things');
const json = JSON.parse(readFileSync(join(ROOT, 'things.json'), 'utf8')) as LibraryJson;
const file = readFileSync(join(ROOT, 'things.glb'));
const library = packLibrary(
  readTile(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer),
  json,
);
const { models, indices, looks } = library;
const view = new DataView(library.vertices);

test('the file stays within its budget', () => {
  expect(file.byteLength).toBeLessThan(1.5e6);
  for (const [name, { triangles }] of Object.entries(json.things)) {
    expect(triangles[0], name).toBeLessThanOrEqual(950);
    expect(triangles[1], name).toBeLessThanOrEqual(200);
    expect(triangles[1], name).toBeLessThan(triangles[0]!);
  }
});

test('every model has both levels with the triangles its list promises', () => {
  expect(models.map(({ name }) => name)).toEqual(Object.keys(json.things));
  for (const { name, count } of models)
    expect(count.map(n => n / 3)).toEqual(json.things[name]!.triangles);
  const last = models.at(-1)!;
  expect(last.first[1]! + last.count[1]!).toBe(indices.length);
});

test('corners lie in the box of their model and name a look that exists', () => {
  for (const { name, box, first, count } of models)
    for (let i = first[0]!; i < first[0]! + count[0]!; i++) {
      const o = indices[i]! * VERTEX_BYTES;
      for (let k = 0; k < 3; k++) {
        const at = view.getInt16(o + k * 2, true) / PLACE_STEPS;
        if (at < box[k]! - 0.02 || at > box[k + 3]! + 0.02) throw new Error(`${name}: ${at}`);
      }
      const look = view.getInt16(o + 6, true) & (PAINTED_BIT - 1);
      if (look >= looks.length) throw new Error(`${name}: look ${look}`);
    }
});

test('other paints are looks of the same surface', () => {
  const bench = models.find(({ name }) => name === 'bench_a')!;
  expect(bench.paints.length).toBe(4);
  for (const row of bench.paints) expect(looks[row]!.name).toMatch(/^wood_planks__[0-9a-f]{6}$/);
  const painted = Array.from(indices.subarray(bench.first[1], bench.first[1]! + bench.count[1]!));
  expect(
    painted.some(v => view.getInt16(v * VERTEX_BYTES + 6, true) & PAINTED_BIT),
    'the far model takes the paint too',
  ).toBe(true);
});

test('a thing either stops a car, falls over or is soft', () => {
  for (const model of models) {
    expect(model.solid !== null, model.name).toBe(model.feel === 'solid');
    if (model.feel === 'firm' || model.feel === 'light')
      expect(kindOf(model), model.name).not.toBeNull();
  }
});
