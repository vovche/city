import { runBudgeted, TileBudget } from '../../src/render/tile-budget';
import { afterAll, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import {
  CityStreamer,
  SLOW_FRAME_MS,
  TIGHT_FRAME_MS,
  type CityStreamerOptions,
} from '../../src/app/city-streamer';
import { DEFAULT_TUNING, type TileInfo } from '../../src/app/stream-policy';
import { warmupMaterialsIncremental } from '../../src/render/warmup';

// A real Babylon engine/scene, stub materials: the warmup path touches only `mesh.material`,
// `isDisposed`, `isEnabled`, vertex-data presence and the compile promise.
const engine = new NullEngine();
const scene = new Scene(engine);
afterAll(() => {
  scene.dispose();
  engine.dispose();
});

interface StubMaterial {
  uniqueId: number;
  forceCompilationAsync(mesh: unknown): Promise<void>;
}

/** Blocks the thread like a driver compile, so the budget check has something to measure. */
function busyWait(ms: number): void {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // spin: real shader compilation is synchronous on the main thread too
  }
}

function stubMaterial(id: number, calls: Map<number, number>, compileMs = 0): StubMaterial {
  return {
    uniqueId: id,
    forceCompilationAsync: async () => {
      calls.set(id, (calls.get(id) ?? 0) + 1);
      busyWait(compileMs);
    },
  };
}

function stubMesh(
  material: StubMaterial,
  options: { color?: boolean; disposed?: boolean; enabled?: boolean } = {},
): AbstractMesh {
  return {
    material,
    isDisposed: () => options.disposed === true,
    isEnabled: () => options.enabled !== false,
    isVerticesDataPresent: (kind: string) => kind === 'color' && options.color === true,
    hasThinInstances: false,
    isVisible: true,
  } as unknown as AbstractMesh;
}

describe('warmupMaterialsIncremental', () => {
  test('compiles one representative per material and attribute signature', async () => {
    const calls = new Map<number, number>();
    const material = stubMaterial(1, calls);
    const meshes = [
      stubMesh(material),
      stubMesh(material), // same signature: collapsed into the first representative
      stubMesh(material, { color: true }), // vertex colours need their own permutation
      stubMesh(stubMaterial(2, calls)),
      stubMesh(stubMaterial(3, calls), { disposed: true }),
      stubMesh(stubMaterial(4, calls), { enabled: false }),
    ];
    const slices: number[] = [];
    const warmed = await warmupMaterialsIncremental(scene, meshes, 1000, async () => {
      slices.push([...calls.values()].reduce((sum, count) => sum + count, 0));
    });

    expect(warmed).toBe(3);
    // Material 1 is compiled twice: plain and vertex-coloured meshes need different permutations.
    expect([...calls.entries()]).toEqual([
      [1, 2],
      [2, 1],
    ]);
    // Three representatives, two per slice: exactly one yield, after the second compile.
    expect(slices).toEqual([2]);
  });

  test('yields after every two cheap representatives and not after the last', async () => {
    const calls = new Map<number, number>();
    const meshes = [0, 1, 2, 3, 4].map(id => stubMesh(stubMaterial(id, calls)));
    const slices: number[] = [];
    const warmed = await warmupMaterialsIncremental(scene, meshes, 1000, async () => {
      slices.push(calls.size);
    });

    expect(warmed).toBe(5);
    expect(calls.size).toBe(5);
    expect(slices).toEqual([2, 4]);
  });

  test('a slow compile spends the budget and yields before the next one', async () => {
    const calls = new Map<number, number>();
    const meshes = [stubMesh(stubMaterial(1, calls, 3)), stubMesh(stubMaterial(2, calls, 3))];
    const slices: number[] = [];
    const warmed = await warmupMaterialsIncremental(scene, meshes, 1, async () => {
      slices.push(calls.size);
    });

    expect(warmed).toBe(2);
    expect(calls.size).toBe(2);
    // Waiting for the second representative would double this frame: the budget yields at one.
    expect(slices).toEqual([1]);
  });

  test('a tile that rendered during a slice skips ready passes, with no extra frame for them', async () => {
    const calls = new Map<number, number>();
    const meshes = [1, 2, 3, 4, 5, 6].map(id => stubMesh(stubMaterial(id, calls)));
    const ready = (i: number, dirty = false) => {
      const mesh = meshes[i]!;
      Object.assign(mesh, {
        subMeshes: [
          {
            effect: { isReady: () => true },
            materialDefines: { isDirty: dirty },
            getMaterial: () => mesh.material,
          },
        ],
      });
    };
    ready(0);
    ready(2, true);
    let yields = 0;
    const warmed = await warmupMaterialsIncremental(scene, meshes, 10000, async () => {
      yields++;
      ready(3);
      ready(4);
    });
    expect([...calls.keys()]).toEqual([2, 3, 6]);
    expect(yields).toBe(1);
    expect(warmed).toBe(3);
  });

  test('a pair of cheap compiles fits in the budget without yielding', async () => {
    const calls = new Map<number, number>();
    const meshes = [stubMesh(stubMaterial(1, calls)), stubMesh(stubMaterial(2, calls))];
    let yields = 0;
    await warmupMaterialsIncremental(scene, meshes, 1000, async () => {
      yields++;
    });
    expect(yields).toBe(0);
  });

  test('no meshes: nothing to compile and no frame is spent', async () => {
    let yields = 0;
    expect(
      await warmupMaterialsIncremental(scene, [], 4, async () => {
        yields++;
      }),
    ).toBe(0);
    expect(yields).toBe(0);
  });
});

const TILES: readonly TileInfo[] = [
  { id: 'a', centre: [0, 0], hasFar: true },
  { id: 'b', centre: [300, 0], hasFar: true },
  { id: 'c', centre: [600, 0], hasFar: true },
];

/** Lets the streamer's async load loop drain its microtasks. */
const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

function makeStreamer(frameMs: () => number): { streamer: CityStreamer; loads: string[] } {
  const loads: string[] = [];
  const options: CityStreamerOptions = {
    tiles: TILES,
    getPosition: () => ({ x: 0, z: 0 }),
    load: async id => {
      loads.push(id);
      return true;
    },
    unload: () => undefined,
    tuning: { ...DEFAULT_TUNING, maxConcurrent: 2 },
    tickMs: 1000,
    yieldFrame: async () => undefined,
    getLastFrameMs: frameMs,
  };
  return { streamer: new CityStreamer(options), loads };
}

describe('CityStreamer frame budget', () => {
  test('a slow frame starts no import; the first healthy frame retries immediately', async () => {
    let frameMs = SLOW_FRAME_MS + 20;
    const { streamer, loads } = makeStreamer(() => frameMs);

    streamer.update(0);
    await settle();
    expect(loads).toEqual([]);
    expect(streamer.stats()).toMatchObject({ loaded: 0, deferred: 0 });

    // The slow tick was not consumed: even a few ms later the import starts.
    frameMs = 16;
    streamer.update(5);
    await settle();
    expect(loads).toEqual(['a', 'b']);
    expect(streamer.stats()).toMatchObject({ loaded: 2, deferred: 1 });
  });

  test('a tight frame starts one import per tick instead of two', async () => {
    const { streamer, loads } = makeStreamer(() => TIGHT_FRAME_MS + 1);
    streamer.update(0);
    await settle();
    expect(loads).toEqual(['a']);
    expect(streamer.stats()).toMatchObject({ loaded: 1, deferred: 2 });
  });

  test('healthy frames still start the configured two imports per tick', async () => {
    const { streamer, loads } = makeStreamer(() => 16);
    streamer.update(0);
    await settle();
    expect(loads).toEqual(['a', 'b']);
    expect(streamer.stats()).toMatchObject({ loaded: 2, deferred: 1 });
  });

  test('without a frame source streaming keeps its old behaviour', async () => {
    const loads: string[] = [];
    const streamer = new CityStreamer({
      tiles: TILES,
      getPosition: () => ({ x: 0, z: 0 }),
      load: async id => {
        loads.push(id);
        return true;
      },
      unload: () => undefined,
      tuning: { ...DEFAULT_TUNING, maxConcurrent: 2 },
      tickMs: 1000,
      yieldFrame: async () => undefined,
    });
    streamer.update(0);
    await settle();
    expect(loads).toEqual(['a', 'b']);
  });
});

test('hidden readiness uses staging residual and limits only real compiles', async () => {
  let time = 0;
  let frame = 0;
  const clock = {
    now: () => time,
    nextFrame: async () => {
      frame++;
    },
  };
  const budget = new TileBudget(scene, () => 2, clock);
  await runBudgeted(
    [1],
    ms => {
      time += ms;
    },
    budget,
  );
  const scans: number[] = [];
  const launches: number[] = [];
  const meshes = Array.from({ length: 10 }, (_, id) => {
    const mesh = stubMesh(
      {
        uniqueId: id,
        forceCompilationAsync: async () => {
          launches.push(frame);
          if (id === 7) throw new Error('failed');
          if (id === 8) return new Promise<void>(() => {});
          time += 2;
        },
      },
      { enabled: false },
    );
    return Object.assign(mesh, {
      isReady: (full?: boolean) => {
        expect(full).toBe(true);
        scans.push(frame);
        if (id === 0) time++;
        return id < 7;
      },
    });
  });
  expect(await warmupMaterialsIncremental(scene, meshes, budget, undefined, 1)).toBe(3);
  expect(scans.slice(0, 10)).toEqual([0, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  expect(launches).toEqual([1, 1, 2]);
  await runBudgeted(
    [0],
    () => {
      expect(frame).toBe(3);
    },
    budget,
  );
  expect(meshes[7]!.isReady(true)).toBe(false);
  expect(meshes[8]!.isReady(true)).toBe(false);
});

test('an expensive readiness recheck defers the compile launch', async () => {
  let time = 0;
  let frame = 0;
  let checks = 0;
  const launches: number[] = [];
  const budget = new TileBudget(scene, () => 4, {
    now: () => time,
    nextFrame: async () => {
      frame++;
    },
  });
  const mesh = stubMesh({
    uniqueId: 1,
    forceCompilationAsync: async () => {
      launches.push(frame);
    },
  });
  mesh.isReady = () => {
    if (++checks === 2) time += 4;
    return false;
  };
  await warmupMaterialsIncremental(scene, [mesh], budget);
  expect(launches).toEqual([1]);
});
