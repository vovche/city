import { expect, test } from 'bun:test';
import type { CityContext } from '../../src/render/city/city-layer';
import { SKY_HOURS } from '../../src/render/light/sky-model';
import { createSkyPicture } from '../../src/render/light/sky-picture';
import { fakeGl } from './city-fake-gl';

for (const stop of ['loss', 'dispose', 'complete']) {
  test(`sky closes decoded bitmaps on ${stop} and never touches a lost texture`, async () => {
    const original = {
      fetch: globalThis.fetch,
      createImageBitmap: globalThis.createImageBitmap,
      requestAnimationFrame: globalThis.requestAnimationFrame,
      cancelAnimationFrame: globalThis.cancelAnimationFrame,
    };
    const lost = new AbortController();
    const closes: number[] = [];
    const calls: string[] = [];
    const frames = new Map<number, FrameRequestCallback>();
    const gl = fakeGl({
      bindTexture: () => calls.push('bind'),
      texSubImage2D: () => calls.push('slice'),
      generateMipmap: () => calls.push('mipmap'),
      deleteTexture: () => calls.push('delete'),
    });
    Object.assign(globalThis, {
      fetch: async () => new Response('sky'),
      createImageBitmap: async () => {
        const id = closes.push(0) - 1;
        return {
          width: 128,
          height: 64,
          close() {
            closes[id] = closes[id]! + 1;
          },
        };
      },
      requestAnimationFrame: (fn: FrameRequestCallback) => {
        frames.set(1, fn);
        return 1;
      },
      cancelAnimationFrame: (id: number) => frames.delete(id),
    });
    try {
      const sky = createSkyPicture({
        context: {
          gl,
          raw: (fn: () => unknown) => fn(),
          frame: { values: new Float32Array(512) },
        } as unknown as CityContext,
        graphicsLost: lost.signal,
        hour: SKY_HOURS.day,
        name: 'day',
        phone: true,
        show: () => calls.push('show'),
        onProblem: () => calls.push('error'),
      });
      await Bun.sleep(0);
      expect(frames.size).toBe(1);
      if (stop === 'complete') {
        for (let i = 0; i < 2; i++) {
          const frame = frames.get(1)!;
          frames.clear();
          frame(0);
          await Bun.sleep(0);
        }
      } else if (stop === 'loss') lost.abort();
      else sky.dispose();
      await Bun.sleep(0);
      expect(frames.size).toBe(0);
      expect(closes).toEqual([1, 1]);
      sky.dispose();
      expect(calls).toEqual(
        stop === 'complete'
          ? ['bind', 'bind', 'slice', 'bind', 'mipmap', 'show', 'delete']
          : stop === 'loss'
            ? ['bind']
            : ['bind', 'delete'],
      );
    } finally {
      Object.assign(globalThis, original);
    }
  });
}
