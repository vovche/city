import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { attachHeightfield } from '../../src/render/city-heightfield';
import type { CityRenderer } from '../../src/render/city/city-renderer';
import { SPECIES } from '../../src/render/forest/species';
import { startForest } from '../../src/render/forest/start-forest';
import { fakeGl } from './city-fake-gl';

async function start(during: 'worker' | 'upload' | 'link' | 'picture' | 'failure' | 'restored') {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const original = {
    Worker: globalThis.Worker,
    requestAnimationFrame: globalThis.requestAnimationFrame,
  };
  const closing = new AbortController();
  let lost = false,
    polls = 0,
    closed = 0,
    stopped = 0;
  const textures = new Set<WebGLTexture>(),
    buffers = new Set<WebGLBuffer>();
  const gl = fakeGl({
    isContextLost: () => lost,
    getExtension: (name: string) =>
      name === 'KHR_parallel_shader_compile' && during === 'link'
        ? { COMPLETION_STATUS_KHR: -1 }
        : null,
    getProgramParameter() {
      if (during !== 'link') return true;
      if (++polls > 3) throw Error('kept polling a lost context');
      lost = polls === 3;
      return false;
    },
    texStorage3D() {
      if (during === 'upload') lost = true;
    },
    createTexture() {
      if (lost) throw Error('allocated after loss');
      const texture = {};
      textures.add(texture);
      return texture;
    },
    deleteTexture: (texture: WebGLTexture) => textures.delete(texture),
    createBuffer() {
      if (lost) throw Error('allocated after loss');
      const buffer = {};
      buffers.add(buffer);
      return buffer;
    },
    deleteBuffer: (buffer: WebGLBuffer) => buffers.delete(buffer),
  });
  const image = () => ({
    width: 2,
    close() {
      closed++;
    },
  });
  const library = {
    vertices: new Uint8Array(),
    indices: new Uint32Array(),
    pictures: { leaves: [image()], leafNormals: [], barks: [image()] },
    species: SPECIES.map(() => ({ wild: [0] })),
  };
  const renderer = {
    context: { gl, raw: <T>(work: () => T) => work(), frame: { values: new Float32Array(128) } },
  } as unknown as CityRenderer;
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
    globalThis.Worker = class {
      onmessage!: (event: { data: unknown }) => void;
      postMessage(request: object) {
        lost = during === 'worker' || during === 'failure';
        if (during === 'failure') this.onmessage({ data: { error: 'bad trees' } });
        else this.onmessage({ data: { data: 'lean' in request ? library : {} } });
      }
      terminate() {
        stopped++;
      }
    } as unknown as typeof Worker;
    globalThis.requestAnimationFrame = callback => {
      lost = during === 'picture';
      // A quick restore can clear isContextLost() before the next animation frame.
      if (during === 'restored') closing.abort();
      callback(0);
      return 1;
    };
    const forest = await startForest({
      scene,
      renderer,
      signal: closing.signal,
      root: '/town',
      world: 'summer',
      conifers: false,
      quality: 'low',
      onTops() {},
    });
    return { forest, closed, stopped, textures: textures.size, buffers: buffers.size };
  } finally {
    Object.assign(globalThis, original);
    scene.dispose();
    engine.dispose();
  }
}

for (const stage of ['worker', 'upload', 'link', 'picture', 'restored'] as const) {
  test('forest releases partial resources after loss at stage ' + stage, async () => {
    expect(await start(stage)).toEqual({
      forest: null,
      closed: 2,
      stopped: 2,
      textures: 0,
      buffers: 0,
    });
  });
}

test('a concurrent context loss does not mask a forest worker error', async () => {
  await expect(start('failure')).rejects.toThrow('bad trees');
});
