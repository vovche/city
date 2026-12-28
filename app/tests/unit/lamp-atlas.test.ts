import { expect, test } from 'bun:test';
import { createNight, type NightOptions } from '../../src/render/city/night/night';
import { FRAME, FRAME_FLOATS } from '../../src/render/light/frame-block';
import { HOUR_LOOKS } from '../../src/render/light/hour-look';
import { fakeGl } from './city-fake-gl';

function setup(hour: 'day' | 'night', halfFloat = true) {
  const allocations: number[][] = [];
  const maps: number[] = [];
  const deleted: number[] = [];
  let textures = 0;
  let frames = 0;
  let linked = 0;
  let render!: () => void;
  const values = new Float32Array(FRAME_FLOATS);
  const gl = fakeGl({
    linkProgram: () => linked++,
    createFramebuffer: () => ++frames,
    deleteFramebuffer: () => frames--,
    createTexture: () => ++textures,
    deleteTexture: (id: number) => deleted.push(id),
    texStorage2D: (_: number, levels: number, format: number, w: number, h: number) =>
      allocations.push([levels, format, w, h]),
    checkFramebufferStatus: () => (halfFloat || textures > 1 ? gl.FRAMEBUFFER_COMPLETE : 0),
  });
  const night = createNight({
    scene: {
      onBeforeRenderObservable: {
        add(fn: () => void) {
          render = fn;
        },
        remove() {},
      },
      onAfterDrawPhaseObservable: { add() {}, remove() {} },
      activeCamera: { globalPosition: { x: 0, y: 1, z: 0 }, getViewMatrix: () => ({ m: [] }) },
    },
    renderer: {
      context: {
        gl,
        raw: (work: () => unknown) => work(),
        frame: { values, connect() {} },
        lean: true,
        scans: [],
        programs: [],
      },
      setMap(name: string, id: number) {
        expect(name).toBe('uLampMap');
        maps.push(id);
      },
      setTownHaze() {},
    },
    look: HOUR_LOOKS[hour],
    meta: { x0: 0, z0: 0, width: 100, depth: 100, heightScale: 1 },
    groundAt: () => 0,
    player: () => null,
    forEachCar() {},
  } as unknown as NightOptions);
  return { gl, night, render, values, maps, allocations, deleted, frames: () => frames, linked };
}

test('daylight links the lamp programs but needs no atlas even in rain', () => {
  const city = setup('day');
  city.render();
  city.values[FRAME.bounce + 3] = 1;
  city.render();
  expect(city.linked).toBe(3);
  expect(city.maps).toEqual([]);
  expect(city.allocations).toEqual([]);
  expect(city.frames()).toBe(0);
  city.night.dispose();
  expect(city.deleted).toEqual([]);
});

test('first dusk allocates one lamp map and later hours reuse it', () => {
  const city = setup('day');
  city.render();
  expect(city.allocations).toHaveLength(0);
  for (const hour of ['dusk', 'night', 'day', 'night'] as const) {
    city.night.setLook(HOUR_LOOKS[hour]);
    city.render();
    expect(city.values[FRAME.lamps + 3]).toBeCloseTo(HOUR_LOOKS[hour].lamp);
  }
  expect(city.allocations).toEqual([[1, city.gl.RGBA16F, 768, 1152]]);
  expect(city.maps).toEqual([1]);
  city.night.dispose();
  expect(city.deleted).toEqual([1]);
  expect(city.frames()).toBe(0);
});

test('starting at night still falls back to RGBA8 when half floats cannot be drawn', () => {
  const city = setup('night', false);
  city.render();
  expect(city.allocations.map(a => a[1])).toEqual([city.gl.RGBA16F, city.gl.RGBA8]);
  expect(city.maps).toEqual([2]);
  expect(city.deleted).toEqual([1]);
  city.night.dispose();
  expect(city.deleted).toEqual([1, 2]);
  expect(city.frames()).toBe(0);
});

test('a refused atlas releases both formats and leaves later frames on the black pixel', () => {
  const city = setup('night');
  city.gl.checkFramebufferStatus = () => 0;
  city.render();
  city.render();
  expect(city.allocations).toHaveLength(2);
  expect(city.frames()).toBe(0);
  expect(city.maps).toEqual([]);
  city.night.dispose();
  expect(city.deleted).toEqual([1, 2]);
});
