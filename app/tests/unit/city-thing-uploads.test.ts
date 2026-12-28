import { expect, mock, test } from 'bun:test';
import type { ThingModel } from '../../src/render/city/things/library-types';
import { sendList, sendRecords } from '../../src/render/city/things/thing-buffers';
import { createThingRuns, createThingSelector } from '../../src/render/city/things/thing-select';
import { LIST_WIDTH } from '../../src/render/city/things/thing-shaders';
import { createThingStore, LINE_THINGS } from '../../src/render/city/things/thing-store';

const MODELS: ThingModel[] = [
  {
    name: 'bench',
    feel: 'light',
    box: [-1, 0, -1, 1, 1, 1],
    solid: null,
    first: [0, 300],
    count: [300, 30],
    paints: [],
  },
];
const UNITS = { list: 4, firsts: 5 };
const textures = () => ({ list: {} as WebGLTexture, firsts: {} as WebGLTexture });

function capture() {
  const bind = mock((_target: number, _texture: WebGLTexture) => {});
  const upload = mock((..._args: unknown[]) => {});
  const gl = {
    TEXTURE0: 0,
    RED_INTEGER: 36244,
    UNSIGNED_INT: 5125,
    activeTexture() {},
    bindTexture: bind,
    texSubImage2D: upload,
  } as unknown as WebGL2RenderingContext;
  return { gl, bound: bind.mock.calls, uploads: upload.mock.calls };
}

test('small lists use only the occupied texels, larger lists keep whole rows', () => {
  for (const [things, width, height] of [
    [1, 1, 1],
    [255, 255, 1],
    [256, 256, 1],
    [257, 256, 2],
    [512, 256, 2],
    [513, 256, 3],
    [4096, 256, 16],
  ] as const) {
    const { gl, uploads } = capture();
    const runs = createThingRuns(MODELS, 4096);
    runs.things = things;
    runs.runs = things === 1 ? 1 : 2;
    if (runs.runs === 2) runs.firsts[1] = things - 1;
    sendList(gl, textures(), runs, UNITS, true);
    expect(uploads).toHaveLength(2);
    expect(uploads[0]!.slice(1, 8)).toEqual([
      0,
      0,
      0,
      width,
      height,
      gl.RED_INTEGER,
      gl.UNSIGNED_INT,
    ]);
    expect(uploads[0]![8]).toBe(runs.list);
    expect(uploads[1]!.slice(1, 8)).toEqual([
      0,
      0,
      0,
      runs.runs,
      1,
      gl.RED_INTEGER,
      gl.UNSIGNED_INT,
    ]);
    expect(uploads[1]![8]).toBe(runs.firsts);
    expect(runs.firsts).toBeInstanceOf(Uint32Array);
  }
});

test('street and shadow draws rebind their own lists and share a single pose upload', () => {
  const { gl, bound, uploads } = capture();
  const store = createThingStore(MODELS, LINE_THINGS);
  const select = createThingSelector(MODELS, store, LIST_WIDTH);
  for (const x of [1, 10]) store.add({ model: 0, x, y: 0, z: 0, yaw: 0, seed: 0 });
  const limits = { near: 10, reach: 30, farthest: 80 };
  const makeView = () => {
    const runs = createThingRuns(MODELS, LIST_WIDTH);
    const lists = textures();
    const view = {
      eye: new Float64Array(3),
      planes: new Float64Array(16),
      smallReach: 100,
      reachPerMetre: 100,
    };
    return {
      runs,
      lists,
      view,
      draw() {
        sendList(gl, lists, runs, UNITS, select(view, limits, runs));
        sendRecords(gl, store);
      },
    };
  };
  const street = makeView();
  const shadow = makeView();
  shadow.view.planes.set([1, 0, 0, -8]);
  street.draw();
  shadow.draw();
  expect(street.runs.things).toBe(2);
  expect(shadow.runs.things).toBe(1);
  expect(shadow.runs.list[0]).toBe(1);
  expect(uploads).toHaveLength(5);
  store.setPose(1, 11, 0, 0, [0, 0, 0, 1]);
  shadow.draw();
  street.draw();
  expect(uploads).toHaveLength(6);
  expect(uploads[5]![8]).toBe(store.records);
  expect(store.dirty.size).toBe(0);
  expect(bound).toHaveLength(8);
  expect(bound[4]![1]).toBe(shadow.lists.list);
  expect(bound[5]![1]).toBe(shadow.lists.firsts);
  expect(bound[6]![1]).toBe(street.lists.list);
  expect(bound[7]![1]).toBe(street.lists.firsts);
});
