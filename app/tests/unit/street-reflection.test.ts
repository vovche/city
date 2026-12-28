import { expect, spyOn, test } from 'bun:test';
import { createMemoryLedger } from '../../src/render/city/memory-ledger';
import { passTextures } from '../../src/render/city/texture-units';
import { createPageView } from '../../src/render/city/page-view';
import {
  createStreetReflection,
  localMapUpdates,
  STREET_PIXELS,
  streetView,
} from '../../src/render/city/street-reflection';
import { createFarPass } from '../../src/render/forest/far-pass';
import { createFrameBlock, FRAME } from '../../src/render/light/frame-block';
import { createFeatureList } from '../../src/render/pace/features';
import { fakeGl } from './city-fake-gl';
import { fakePass, textures } from './city-pass-fixture';

function setup() {
  let mips = 0;
  const gl = fakeGl({ generateMipmap: () => mips++ });
  const memory = createMemoryLedger();
  const features = createFeatureList();
  const frame = createFrameBlock(gl);
  const street = createStreetReflection(gl, frame, memory, features);
  return { street, features, frame, memory, mips: () => mips };
}

test('the five faces obey WebGL cube orientation at the same shared corners', () => {
  const view = createPageView();
  const sides = [];
  for (let i = 0; i < 5; i++) {
    const side = streetView(view, i);
    sides.push(side);
    const p = [1, 1, 1];
    if (side === 1) p[0] = -1;
    if (side === 5) p[2] = -1;
    const projected = (row: number) =>
      p.reduce((sum, c, k) => sum + c * view.viewProjection[k * 4 + row]!, 0);
    expect(projected(3)).toBe(1);
    expect(projected(0)).toBe([0, 5].includes(side) ? -1 : 1);
    expect(projected(1)).toBe(side === 2 ? 1 : -1);
  }
  expect(sides).toEqual([0, 1, 4, 5, 2]);
});

test('each step draws only one face, publishes only complete cubes and restores the main view', () => {
  const { street, frame, memory, mips } = setup();
  frame.values[FRAME.eye] = 11;
  frame.values[FRAME.sunProjection] = 2;
  const saved = frame.values.slice();
  let drawn = 0;
  const draw = () => {
    drawn++;
    expect(frame.values[FRAME.eye]).toBe(14);
    expect(frame.values[FRAME.sunProjection + 12]).toBe(6);
  };
  expect(street.update(1, draw)).toBe(false);
  street.focus(14, 1, 29);
  const initial = street.current;
  for (let i = 0; i < 5; i++) {
    expect(street.current.ready).toBe(false);
    expect(street.update(1, draw)).toBe(true);
    expect(drawn).toBe(i + 1);
    expect(frame.values).toEqual(saved);
  }
  expect(street.current.ready).toBe(true);
  expect(street.current).not.toBe(initial);
  expect(mips()).toBe(1);
  expect(street.update(1, draw)).toBe(false);
  const first = street.current;
  for (let i = 0; i < 5; i++) {
    expect(street.current).toBe(first);
    expect(street.update(2, draw)).toBe(true);
  }
  expect(street.previous).toBe(first);
  expect(street.current).toBe(initial);
  expect(street.blend).toBe(0);
  expect(mips()).toBe(2);
  expect(memory.total()).toBeLessThan(3 * 1024 * 1024);
  street.dispose();
  expect(memory.total()).toBe(0);
});

test('a teleport, leaving the car or a pace cut cannot reveal a partial or stale scene', () => {
  const { street, features, mips, frame } = setup();
  const step = () => street.update(0, () => {});
  street.focus(0, 1, 0);
  for (let i = 0; i < 5; i++) step();
  street.focus(3, 1, 0);
  expect(step()).toBe(true);
  expect(street.current.ready).toBe(true);
  street.focus(100, 1, 0);
  for (let i = 0; i < 4; i++) step();
  expect(street.current.ready).toBe(false);
  expect(mips()).toBe(1);
  step();
  expect(street.current.eye[0]).toBe(100);
  frame.values[FRAME.sun + 3] = 1;
  step();
  expect(street.current.ready).toBe(false);
  features.all[0]!.apply(1);
  expect(step()).toBe(false);
  features.all[0]!.apply(0);
  for (let i = 0; i < 4; i++) step();
  expect(mips()).toBe(2);
  step();
  expect(mips()).toBe(3);
  street.focus(NaN, NaN, NaN);
  expect(step()).toBe(false);
  expect(street.current.ready).toBe(false);
});

test('the short reflection view leaves the full forest in the next main view', () => {
  const reach: number[] = [];
  const gl = fakeGl({
    drawingBufferHeight: 800,
    getUniformLocation: (_: unknown, name: string) => name,
    uniform4f: (name: string, thin: number) => {
      if (name === 'uReach') reach.push(thin);
    },
  });
  const { context, made, problems, view } = fakePass(gl);
  const tree = createFarPass(
    context,
    {
      count: 1,
      x0: 0,
      z0: 0,
      words: new Uint32Array(4),
      blocks: new Float32Array([0, 0, 0, 1, 1, 1, 0, 1]),
      slotOf: new Uint32Array(1),
    },
    gl.createTexture(),
    { texture: gl.createTexture(), dispose() {} },
    {
      pictures: gl.createTexture(),
      colours: gl.createTexture(),
      pictureOf: [0],
      shapes: new Float32Array(4),
      tile: [32, 64],
      bytes: 0,
      dispose() {},
    },
    { thin: 1000, end: 1600 },
  );
  const list = {
    revision: 0,
    instances: new Float32Array(),
    count: 0,
    groups: new Int32Array(),
    groupCount: 0,
    pictures: new Float32Array(),
    pictureCount: 0,
  };
  made.layers.push({
    ready: tree.ready,
    dispose: tree.dispose,
    drawReflection: v => tree.draw(v, 0, null, { thin: 120, end: 240 }, STREET_PIXELS),
    draw: v => tree.draw(v, 25, list),
  });
  made.draw(view, textures);
  made.drawReflection(view, textures);
  made.draw(view, textures);
  expect(problems).toEqual([]);
  expect(reach).toEqual([1000, 120, 1000]);
});

test('a reflection between the preview swap and the next main draw sees the new arrays', () => {
  const bound: WebGLTexture[] = [];
  const gl = fakeGl({
    bindTexture(_target: number, texture: WebGLTexture) {
      if (texture) bound.push(texture);
    },
  });
  const { made, view } = fakePass(gl);
  const texture = () => ({}) as WebGLTexture;
  const surfaces = { colours: texture(), reliefs: texture() };
  const pictures = { texture: texture() };
  const maps = passTextures(surfaces, pictures, textures);
  made.draw(view, maps);
  const preview = [surfaces.colours, surfaces.reliefs, pictures.texture];
  for (const t of preview) expect(bound.includes(t)).toBe(true);
  surfaces.colours = texture();
  surfaces.reliefs = texture();
  pictures.texture = texture();
  bound.length = 0;
  made.drawReflection(view, maps);
  for (const t of preview) expect(bound.includes(t)).toBe(false);
  for (const t of [surfaces.colours, surfaces.reliefs, pictures.texture])
    expect(bound.includes(t)).toBe(true);
});

test('turning every frame still finishes a reflection and never draws two maps at once', () => {
  const { street } = setup();
  let shadows = 0,
    faces = 0;
  let turning = true;
  street.focus(0, 1, 0);
  const update = localMapUpdates(
    () => {
      if (!turning) return false;
      shadows++;
      return true;
    },
    () => street.update(0, () => faces++),
  );
  for (let i = 0; i < 10; i++) {
    update();
    expect(shadows + faces).toBe(i + 1);
  }
  expect(faces).toBe(5);
  expect(street.current.ready).toBe(true);
  expect(update()).toBe('layer map');
  expect(update()).toBe('layer map');
  turning = false;
  expect(update()).toBeNull();
  street.dispose();
});

test('windows do not sample the destination cube while drawing a street reflection', () => {
  const bound: WebGLTexture[] = [];
  const gl = fakeGl({
    bindTexture(target: number, texture: WebGLTexture) {
      if (target === gl.TEXTURE_CUBE_MAP && texture) bound.push(texture);
    },
  });
  const { street } = setup();
  const { made, view, context } = fakePass(gl);
  Object.assign(context, { street });
  made.draw(view, textures);
  expect(bound).toContain(street.previous.texture);
  bound.length = 0;
  made.drawReflection(view, textures);
  expect(bound).toHaveLength(2);
  expect(bound.every(t => t === street.current.texture)).toBe(true);
  street.dispose();
});

test('a parked car reuses the complete street until the surroundings or weather change', () => {
  let now = 0;
  const clock = spyOn(performance, 'now').mockImplementation(() => now);
  const { street, frame } = setup();
  let faces = 0;
  const refresh = () => {
    for (let i = 0; i < 5; i++) street.update(0, () => faces++);
  };
  try {
    street.focus(2, 1, -1);
    refresh();
    expect(faces).toBe(5);
    now += 15000;
    refresh();
    expect(faces).toBe(5);
    frame.values[FRAME.bounce + 3] = 0.7;
    refresh();
    expect(faces).toBe(10);
    now += 15000;
    refresh();
    expect(faces).toBe(10);
    street.changed();
    refresh();
    expect(faces).toBe(15);
  } finally {
    clock.mockRestore();
    street.dispose();
  }
});
