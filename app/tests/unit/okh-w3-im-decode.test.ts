// OKH-W3-IM: meshopt decoding moves off the main thread. The GLB transform,
// the frame budget and the world integration are tested without a real Worker.
import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import type { WorldJson } from '../../src/app/world-json';
import { decodeMeshoptGlb, usesMeshopt, type MeshoptLike } from '../../src/render/tile-decode';
import { realClock, runBudgeted, TileBudget, type BudgetClock } from '../../src/render/tile-budget';
import { importWorldGlb, loadWorld, type WorldSource } from '../../src/render/world';

function buildGlb(json: object, bin: Uint8Array): ArrayBuffer {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  const binPad = (4 - (bin.length % 4)) % 4;
  const total = 12 + 8 + jsonBytes.length + jsonPad + 8 + bin.length + binPad;
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, total, true);
  v.setUint32(12, jsonBytes.length + jsonPad, true);
  v.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonBytes.length + jsonPad);
  const o = 20 + jsonBytes.length + jsonPad;
  v.setUint32(o, bin.length + binPad, true);
  v.setUint32(o + 4, 0x004e4942, true);
  out.set(bin, o + 8);
  return out.buffer;
}

function parse(glb: ArrayBuffer): { json: Record<string, any>; bin: Uint8Array } {
  const v = new DataView(glb);
  const jl = v.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jl)));
  const bl = v.getUint32(20 + jl, true);
  return { json, bin: new Uint8Array(glb, 28 + jl, bl) };
}

/** "Decoder" that fills the target with the byte `count % 251 + 1` so the output is checkable. */
const fakeDecoder: MeshoptLike = {
  decodeGltfBuffer(target, count) {
    target.fill((count % 251) + 1);
  },
};

function compressedGlb(): ArrayBuffer {
  const json = {
    asset: { version: '2.0' },
    extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
    extensionsRequired: ['EXT_meshopt_compression'],
    buffers: [
      { byteLength: 40 },
      { byteLength: 20, extensions: { EXT_meshopt_compression: { fallback: true } } },
    ],
    bufferViews: [
      {
        buffer: 1,
        byteOffset: 0,
        byteLength: 12,
        byteStride: 4,
        extensions: {
          EXT_meshopt_compression: {
            buffer: 0,
            byteOffset: 0,
            byteLength: 8,
            byteStride: 4,
            count: 3,
            mode: 'ATTRIBUTES',
          },
        },
      },
      { buffer: 0, byteOffset: 8, byteLength: 5 },
    ],
  };
  const bin = new Uint8Array(40).fill(7);
  return buildGlb(json, bin);
}

describe('W3-IM GLB meshopt transform', () => {
  test('decodes compressed views, keeps plain ones, drops the extension', async () => {
    const input = compressedGlb();
    expect(usesMeshopt(input)).toBe(true);
    const out = await decodeMeshoptGlb(input, fakeDecoder);
    const { json, bin } = parse(out);
    expect(usesMeshopt(out)).toBe(false);
    expect(json.extensionsUsed).toEqual(['KHR_mesh_quantization']);
    expect(json.extensionsRequired).toBeUndefined();
    expect(json.buffers).toEqual([{ byteLength: 20 }]);
    expect(json.bufferViews[0]).toEqual({
      buffer: 0,
      byteOffset: 0,
      byteLength: 12,
      byteStride: 4,
    });
    expect(json.bufferViews[1].byteOffset).toBe(12);
    expect(Array.from(bin.subarray(0, 12))).toEqual(new Array(12).fill(4));
    expect(Array.from(bin.subarray(12, 17))).toEqual(new Array(5).fill(7));
  });

  test('a GLB without the extension is returned as is', async () => {
    const plain = buildGlb({ asset: { version: '2.0' } }, new Uint8Array(4));
    expect(await decodeMeshoptGlb(plain, fakeDecoder)).toBe(plain);
  });

  test('meshopt writes into the final GLB allocation', async () => {
    const targets: Uint8Array[] = [];
    const result = await decodeMeshoptGlb(compressedGlb(), {
      decodeGltfBuffer(out) {
        targets.push(out);
        out.fill(23);
      },
    });
    expect(targets).toHaveLength(1);
    expect(targets[0]!.buffer).toBe(result);
    expect(targets[0]!.byteOffset).toBe(parse(result).bin.byteOffset);
  });

  test('out-of-range input and inconsistent decoded lengths fail before entering the codec', async () => {
    for (const fields of [
      { byteOffset: 40 },
      { byteOffset: -1 },
      { count: 4 },
      { count: -3, byteStride: -4 },
    ]) {
      const { json, bin } = parse(compressedGlb());
      Object.assign(json.bufferViews[0].extensions.EXT_meshopt_compression, fields);
      let ran = false;
      await expect(
        decodeMeshoptGlb(buildGlb(json, bin), {
          decodeGltfBuffer() {
            ran = true;
          },
        }),
      ).rejects.toThrow();
      expect(ran).toBe(false);
    }
  });

  test('corrupt data rejects', async () => {
    const bad: MeshoptLike = {
      decodeGltfBuffer() {
        throw new Error('bad stream');
      },
    };
    await expect(decodeMeshoptGlb(compressedGlb(), bad)).rejects.toThrow('bad stream');
  });
});

describe('W3-IM frame budget', () => {
  test('yields to the next frame once the budget is spent, always progressing', async () => {
    let t = 0;
    let frames = 0;
    const clock: BudgetClock = {
      now: () => t,
      nextFrame: async () => {
        frames++;
        t += 16;
      },
    };
    const done: number[] = [];
    const used = await runBudgeted(
      [1, 2, 3, 4, 5, 6],
      n => {
        t += 1.5; // each item costs 1.5 ms; budget 4 ms -> 3 items per frame
        done.push(n);
      },
      4,
      clock,
    );
    expect(done).toEqual([1, 2, 3, 4, 5, 6]);
    expect(frames).toBe(2);
    expect(used).toBe(3);
    // an item larger than the whole budget still completes, one per frame
    let calls = 0;
    await runBudgeted(
      [1, 2],
      () => {
        t += 10;
        calls++;
      },
      4,
      clock,
    );
    expect(calls).toBe(2);
  });
});

describe('W3-IM world integration', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  afterAll(() => {
    scene.dispose();
    engine.dispose();
  });
  const json = { spawn: { x: 0, z: 0 }, render: { chunks: [] } } as unknown as WorldJson;
  const dataUrl = (text: string): string =>
    `data:application/octet-stream;base64,${Buffer.from(text).toString('base64')}`;

  function setup(decodeTile: ((glb: ArrayBuffer) => Promise<ArrayBuffer>) | null) {
    const seen: (string | Uint8Array)[] = [];
    const bodies: string[] = [];
    const importMeshes = (async (url: string | Uint8Array) => {
      seen.push(url);
      bodies.push(
        typeof url === 'string' ? await (await fetch(url)).text() : new TextDecoder().decode(url),
      );
      return { meshes: [MeshBuilder.CreateBox(`static/outdoor/${seen.length}`, {}, scene)] };
    }) as never;
    const source: WorldSource = {
      glbUrl: dataUrl('first'),
      json,
      hash: null,
      chunks: [{ id: 'a', glbUrl: dataUrl('tile-a'), centre: [0, 0] }],
    };
    return { seen, bodies, importMeshes, source, decodeTile };
  }

  test('the loader parses the worker output, not the raw tile', async () => {
    const calls: string[] = [];
    const transfers: ArrayBuffer[] = [];
    const decodeTile = async (glb: ArrayBuffer): Promise<ArrayBuffer> => {
      calls.push(new TextDecoder().decode(glb));
      const decoded = new TextEncoder().encode('decoded').buffer as ArrayBuffer;
      transfers.push(decoded);
      return decoded;
    };
    const t = setup(decodeTile);
    const world = await loadWorld(
      scene,
      t.source,
      () => {},
      () => {},
      {
        importMeshes: t.importMeshes,
        decodeTile,
      },
    );
    await world.loadChunk('a', 'near');
    expect(calls).toEqual(['first', 'tile-a']);
    expect(t.bodies).toEqual(['decoded', 'decoded']);
    for (const [i, src] of t.seen.entries()) {
      expect(src).toBeInstanceOf(Uint8Array);
      expect((src as Uint8Array).buffer).toBe(transfers[i]!);
    }
  });

  test('a cached transfer survives a worker crash without any second fetch', async () => {
    const url = 'https://city.test/world/model.glb?v=one';
    const originalCaches = globalThis.caches;
    const originalFetch = globalThis.fetch;
    const reads: string[] = [];
    let calls = 0;
    globalThis.caches = {
      open: async () => ({
        match: async (key: string) => {
          reads.push(key);
          return new Response('model GLB');
        },
      }),
    } as unknown as CacheStorage;
    globalThis.fetch = (async () => {
      calls++;
      throw Error('unexpected fetch');
    }) as unknown as typeof fetch;
    try {
      const t = setup(async buffer => {
        structuredClone(buffer, { transfer: [buffer] });
        throw Error('worker died');
      });
      await importWorldGlb(scene, url, 10, {
        importMeshes: t.importMeshes,
        decodeTile: t.decodeTile,
      });
      expect(reads).toEqual([url]);
      expect(calls).toBe(0);
      expect(t.bodies).toEqual(['model GLB']);
    } finally {
      globalThis.caches = originalCaches;
      globalThis.fetch = originalFetch;
    }
  });

  test('a failing worker falls back to the raw tile and the import still succeeds', async () => {
    const t = setup(async () => {
      throw new Error('worker down');
    });
    const problems: string[] = [];
    const world = await loadWorld(
      scene,
      t.source,
      () => {},
      m => problems.push(m),
      {
        importMeshes: t.importMeshes,
        decodeTile: t.decodeTile,
      },
    );
    const added = await world.loadChunk('a', 'near');
    expect(added?.id).toBe('a');
    expect(t.bodies).toEqual(['first', 'tile-a']);
    expect(problems).toEqual([]);
  });
});

test('tile stages share CPU across microtasks, excluding idle time and resetting on render', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    let time = 0;
    let frame = 0;
    scene.getFrameId = () => frame;
    const clock = {
      now: () => time,
      nextFrame: async () => {
        frame++;
        time += 16;
      },
    };
    const frames: number[] = [];
    const work = (ms: number) => {
      frames.push(frame);
      time += ms;
    };
    const budget = new TileBudget(scene, () => 8, clock);
    const stage = (items: number[]) => runBudgeted(items, work, budget);
    await stage([3]);
    await Promise.resolve();
    time += 50;
    await stage([1, 1, 1, 2]);
    await stage([12]);
    await stage([3]);
    frame++;
    await stage([1, 1]);
    expect(frames).toEqual([0, 0, 1, 1, 1, 2, 3, 4, 4]);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

test('explicit tile yields wait for render, recover when paused and cancel on disposal', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const budget = new TileBudget(scene);
    let resumed = false;
    const wait = budget.checkpoint(true)!.then(() => {
      resumed = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(resumed).toBe(false);
    scene.onAfterRenderObservable.notifyObservers(scene);
    await wait;
    expect(resumed).toBe(true);
    await budget.checkpoint(true);
    const pending = budget.checkpoint(true)!;
    scene.dispose();
    await expect(pending).rejects.toThrow('disposed');
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

for (const failed of [false, true]) {
  test(`first charge after import spends the new frame allowance (failed=${failed})`, async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.activeCamera = new FreeCamera('camera', Vector3.Zero(), scene);
    let time = 0;
    const clock = spyOn(realClock, 'now').mockImplementation(() => time);
    try {
      let allowance = 4;
      const budget = new TileBudget(scene, () => allowance);
      scene.render();
      await Promise.resolve();
      allowance = 2;
      const charge = () =>
        budget.charge(2, ms => {
          time += ms;
          if (failed) throw new Error('stage failed');
        });
      if (failed) expect(charge).toThrow('stage failed');
      else charge();
      const wait = budget.checkpoint();
      expect(wait).toBeInstanceOf(Promise);
      let resumed = false;
      const done = wait!.then(() => {
        resumed = true;
      });
      await Promise.resolve();
      await Promise.resolve();
      expect(resumed).toBe(false);
      scene.render();
      await done;
      expect(resumed).toBe(true);
      expect(budget.checkpoint()).toBeUndefined();
    } finally {
      clock.mockRestore();
      engine.dispose();
    }
  });
}
