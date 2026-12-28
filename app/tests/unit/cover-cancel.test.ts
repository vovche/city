import { expect, test } from 'bun:test';
import type { PageCity } from '../../src/app/page-city';
import type { Session } from '../../src/app/session';
import { addCover } from '../../src/render/cover/add-cover';
import { fakeGl } from './city-fake-gl';

for (const replied of [false, true]) {
  test(
    'losing WebGL stops cover ' +
      (replied ? 'after the worker replied' : 'while a layer is pending'),
    async () => {
      const saved = { fetch: globalThis.fetch, Worker: globalThis.Worker };
      const graphicsLost = new AbortController();
      let stopped = 0,
        uploaded = 0,
        released = 0,
        requests = 0;
      let dispose!: () => void;
      const session = {
        graphicsLost,
        onDispose(fn: () => void) {
          dispose = fn;
        },
      } as unknown as Session;
      const gl = fakeGl({ texSubImage3D: () => uploaded++, deleteTexture: () => released++ });
      const city = {
        renderer: { context: { gl, raw: <T>(fn: () => T) => fn() } },
      } as unknown as PageCity;
      try {
        Object.assign(globalThis, {
          fetch: async () => Response.json({ layers: 2, pictures: {} }),
          Worker: class {
            onmessage!: (event: { data: { levels: Uint8Array[] } }) => void;
            postMessage() {
              requests++;
              if (replied) this.onmessage({ data: { levels: [new Uint8Array(4)] } });
              graphicsLost.abort();
            }
            terminate() {
              stopped++;
            }
          },
        });
        await addCover(session, city, []);
        dispose();
        expect({ stopped, uploaded, released, requests }).toEqual({
          stopped: 1,
          uploaded: 0,
          released: 1,
          requests: 1,
        });
      } finally {
        Object.assign(globalThis, saved);
      }
    },
  );
}
