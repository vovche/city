// Where things stand, which of them a view shows, and how they go when a car hits them.
import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DebrisBody } from '../../src/destruction/prop-stage';
import { breakUp } from '../../src/destruction/prop-bodies';
import { GROUND_KIND, type GroundKind } from '../../src/render/city/ground-kinds';
import type { Plot } from '../../src/render/city/ground-map/plan-types';
import type { CullView } from '../../src/render/city/page-cull';
import type { LibraryJson, ThingModel } from '../../src/render/city/things/library-types';
import { sendList } from '../../src/render/city/things/thing-buffers';
import {
  createThingPlaces,
  meet,
  footprintOf,
  wallOf,
} from '../../src/render/city/things/thing-places';
import { createThingRuns, createThingSelector } from '../../src/render/city/things/thing-select';
import { CELL_M, createThingStore, paintOf } from '../../src/render/city/things/thing-store';
import { createThingTown, quaternionOf } from '../../src/render/city/things/thing-town';
import { wishesOfPlot, wishOfSpot } from '../../src/render/city/things/yard-things';

const model = (name: string, half: number, extra: Partial<ThingModel> = {}): ThingModel => ({
  name,
  feel: 'light',
  box: [-half, -0.25, -half / 2, half, 1, half / 2],
  solid: null,
  first: [0, 300],
  count: [300, 30],
  paints: [],
  ...extra,
});
const MODELS = [model('bench_a', 1, { paints: [7, 8] }), model('shed_a', 2)];
const EVERYTHING: CullView = {
  eye: new Float64Array([0, 2, 0]),
  planes: new Float64Array(16),
  smallReach: 100,
  reachPerMetre: 100,
};
const at = (x: number, z: number, which = 0) => ({ model: which, x, y: 0, z, yaw: 0, seed: 0.4 });

test('near things get the close model, far ones the light one, tiny ones none', () => {
  const store = createThingStore(MODELS, 16);
  const select = createThingSelector(MODELS, store, 16);
  const runs = createThingRuns(MODELS, 16);
  const near = store.add(at(5, 5));
  store.add(at(-60, 0));
  const second = store.add(at(6, -5));
  store.add(at(300, 0));
  select(EVERYTHING, { near: 10, reach: 50, farthest: 1000 }, runs);
  expect(runs.runs).toBe(2);
  expect(Array.from(runs.counts.subarray(0, 2))).toEqual([300, 30]);
  expect(Array.from(runs.instances.subarray(0, 2))).toEqual([2, 1]);
  expect(new Set(runs.list.subarray(0, 2))).toEqual(new Set([near, second]));
  expect(runs.triangles).toBe(210);
});

test('what is behind the camera is not drawn', () => {
  const store = createThingStore(MODELS, 16);
  const runs = createThingRuns(MODELS, 16);
  store.add(at(20, 0));
  store.add(at(-20, 0));
  const planes = new Float64Array(16);
  planes[0] = 1;
  createThingSelector(MODELS, store, 16)(
    { ...EVERYTHING, planes },
    { near: 10, reach: 50, farthest: 1000 },
    runs,
  );
  expect(runs.things).toBe(1);
  expect(store.place[runs.list[0]! * 3]).toBe(20);
});

test('street and shadow lists survive repeated views and track moving, hidden and reused slots', () => {
  const store = createThingStore(MODELS, 8);
  const select = createThingSelector(MODELS, store, 8);
  const seen = createThingRuns(MODELS, 8);
  const sun = createThingRuns(MODELS, 8);
  const view = { ...EVERYTHING, eye: EVERYTHING.eye.slice(), planes: EVERYTHING.planes.slice() };
  const limits = { near: 10, reach: 30, farthest: 80 };
  const first = store.add(at(5, 0));
  const second = store.add(at(10, 0));
  expect(select(view, limits, seen)).toBe(true);
  expect(select(view, limits, sun)).toBe(true);
  expect(select(view, limits, seen)).toBe(false);
  const list = () => [...seen.list.subarray(0, seen.things)];
  expect(list()).toEqual([first, second]);
  // A small change of camera need not change either texture.
  view.eye[0] = 0.1;
  expect(select(view, limits, seen)).toBe(false);
  view.planes[0] = 2;
  view.planes[3] = -16;
  expect(select(view, limits, seen)).toBe(true);
  expect(list()).toEqual([second]);
  store.setHidden(second, true);
  select(view, limits, seen);
  expect(list()).toEqual([]);
  store.resetPose(second);
  expect(select(view, limits, seen)).toBe(true);
  store.setPose(first, 9, 0, 0, [0, 0, 0, 1]);
  expect(select(view, limits, seen)).toBe(true);
  expect(list()).toEqual([first, second]);
  store.remove(first);
  expect(select(view, limits, seen)).toBe(true);
  expect(store.add(at(50, 0))).toBe(first);
  expect(select(view, limits, seen)).toBe(true);
  expect(list()).toEqual([second, first]);
  limits.near = 50;
  expect(select(view, limits, seen)).toBe(true);
  expect(seen.runs).toBe(1);
  limits.reach = 8;
  expect(select(view, limits, seen)).toBe(true);
  expect(list()).toEqual([second]);
  limits.farthest = 8;
  select(view, limits, seen);
  expect(list()).toEqual([]);
  view.eye[0] = 10;
  expect(select(view, limits, seen)).toBe(true);
  expect(list()).toEqual([second]);
});

test('a different run boundary needs an upload even when the slots stay in order', () => {
  const store = createThingStore(MODELS, 8);
  const select = createThingSelector(MODELS, store, 8);
  const runs = createThingRuns(MODELS, 8);
  for (const x of [3, 10, 30]) store.add(at(x, 0));
  const limits = { near: 2, reach: 30, farthest: 80 };
  select(EVERYTHING, limits, runs);
  expect([...runs.firsts.slice(0, 2)]).toEqual([0, 1]);
  const list = runs.list.slice();
  limits.near = 6;
  expect(select(EVERYTHING, limits, runs)).toBe(true);
  expect([...runs.firsts.slice(0, 2)]).toEqual([0, 2]);
  expect(runs.list).toEqual(list);
});

test('an unchanged thing list binds its own textures without rewriting them', () => {
  let uploads = 0;
  const bound: WebGLTexture[] = [];
  const gl = {
    TEXTURE0: 0,
    activeTexture() {},
    bindTexture(_target: number, texture: WebGLTexture) {
      bound.push(texture);
    },
    texSubImage2D() {
      uploads++;
    },
  } as unknown as WebGL2RenderingContext;
  const textures = { list: {} as WebGLTexture, firsts: {} as WebGLTexture };
  const units = { list: 4, firsts: 5 };
  const runs = createThingRuns(MODELS, 256);
  runs.things = runs.runs = 1;
  sendList(gl, textures, runs, units, true);
  expect(uploads).toBe(2);
  sendList(gl, textures, runs, units, false);
  expect(uploads).toBe(2);
  expect(bound).toHaveLength(4);
  expect(bound[2]).toBe(textures.list);
  expect(bound[3]).toBe(textures.firsts);
});

test('the store keeps places in their cell and gives slots again', () => {
  const store = createThingStore(MODELS, 2);
  const slot = store.add({ ...at(-10, 70), yaw: Math.PI / 2 });
  expect(Array.from(store.records.subarray(slot * 12, slot * 12 + 3))).toEqual([54, 0, 6]);
  expect(store.records[slot * 12 + 8]).toBe(-1);
  expect(store.records[slot * 12 + 9]).toBe(Math.floor(70 / CELL_M));
  store.add(at(0, 0));
  expect(store.add(at(1, 1))).toBe(-1);
  store.remove(slot);
  expect(store.count).toBe(1);
  expect(store.add(at(1, 1))).toBe(slot);
});

test('the seed chooses among all paints', () => {
  const chosen = new Set(Array.from({ length: 50 }, (_, i) => paintOf(MODELS[0]!, i / 50)));
  expect(chosen).toEqual(new Set([-1, 7, 8]));
});

const LAWN = {
  kindAt: (): GroundKind => GROUND_KIND.lawn,
  isBlocked: () => false,
  heightAt: () => 3,
};

test('things keep off roads, walls and each other, and wait for the ground', () => {
  const wish = { name: 'bench_a', x: 0, z: 0, yaw: 1, seed: 0 };
  const lawn = createThingPlaces(MODELS, LAWN);
  const stands = lawn.judge(wish);
  expect(stands).toMatchObject({ model: 0, y: 3 });
  lawn.take(0, wish);
  expect(lawn.judge({ ...wish, x: 0.5 })).toBe('never');
  expect(lawn.judge({ ...wish, x: 5 })).toMatchObject({ x: 5 });
  expect(lawn.judge({ ...wish, name: 'castle' })).toBe('never');
  const judge = (change: Partial<typeof LAWN>) =>
    createThingPlaces(MODELS, { ...LAWN, ...change }).judge(wish);
  expect(judge({ kindAt: () => GROUND_KIND.none })).toBe('later');
  expect(judge({ kindAt: () => GROUND_KIND.asphalt })).toBe('never');
  expect(judge({ isBlocked: () => true })).toBe('never');
  expect(judge({ heightAt: ((x: number) => x) as () => number })).toBe('never');
});

test('footprints turn with their thing', () => {
  const long = { box: [-3, 0, -0.5, 3, 1, 0.5] } as const;
  const a = footprintOf(long, { x: 0, z: 0, yaw: 0 });
  expect(meet(a, footprintOf(long, { x: 0, z: 2, yaw: 0 }))).toBe(false);
  expect(meet(a, footprintOf(long, { x: 0, z: 2, yaw: Math.PI / 2 }))).toBe(true);
  const wall = wallOf([0, 0, 2, 1], { x: 10, z: 10, yaw: Math.PI / 2 });
  expect([wall.cx, wall.cz, wall.hu, wall.hv].map(v => +v.toFixed(3))).toEqual([10.5, 9, 1, 0.5]);
});

const PLOT: Plot = {
  house: 1,
  ...{ x: 100, z: 50, ux: 1, uz: 0, vx: 0, vz: 1 },
  ...{ left: -11, right: 13, front: -9, back: 40, halfS: 5, halfB: 4, road: -12 },
  ...{ sharedLeft: true, sharedRight: false, gate: 7, drive: 7, driveKind: 1, seed: 1234 },
};

test('a yard always gets the same things, inside its fence', () => {
  let count = 0;
  for (let seed = 0; seed < 200; seed++) {
    const wishes = wishesOfPlot({ ...PLOT, seed });
    expect(wishesOfPlot({ ...PLOT, seed })).toEqual(wishes);
    count += wishes.length;
    for (const { x, z, onVerge } of wishes) {
      expect(x).toBeGreaterThan(100 - 11);
      expect(x).toBeLessThan(100 + 13);
      expect(z).toBeLessThan(50 + 40);
      expect(z).toBeGreaterThan(onVerge ? 50 - 10 : 50 - 9);
    }
  }
  expect(count / 200).toBeGreaterThan(2);
  expect(count / 200).toBeLessThan(8);
  expect(wishOfSpot({ kind: 'fruit_tree', x: 0, z: 0, yaw: 0, seed: 1 })).toBeNull();
  expect(wishOfSpot({ kind: 'swing', x: 4, z: 5, yaw: 1, seed: 1 })).toMatchObject({
    name: 'swing',
    x: 4,
    yaw: 1,
  });
});

test('a bench that is hit flies as itself and comes back', () => {
  const store = createThingStore(MODELS, 4);
  const slot = store.add({ ...at(30, 40), yaw: 0.7 });
  const before = store.records.slice(0, 12);
  let suns = 0;
  const town = createThingTown(() => ({ store, models: MODELS, refreshSun: () => void suns++ }));
  const index = town.openIndex({ groundAt: () => 0, onTile: () => undefined });
  const seen: Parameters<typeof town.stage.read>[0][] = [];
  index.forEachNear(30, 40, 3, thing => void seen.push(thing));
  expect(seen.length).toBe(1);
  const bench = seen[0]!;
  expect(bench).toMatchObject({ slot, kind: 'bench' });
  const blow = { dx: 1, dz: 0, mps: 10, x: 29, z: 40 };
  const bodies = breakUp(bench, town.stage.read(bench), blow, 1);
  expect(bodies.length).toBe(1);
  town.stage.takeOut(bench);
  town.stage.draw(bodies, true);
  // Not moved yet: only the small lift of a thing that starts to fly.
  expect(store.place[slot * 3]).toBeCloseTo(30, 3);
  expect(store.place[slot * 3 + 1]).toBeCloseTo(0.12, 3);
  expect(store.records[4 + 1]).toBeCloseTo(before[4 + 1]!, 5);
  bodies[0]!.x += 5;
  town.stage.draw(bodies, false);
  expect(store.place[slot * 3]).toBeCloseTo(35, 3);
  town.stage.draw([] as DebrisBody[], true);
  expect(store.model[slot]).toBe(-1);
  town.stage.putBack(bench);
  expect(store.model[slot]).toBe(0);
  expect(Array.from(store.records.slice(0, 12))).toEqual(Array.from(before));
  expect(suns).toBeGreaterThan(0);
});

test('a rotation survives as a quaternion', () => {
  for (const q of [
    [0, 0, 0, 1],
    [0.5, 0.5, 0.5, 0.5],
    [0.8, 0, 0.6, 0],
    [0, 0.96, 0, 0.28],
    [0.1, 0.7, -0.7, 0.1],
  ]) {
    const [x, y, z, w] = q as [number, number, number, number];
    const r = [
      ...[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
      ...[2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
      ...[2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ];
    const back = quaternionOf(r);
    expect(Math.abs(back.reduce((sum, v, i) => sum + v * q[i]!, 0))).toBeCloseTo(1, 5);
  }
});

test('the list of the streets was planned for the map that is there', () => {
  const root = join(import.meta.dir, '../../public');
  const map = join(root, 'okhtyrka/world.version');
  if (!existsSync(map)) return;
  const list = JSON.parse(readFileSync(join(root, 'assets/things/street.json'), 'utf8')) as {
    world: string;
  };
  // Another map: run `bun tools/things/plan-street.ts`.
  expect(list.world).toBe(readFileSync(map, 'utf8').trim());
});

test('the list of the streets names only things of the library', () => {
  const read = (name: string) =>
    JSON.parse(
      readFileSync(join(import.meta.dir, '../../public/assets/things', name), 'utf8'),
    ) as unknown;
  const library = read('things.json') as LibraryJson;
  const { things } = read('street.json') as { things: Record<string, number[][]> };
  expect(Object.keys(things).length).toBeGreaterThan(25);
  for (const [name, rows] of Object.entries(things)) {
    expect(library.things[name], name).toBeDefined();
    for (const row of rows)
      if (row.length !== 5 || !row.every(Number.isFinite)) throw new Error(name);
  }
});
