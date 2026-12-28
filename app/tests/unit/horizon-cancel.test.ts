import { expect, test } from 'bun:test';
import type { CityContext } from '../../src/render/city/city-layer';
import { createLandLayer } from '../../src/render/city/horizon/land-layer';
import type { LandReply } from '../../src/render/city/horizon/land-worker';
import { fakeGl } from './city-fake-gl';

async function run(stopAfter?: number) {
  const original = {
    Worker: globalThis.Worker,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
  };
  const lost = new AbortController();
  const frames = new Map<number, FrameRequestCallback>();
  const calls = { uploads: 0, binds: 0, mipmaps: 0, shown: 0, ready: 0, stopped: 0, errors: 0 };
  const gl = fakeGl({
    // The browser has already restored the GPU before the next animation frame.
    isContextLost: () => false,
    bindTexture: () => calls.binds++,
    texSubImage3D: () => calls.uploads++,
    generateMipmap: () => calls.mipmaps++,
  });
  const context = {
    gl,
    raw: (work: () => unknown) => work(),
    frame: { connect() {} },
    lean: true,
    scans: [],
    programs: [],
  } as unknown as CityContext;
  let reply!: (data: LandReply) => void;
  let fail!: () => void;
  let id = 0;
  try {
    globalThis.Worker = class {
      onmessage!: (event: { data: LandReply }) => void;
      onerror!: () => void;
      postMessage() {
        const send = this.onmessage;
        reply = data => send({ data });
        fail = this.onerror;
      }
      terminate() {
        calls.stopped++;
      }
    } as unknown as typeof Worker;
    globalThis.requestAnimationFrame = callback => {
      frames.set(++id, callback);
      return id;
    };
    globalThis.cancelAnimationFrame = handle => void frames.delete(handle);
    const land = createLandLayer({
      context,
      graphicsLost: lost.signal,
      region: { x0: 0, z0: 0, cell: 1, n: 1, heights: new Float32Array(4) },
      city: null,
      woodsFrom: [1, 2],
      pink: false,
      show: () => calls.shown++,
      onReady: () => calls.ready++,
      onProblem: () => calls.errors++,
    });
    // Both pictures arrive before the first upload. Ignore the initial solid colour.
    calls.uploads = calls.binds = 0;
    for (const layer of [0, 1]) reply({ layer, pixels: new Uint8Array() });
    const settle = () => new Promise<void>(resolve => setImmediate(resolve));
    if (stopAfter !== 0) await settle();
    while (frames.size && calls.uploads !== stopAfter) {
      const [handle, step] = frames.entries().next().value!;
      frames.delete(handle);
      step(0);
      await settle();
    }
    if (stopAfter !== undefined) {
      const queued = [...frames.values()];
      lost.abort();
      reply({ error: 'late worker reply' });
      fail();
      // Even if the browser has already queued the callback, it must do no work.
      for (const step of queued) step(0);
      await settle();
    }
    const result = { ...calls, pending: frames.size };
    land.dispose();
    return result;
  } finally {
    Object.assign(globalThis, original);
  }
}

// Lean uses two 1024-pixel squares, sent in 64-row slices.
const SLICES = 2 * (1024 / 64);
for (const stopAfter of [0, 1, SLICES]) {
  test('restoring WebGL abandons the old horizon after ' + stopAfter + ' slices', async () => {
    expect(await run(stopAfter)).toEqual({
      uploads: stopAfter,
      binds: stopAfter,
      mipmaps: 0,
      shown: 1,
      ready: 0,
      stopped: 1,
      errors: 0,
      pending: 0,
    });
  });
}

test('the two horizon pictures still upload completely in a live session', async () => {
  expect(await run()).toEqual({
    uploads: SLICES,
    binds: SLICES + 1,
    mipmaps: 1,
    shown: 2,
    ready: 1,
    stopped: 1,
    errors: 0,
    pending: 0,
  });
});
