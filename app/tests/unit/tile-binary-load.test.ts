import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { LoadWorldDeps } from '../../src/render/world';
import { importChunk } from '../../src/render/world-import';
import { decodeMeshoptGlb } from '../../src/render/tile-decode';
import { cityTilePacket } from '../../tools/city-tile-packet';
import { isBinaryTile } from '../../src/render/tile-binary';
import { tilePacket, triangle, glbOf } from './tile-binary-fixture';
import '../../src/render/babylon-side-effects';

const url = '/okhtyrka/okhtyrka-5_5.glb?v=01';
const bct = '/okhtyrka/okhtyrka-5_5.bct?v=01';
const data = triangle(),
  glb = glbOf(data.json, data.bin),
  packet = tilePacket();
const old = globalThis.fetch,
  storage = globalThis.caches;
afterEach(() => {
  globalThis.fetch = old;
  globalThis.caches = storage;
});
function fixture(sidecar: () => Response = () => new Response(packet)) {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const calls: string[] = [];
  globalThis.caches = undefined as unknown as CacheStorage;
  globalThis.fetch = (async (p: string) => {
    calls.push(p);
    return p === bct ? sidecar() : new Response(glb);
  }) as unknown as typeof fetch;
  const worker: boolean[] = [];
  const parsed: string[] = [];
  const deps: LoadWorldDeps = {
    binaryTiles: true,
    decodeTile: async (bytes, binary) => {
      worker.push(!!binary);
      return decodeMeshoptGlb(
        bytes,
        {
          decodeGltfBuffer() {
            throw Error('uncompressed fixture');
          },
        },
        binary,
      );
    },
    importMeshes: (async (src: string | Uint8Array<ArrayBuffer>) => {
      if (typeof src === 'string') parsed.push(src);
      else {
        expect(isBinaryTile(src.buffer)).toBe(false);
        parsed.push('bytes');
      }
      return { meshes: [new Mesh('glb', scene)] };
    }) as never,
  };
  return {
    scene,
    deps,
    worker,
    calls,
    parsed,
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}
describe('static packet at the world boundary', () => {
  test('the adapter emits a valid, deterministic packet and leaves unsupported models alone', async () => {
    expect(await cityTilePacket(glb)).toEqual(packet);
    const { json, bin } = triangle();
    json.nodes![0]!.rotation = [0, 0, 0, 1];
    await expect(cityTilePacket(glbOf(json, bin))).rejects.toThrow('Unsupported');
    await expect(cityTilePacket(packet)).rejects.toThrow('Expected a GLB');
  });

  test('a versioned BCT1 is used directly without requesting or parsing a GLB', async () => {
    const f = fixture();
    try {
      const fractions: number[] = [];
      const result = await importChunk(
        f.scene,
        url,
        glb.byteLength,
        p => fractions.push(p),
        f.deps,
        packet.byteLength,
      );
      expect(result.meshes.map(m => m.name)).toEqual(['__root__', 'wall-a', 'wall-b']);
      expect(result.materials.length).toBe(1);
      expect(f.calls).toEqual([bct]);
      expect(f.worker).toEqual([]);
      expect(f.parsed).toEqual([]);
      expect(fractions).toEqual([1]);
    } finally {
      f.dispose();
    }
  });
  test('current city GLB works through the worker without speculative sidecar requests', async () => {
    const f = fixture();
    try {
      const chunk = await importChunk(f.scene, url, null, () => {}, f.deps);
      expect(chunk.meshes.map(m => m.name)).toEqual(['__root__', 'wall-a', 'wall-b']);
      expect(f.worker).toEqual([true]);
      expect(f.calls).toEqual([url]);
      expect(f.parsed).toEqual([]);
    } finally {
      f.dispose();
    }
  });
  test('each bad optional file falls back once to typed GLB bytes', async () => {
    for (const body of [
      () => new Response(null, { status: 404 }),
      () => new Response(glb),
      () => new Response(new Uint8Array(packet.byteLength)),
    ]) {
      const f = fixture(body);
      try {
        const result = await importChunk(f.scene, url, 20, () => {}, f.deps, packet.byteLength);
        expect(result.meshes[0]!.name).toBe('glb');
        expect(f.calls).toEqual([bct, url]);
        expect(f.worker).toEqual([false]);
        expect(f.parsed).toEqual(['bytes']);
        expect(f.scene.meshes.length).toBe(1);
      } finally {
        f.dispose();
      }
    }
  });
  test('the fast path is off by default and cannot capture lab, plain models, heroes or left-handed scenes', async () => {
    const f = fixture();
    try {
      const run = (name: string, deps = f.deps) =>
        importChunk(f.scene, name, 42, () => {}, deps, packet.byteLength);
      await run(url, { ...f.deps, binaryTiles: false });
      const others = ['/world/model.glb', '/lab/model.glb', '/okhtyrka/heroes/1.glb'];
      for (const name of others) await run(name);
      f.scene.useRightHandedSystem = false;
      await run(url);
      expect(f.calls).toEqual([url, ...others, url]);
      expect(f.worker).toEqual([false, false, false, false, false]);
      expect(f.parsed.length).toBe(5);
    } finally {
      f.dispose();
    }
  });
  test('a malformed output after transfer falls back to the original model', async () => {
    const f = fixture();
    try {
      f.deps.decodeTile = async () => packet.slice(0, 36);
      const out = await importChunk(f.scene, url, 40, () => {}, f.deps);
      expect(out.meshes.length).toBe(1);
      expect(f.parsed).toEqual([url]);
    } finally {
      f.dispose();
    }
  });
  test('only the returned meshes contribute materials during a concurrent load', async () => {
    const f = fixture();
    try {
      f.deps.importMeshes = (async () => {
        new PBRMaterial('concurrent hero', f.scene);
        const m = new Mesh('returned', f.scene);
        m.material = new PBRMaterial('owned', f.scene);
        return { meshes: [m] };
      }) as never;
      const result = await importChunk(f.scene, url, null, () => {}, {
        ...f.deps,
        binaryTiles: false,
      });
      expect(result.materials.map(m => m.name)).toEqual(['owned']);
    } finally {
      f.dispose();
    }
  });
});

function stagedFixture(reply: ArrayBuffer, sidecar?: () => Response) {
  const f = fixture(sidecar);
  f.deps.binaryTiles = false;
  f.deps.workerBinaryTiles = true;
  const sources: unknown[][] = [];
  f.deps.decodeTile!.loadSource = async (...args) => {
    sources.push(args);
    return reply;
  };
  const staged = (size?: number, report = (_p: number) => {}) =>
    importChunk(f.scene, url, glb.byteLength, report, f.deps, size, 'staged');
  return { ...f, sources, staged };
}

test('worker URL packet creates direct meshes without page fetch or loader', async () => {
  const f = stagedFixture(packet);
  try {
    const chunk = await f.staged();
    expect(chunk.meshes.map(m => m.name)).toEqual(['__root__', 'wall-a', 'wall-b']);
    expect(f.sources).toEqual([[url, glb.byteLength, true]]);
    expect(f.calls).toEqual([]);
    expect(f.parsed).toEqual([]);
  } finally {
    f.dispose();
  }
});

test('unsupported worker geometry passes the returned GLB to glTF without copying', async () => {
  const f = stagedFixture(glb);
  try {
    let input: unknown;
    f.deps.importMeshes = (async (src: unknown) => {
      input = src;
      return { meshes: [] };
    }) as never;
    await f.staged();
    expect((input as Uint8Array).buffer).toBe(glb);
    expect(f.sources).toEqual([[url, glb.byteLength, true]]);
    expect(f.calls).toEqual([]);
  } finally {
    f.dispose();
  }
});

function damagedGlb(offset: number, value: number) {
  const copy = glb.slice(0);
  new DataView(copy).setUint32(offset, value, true);
  return copy;
}

for (const [damage, original] of [
  ...[2, 8, 36, packet.byteLength - 1].map(
    n => ['packet length ' + n, packet.slice(0, n)] as const,
  ),
  ['GLB magic only', glb.slice(0, 4)],
  ['wrong version', damagedGlb(4, 1)],
  ['wrong declared length', damagedGlb(8, glb.byteLength + 4)],
  ['missing JSON', damagedGlb(16, 0)],
  ['empty JSON', damagedGlb(12, 0)],
  ['oversized JSON', damagedGlb(12, glb.byteLength)],
  ['oversized BIN', damagedGlb(20 + new DataView(glb).getUint32(12, true), glb.byteLength)],
] as const)
  test('damaged transferred reply falls back once for ' + damage, async () => {
    const f = stagedFixture(structuredClone(original, { transfer: [original] }));
    try {
      await f.staged();
      expect(f.calls).toEqual([url]);
      expect(f.worker).toEqual([false]);
      expect(f.sources).toEqual([[url, glb.byteLength, true]]);
      expect(f.parsed).toEqual(['bytes']);
      expect(f.scene.meshes.map(m => m.name)).toEqual(['glb']);
    } finally {
      f.dispose();
    }
  });

for (const valid of [true, false])
  test('sidecar takes precedence, valid=' + valid, async () => {
    const f = stagedFixture(packet, () => new Response(valid ? packet : glb));
    try {
      await f.staged(packet.byteLength);
      expect(f.sources).toEqual([]);
      expect(f.calls).toEqual(valid ? [bct] : [bct, url]);
      expect(f.worker).toEqual(valid ? [] : [false]);
    } finally {
      f.dispose();
    }
  });

for (const size of [undefined, packet.byteLength])
  test('progress failure leaves no direct resources, sidecar size=' + size, async () => {
    const f = stagedFixture(packet);
    try {
      const error = Error('progress');
      await expect(
        f.staged(size, () => {
          throw error;
        }),
      ).rejects.toBe(error);
      expect(f.scene.meshes).toHaveLength(0);
      expect(f.scene.materials).toHaveLength(0);
      expect(f.calls).toEqual(size ? [bct] : []);
    } finally {
      f.dispose();
    }
  });
