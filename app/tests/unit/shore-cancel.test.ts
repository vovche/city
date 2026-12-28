import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { PageCity, TileListener } from '../../src/app/page-city';
import { startWater } from '../../src/app/page-water';
import type { Session } from '../../src/app/session';
import { attachHeightfield } from '../../src/render/city-heightfield';
import type { BuiltPage } from '../../src/render/city/page-build';
import type { WaterReply, WaterRequest } from '../../src/render/city/water/water-worker';
import { fakeGl } from './city-fake-gl';

for (const reason of ['context loss', 'disposal'] as const) {
  test('a shore update queued before ' + reason + ' cannot write to the old map', async () => {
    const engine = new NullEngine(),
      scene = new Scene(engine);
    const graphicsLost = new AbortController();
    const saved = {
      Worker: globalThis.Worker,
      fetch: globalThis.fetch,
      createImageBitmap: globalThis.createImageBitmap,
    };
    let stopped = 0,
      uploaded = 0,
      released = 0,
      closed = 0;
    const sent: string[] = [];
    const worker = {
      onmessage: null as ((event: { data: WaterReply }) => void) | null,
      postMessage: ({ kind }: WaterRequest) => sent.push(kind),
      terminate: () => stopped++,
    };
    const gl = fakeGl({
      texSubImage2D: () => uploaded++,
      deleteTexture: () => released++,
    });
    let dispose!: () => void, tile!: TileListener;
    const session = {
      scene,
      graphicsLost,
      collision: { terrain: {} },
      cityRoot: '/town',
      onDispose(fn: () => void) {
        dispose = fn;
      },
    } as unknown as Session;
    const context = {
      gl,
      raw: <T>(fn: () => T) => fn(),
      frame: { connect() {} },
      scans: [],
      programs: [],
    };
    const city = {
      renderer: { context, setMap() {}, add() {} },
      onTile(listener: TileListener, when: string) {
        expect(when).toBe('after-ground');
        tile = listener;
      },
    } as unknown as PageCity;
    try {
      attachHeightfield(scene, {
        meta: {
          image: 'height.png',
          size: 2,
          x0: 0,
          z0: 0,
          width: 10,
          depth: 10,
          heightScale: 1,
          groundMin: 0,
          groundRange: 10,
        },
        rgba: new Uint8Array(16),
      });
      const bitmap = { width: 256, height: 256, close: () => closed++ };
      let request: AbortSignal | undefined;
      const decoding = new Promise<(result: typeof bitmap) => void>(notify => {
        Object.assign(globalThis, {
          Worker: class {
            constructor() {
              return worker;
            }
          },
          fetch: async (_: string, init?: RequestInit) => {
            request = init?.signal ?? undefined;
            return new Response('plants');
          },
          createImageBitmap: () => new Promise<typeof bitmap>(notify),
        });
      });
      startWater(session, city, undefined, Promise.resolve(new Float32Array(4)));
      const finish = await decoding;
      const send = worker.onmessage!;
      const patch: WaterReply = {
        kind: 'patch',
        rect: { x: 0, z: 0, width: 1, height: 1 },
        texels: new Uint8Array(2),
      };
      const shown = { water: {}, page: { variant: 'near' } } as BuiltPage;
      tile('river', shown);
      send({ data: patch });
      expect(uploaded).toBe(1);
      expect(sent).toEqual(['start', 'tile']);
      if (reason === 'context loss') graphicsLost.abort();
      else dispose();
      // The driver can be back before this page has left. The old handles are still dead.
      send({ data: patch });
      tile('lake', shown);
      finish(bitmap);
      await Promise.resolve();
      expect(uploaded).toBe(1);
      expect(sent).toEqual(['start', 'tile']);
      expect(stopped).toBe(1);
      expect(closed).toBe(1);
      expect(request?.aborted).toBe(true);
      if (reason === 'context loss') dispose();
      else graphicsLost.abort();
      expect(stopped).toBe(1);
      expect(released).toBe(2);
    } finally {
      Object.assign(globalThis, saved);
      scene.dispose();
      engine.dispose();
    }
  });
}
