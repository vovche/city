import { expect, test } from 'bun:test';
import { createLateProgram, type CityLayer } from '../../src/render/city/city-layer';
import { fakeGl } from './city-fake-gl';
import { fakePass, PAGES, textures } from './city-pass-fixture';

test('nearest page first', () => {
  let order: number[] = [];
  const { made, view } = fakePass(
    fakeGl({
      getUniformLocation: (_: unknown, name: string) => name,
      uniform4fv: (place: string, xyzw: Float32Array) => {
        if (place === 'uPageData') order.push(Math.abs(xyzw[0]!));
      },
    }),
  );
  view.eye[1] = 0;
  for (const x of [5000, -5000, 5000]) {
    view.eye[0] = x;
    order = [];
    made.drawDepth(view as never);
    expect(order).toHaveLength(PAGES);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  }
});

test('a layer that breaks goes, the town stays, and it is said once', () => {
  const { made, view, problems } = fakePass();
  let calls = 0;
  const good: CityLayer = {
    ready: () => true,
    draw: () => void calls++,
    dispose: () => undefined,
  };
  const broken: CityLayer = {
    ready: () => true,
    prepare() {
      throw new Error('broken');
    },
    dispose: () => undefined,
  };
  const refused: CityLayer = {
    ready() {
      throw new Error('refused');
    },
    dispose: () => undefined,
  };
  made.layers.push(broken, good, refused);
  for (let i = 0; i < 3; i++) made.draw(view, textures);
  expect(calls).toBe(3);
  expect(made.layers).toEqual([good]);
  expect(problems).toHaveLength(2);
});

test.each(['ready', 'draw'] as const)(
  'a layer that fails in %s stays owned until teardown',
  step => {
    const { made, view, problems } = fakePass();
    const drawn: string[] = [];
    const disposed: string[] = [];
    const layer = (name: string): CityLayer => ({
      ready: () => true,
      draw: () => void drawn.push(name),
      dispose: () => void disposed.push(name),
    });
    const first = layer('first');
    const failed = layer('failed');
    const last = layer('last');
    failed[step] = () => {
      throw new Error(step);
    };
    made.layers.push(first, failed, last);
    made.draw(view, textures);
    made.draw(view, textures);
    expect(made.layers).toEqual([first, last]);
    expect(drawn).toEqual(['first', 'last', 'first', 'last']);
    expect(problems).toHaveLength(1);
    expect(disposed).toEqual([]);
    made.disposeLayers();
    expect(disposed.sort()).toEqual(['failed', 'first', 'last']);
    made.disposeLayers();
    expect(disposed).toHaveLength(3);
  },
);

test('one cleanup error does not strand a dropped layer', () => {
  const { made, view, problems } = fakePass();
  let released = 0;
  made.layers.push(
    {
      ready: () => true,
      dispose() {
        throw new Error('cleanup');
      },
    },
    {
      ready() {
        throw new Error('refused');
      },
      dispose: () => void released++,
    },
  );
  made.draw(view, textures);
  made.disposeLayers();
  expect(released).toBe(1);
  expect(problems).toHaveLength(2);
  expect(problems[1]).toContain('cleanup');
});

test('walls know their outer side, whatever was drawn before the town', () => {
  let winding = 'of the last mesh';
  const seen = new Set<string>();
  const { made, view } = fakePass(
    fakeGl({
      CCW: 'counter-clockwise',
      frontFace: (side: string) => void (winding = side),
      drawElements: () => void seen.add(winding),
    }),
  );
  for (let i = 0; i < 2; i++) {
    winding = 'of the last mesh';
    made.draw(view, textures);
  }
  expect([...seen]).toEqual(['counter-clockwise']);
});

test('a late program is linked when it is first asked, and the start does not wait for it', () => {
  let linked = 0;
  const { context } = fakePass(fakeGl({ linkProgram: () => void linked++ }));
  const [before, waited] = [linked, context.programs.length];
  const late = createLateProgram(context, { name: 'late', vertex: '', fragment: '' });
  expect(linked).toBe(before);
  expect(late.ready()).toBe(true);
  expect(late.program).toBe(late.program);
  expect(linked).toBe(before + 1);
  expect(context.programs).toHaveLength(waited);
});
