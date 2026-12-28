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
