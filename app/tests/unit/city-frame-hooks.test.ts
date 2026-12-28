import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { Observable } from '@babylonjs/core/Misc/observable';
import type { Scene } from '@babylonjs/core/scene';
import { cityTracePlugin, createCityTrace } from '../../tools/city-frame-trace';

function attach(trace: ReturnType<typeof createCityTrace>) {
  const signals = {
    onBeforeDrawPhaseObservable: new Observable<void>(),
    onAfterDrawPhaseObservable: new Observable<void>(),
    onBeforeRenderTargetsRenderObservable: new Observable<void>(),
    onAfterRenderTargetsRenderObservable: new Observable<void>(),
    onEnvironmentTextureChangedObservable: new Observable<null>(),
  };
  const camera = {};
  trace.attach({
    ...signals,
    activeCamera: camera,
    getEngine: () => ({ getColorWrite: () => true }),
  } as unknown as Scene);
  trace.beforeRender(camera as Scene['activeCamera']);
  return signals;
}

describe('benchmark transform', () => {
  const checkout = new URL('../../src/', import.meta.url);
  const transpile = new Bun.Transpiler({ loader: 'ts' });

  function instrument(path: string, plugin = cityTracePlugin(), source?: string) {
    const file = new URL(path, checkout);
    const transform = plugin.transform as (code: string, path: string) => string;
    return transform(source ?? readFileSync(file, 'utf8'), file.pathname);
  }

  test('all required hooks are unique and their emitted code parses', () => {
    const plugin = cityTracePlugin();
    for (const path of [
      'app/debug-api.ts',
      'app/frame.ts',
      'app/streaming.ts',
      'app/city-streamer.ts',
      'app/city-tile.ts',
      'app/city-surfaces.ts',
      'render/world-tile.ts',
      'render/tile-budget.ts',
      'render/tile-client.ts',
      'render/tile-render.ts',
      'render/world.ts',
      'render/world-materials.ts',
      'render/world-import.ts',
      'render/outdoor-batches.ts',
      'render/warmup.ts',
      'render/street-probe.ts',
    ]) {
      const result = instrument(path, plugin);
      expect(result).toBeString();
      expect(() => transpile.transformSync(result)).not.toThrow();
    }
    const buildEnd = plugin.buildEnd as (error?: Error) => void;
    buildEnd();
  });

  test('surface spans own staging and report the accepted path after validation', async () => {
    const path = 'app/city-surfaces.ts';
    const code = instrument(path);
    expect(code).toBeString();
    expect(code.split('return { ground, water, field };')).toHaveLength(2);
    const bench = createCityTrace();
    bench.start();
    const trace = bench.begin('a', 'near');
    const owned = () => expect(bench.current).toBe(trace);
    const stage = new Function(
      'bench',
      'matchTileSurfaces',
      'waterTrianglesFromMeshes',
      'buildWaterTile',
      transpile.transformSync(`
        ${code.slice(code.indexOf('function stageGround')).replace(/^export /gm, '')}
        return stageCitySurfaces;
      `),
    )(
      bench,
      (plan: unknown) => {
        owned();
        return plan;
      },
      owned,
      () => null,
    );
    const budget = {
      trace,
      async checkpoint() {
        expect(bench.current).toBeUndefined();
      },
      charge: (x: unknown, work: (item: unknown) => unknown) => work(x),
    };
    const index = {
      captureTile: owned,
      stagePreparedTile(_id: string, layer: unknown) {
        owned();
        if (layer === 'bad') throw new TypeError();
        return () => {};
      },
      stageTile: owned,
    };
    await stage('a', [], { ground: null, water: 'bad' }, index, () => index, budget);
    await stage('a', [], { ground: 'bad', water: null }, index, () => index, budget);
    await stage('a', [], {}, index, () => null, budget);
    expect(bench.current).toBeUndefined();
    expect(bench.events.slice(1)).toEqual(
      [
        ['prepared', 'live'],
        ['live', 'prepared'],
        ['live', 'absent'],
      ].flatMap(([ground, water]) =>
        Object.entries({ surfaceMatch: undefined, ground, water }).map(([name, type]) =>
          expect.objectContaining({ tile: trace!.tile, clock: 'sync', name, type }),
        ),
      ),
    );
    bench.stop();
  });

  test('rejects missing or ambiguous BCT1 return markers', () => {
    const path = 'render/tile-render.ts';
    const source = readFileSync(new URL(path, checkout), 'utf8');
    for (const changed of [
      source.replace('materials: prepared.length', 'materials: 0'),
      source + source,
    ]) {
      expect(() => instrument(path, cityTracePlugin(), changed)).toThrow(path);
    }
  });

  test('BCT1 counts only groups bound after validation', async () => {
    const path = 'render/tile-render.ts';
    const render = instrument(path);
    const code = instrument('render/world-import.ts');
    const bench = createCityTrace();
    const run = new Function(
      'bench',
      transpile.transformSync(`
      const readBinaryTile = () => [{values:[],material:'house_path'}, {values:[],material:'bridge_wall'}];
      const cityArt = scene => scene.art, citySurface = name => name === 'house_path';
      const validPreparedBatches = (_, batches) => batches.every(b => b.rows.length === 2);
      const bindPreparedBatch = (_, batch, part, meshes, prepared) => {
        meshes.push({}); prepared.push({});
      };
      const Mesh = class {}, PBRMaterial = class {}, Material = {};
      const Quaternion = {Identity() {}}, Vector3 = {FromArray() {}};
      const buildNewMaterials = (_, fn) => fn(), applySurface = () => {}, bindGeometry = () => {};
      const atlasUrlResolver = () => {}, applyOverlayDepth = () => {}, shareAtlasTextures = () => {};
      ${render.slice(render.indexOf('function preparedRows')).replaceAll('export ', '')}
      ${code
        .slice(code.indexOf('async function direct'), code.indexOf('function newMaterials'))
        .replace("const { importBinaryTile } = await import('./tile-render');", '')}
      return async (trace, batches, art = false) => {
        const engine = { getCaps: () => ({ uintIndices: true }) };
        const scene = { useRightHandedSystem:true, art, getEngine: () => engine };
        const url = 'tile', input = new Uint8Array();
        const workerBinary = true, asset = {workerPacket:true};
        const decode = {takePrepared: () => batches && {batches}};
        ${code.slice(code.indexOf('const prepared ='), code.indexOf('\n      } catch (error) {', code.indexOf('const prepared =')))}
      };
    `),
    )(bench);
    bench.start();
    const groups = [{ rows: [0, 1] }];
    await run(bench.begin('a', 'near'), groups);
    await run(bench.begin('b', 'near'), [{ rows: [0] }]);
    await run(bench.begin('c', 'near'), undefined);
    await run(bench.begin('d', 'near'), groups, true);
    expect(bench.events.filter(e => e.name === 'importer')).toEqual(
      [1, 0, 0, 0].map((boundBatches, i) =>
        expect.objectContaining({ tile: i + 1, type: 'bct1', boundBatches }),
      ),
    );
    bench.stop();
  });

  test('worker source marks decoded once and times byte decode only on fallback', async () => {
    const code = instrument('render/world-import.ts');
    const events: string[] = [];
    const timing = {
      rawBytes: 2,
      replyBytes: 2,
      preparedBytes: 80,
      preparedSurfaceBytes: 48,
      preparedBatches: 1,
    };
    const record = (_trace: unknown, name: string, detail: unknown) => {
      if (name === 'decoded' && !events.includes('workerDecode'))
        expect(detail).toMatchObject(timing);
      events.push(name);
    };
    const load = new Function(
      'bench',
      'resolveCachedBlob',
      'HttpError',
      transpile.transformSync(`
      ${code.slice(code.indexOf('async function modelSource'), code.indexOf('function applyOverlayDepth'))}
      return modelSource;
    `),
    )({ wall: record, mark: record }, async () => new Blob(['fallback']), class extends Error {});
    const decode = Object.assign(async (bytes: ArrayBuffer) => bytes, {
      async loadSource() {
        const now = performance.now();
        return Object.assign(new ArrayBuffer(2), {
          __cityTiming: {
            ...timing,
            offset: 0,
            start: now,
            received: now,
            transform: now,
            end: now,
          },
        });
      },
    });
    const run = () => load('/okhtyrka/region-1_2.glb', 2, () => {}, decode, false, true, {});
    await run();
    expect(events).toEqual(['workerSource', 'workerReceive', 'workerTransform', 'decoded']);
    events.length = 0;
    decode.loadSource = async () => {
      throw Error('post failed');
    };
    await run();
    expect(events).toEqual(['workerSource', 'workerDecode', 'decoded']);
  });

  test('staged publication watches only survivors and distinguishes terminal outcomes', async () => {
    const code = instrument('render/world.ts');
    const bench = createCityTrace();
    const scene = attach(bench);
    const draw = new Observable<void>();
    const survivor = {
      getTotalVertices: () => 3,
      onBeforeDrawObservable: draw,
      isDisposed: () => false,
    };
    const load = new Function(
      'bench',
      'survivor',
      'importTile',
      transpile.transformSync(`
      const scene = {}, world = { chunkMeshes: new Map(), chunkVariants: new Map(), pendingChunks: [], registerChunkMeshes() {} };
      const revisionEpoch = 0, chunkInfo = new Map([['a', {}]]);
      const classify = () => ({staticMeshes: [survivor], outdoor: []});
      const stageTile = () => ({tile: {}, prepare: async (_,options) => options.publish,
        reveal: () => { if (!survivor.onBeforeDrawObservable.hasObservers()) throw Error('not watched'); },
        discard() {}});
      const integrate = () => {}, forgetMaterials = () => {}, freezeOne = () => {}, onProblem = () => {};
      ${code.slice(code.indexOf('world.loadCityChunk ='), code.indexOf('const revisionHost:'))}
      return world.loadCityChunk;
    `),
    )(bench, survivor, async (_info: unknown, _far: boolean, owner: unknown) => {
      expect(owner).toBe(bench.pending.get('a'));
      expect(bench.current).toBeUndefined();
      if (fail) throw Error('loader failed');
      return {};
    });
    let fail = false;
    bench.start();
    async function attempt(id: string, current = true, publish = () => {}) {
      const trace = bench.begin(id, 'near', 'far');
      await load(id, 'near', {
        budget: { trace, checkpoint() {}, charge: (x: unknown, fn: Function) => fn(x) },
        isCurrent: () => current,
        publish,
      });
      expect(bench.pending.size).toBe(0);
    }
    await attempt('missing');
    await attempt('a', false);
    fail = true;
    await attempt('a');
    fail = false;
    await attempt('a', true, () => {
      throw Error('index failed');
    });
    await attempt('a');
    scene.onBeforeDrawPhaseObservable.notifyObservers();
    draw.notifyObservers();
    expect(
      bench.events
        .map(e => e.name)
        .filter(n =>
          ['noTile', 'superseded', 'importError', 'error', 'published', 'ready'].includes(n),
        ),
    ).toEqual(['noTile', 'superseded', 'importError', 'error', 'published', 'ready']);
    expect(bench.events.at(-1)?.name).toBe('firstDraw');
    bench.stop();
  });

  test('a real budget checkpoint records wall time without owning intervening work', async () => {
    const code = instrument('render/tile-budget.ts');
    const bench = createCityTrace();
    const Budget = new Function(
      'bench',
      transpile.transformSync(`
      const TILE_FRAME_BUDGET_MS = 4;
      ${code.slice(code.indexOf('class TileBudget'), code.indexOf('export async function runBudgeted'))}
      return TileBudget;
    `),
    )(bench);
    bench.start();
    const budget = new Budget({ getFrameId: () => 1 }, () => 2, {
      nextFrame: () => Promise.resolve(),
    });
    budget.trace = bench.begin('a', 'near');
    const wait = budget.checkpoint(true);
    expect(bench.current).toBeUndefined();
    expect(bench.events).toHaveLength(1);
    await wait;
    expect(bench.events.at(-1)).toMatchObject({ id: 'a', clock: 'wall', name: 'frameYield' });
    bench.stop();
  });

  test('hidden warmup attributes an indivisible scan and drops ownership while awaiting compilation', async () => {
    const code = instrument('render/warmup.ts');
    const bench = createCityTrace();
    const warm = new Function(
      'bench',
      'runBudgeted',
      transpile.transformSync(`
      ${code.slice(code.indexOf('function compileWithTimeout'), code.indexOf('export async function warmupMaterials('))}
      const MAX_PER_SLICE = 2;
      ${code.slice(code.indexOf('async function warmHidden'))}
      return warmHidden;
    `),
    )(bench, async (items: unknown[], work: (item: unknown) => void) => items.forEach(work));
    bench.start();
    const trace = bench.begin('tile', 'near');
    const budget = {
      trace,
      checkpoint() {},
      charge: (x: unknown, work: (item: unknown) => unknown) => work(x),
    };
    let launches = 0;
    const asyncOwners: unknown[] = [];
    const material = {
      forceCompilationAsync() {
        launches++;
        expect(bench.current).toBe(trace);
        return Promise.resolve().then(() => {
          asyncOwners.push(bench.current);
        });
      },
    };
    const mesh = {
      material,
      isDisposed: () => false,
      isVerticesDataPresent: () => false,
      isReady() {
        expect(bench.current).toBe(trace);
        const start = performance.now();
        while (performance.now() - start <= 2.1) {
          /* one unsplittable callback */
        }
        return false;
      },
    };
    await warm({ getFrameId: () => 1 }, [mesh], budget, 100);
    expect(launches).toBe(1);
    expect(asyncOwners).toEqual([undefined]);
    expect(bench.events.map(e => e.name)).toEqual([
      'request',
      'warmupScan',
      'warmupReady',
      'compileStart',
    ]);
    expect(bench.events[1]!.end! - bench.events[1]!.start).toBeGreaterThan(2);
    expect(bench.current).toBeUndefined();
    bench.stop();
  });

  test('delayed freezes keep the registering tile through retries but never cross laps', () => {
    const code = instrument('render/world.ts');
    // Run the transformed production callbacks with only the surrounding scene stubbed.
    const materials = instrument('render/world-materials.ts');
    const factory = materials
      .slice(materials.indexOf('const TEXTURE_SLOTS'))
      .replace('export function createWorldMaterials', 'function createWorldMaterials');
    const registration = code.slice(
      code.indexOf('world.registerChunkMeshes ='),
      code.indexOf('const failures ='),
    );
    const bench = createCityTrace();
    const after = new Observable<void>();
    const register = new Function(
      'bench',
      'scene',
      transpile.transformSync(`
      ${factory}
      const { adopt, forgetMaterials } = createWorldMaterials(scene, new Set());
      const world = { chunkMeshes: new Map() }, chunkMaterials = new Map();
      ${registration}
      return world.registerChunkMeshes;
    `),
    )(bench, {
      materials: [],
      onMaterialRemovedObservable: new Observable(),
      onAfterRenderObservable: after,
    });
    let freezes = 0;
    const schedule = (id: string) => {
      const bind = new Observable<unknown>();
      const material = {
        onBindObservable: bind,
        getClassName: () => 'StandardMaterial',
        getBindedMeshes: (): unknown[] => [mesh],
        freeze: () => freezes++,
      };
      const mesh = { material, isDisposed: () => false };
      register(id, [mesh]);
      return (disposed = false) => {
        bind.notifyObservers({ material, isDisposed: () => disposed });
        after.notifyObservers();
      };
    };
    bench.start();
    const tile = bench.begin('a', 'near');
    const draw = schedule('a');
    const late = schedule('a');
    bench.finish(tile, true);
    const unrelated = schedule('other');
    const next = bench.begin('a', 'far');
    bench.span(next, 'mergeSlice', () => {
      draw(true);
      unrelated();
      draw();
    });
    expect(freezes).toBe(2);
    expect(bench.events.filter(e => e.name === 'freezeFinal')).toEqual([
      expect.objectContaining({ ...tile, type: 'StandardMaterial', clock: 'sync' }),
    ]);
    bench.stop();
    bench.start();
    bench.begin('a', 'near');
    late();
    expect(freezes).toBe(3);
    expect(bench.events.map(e => e.name)).toEqual(['request']);
    bench.stop();
  });

  test('fails if a required marker vanishes or becomes ambiguous', () => {
    const marker = 'window.__bell = debug;';
    const transform = (source: string) => instrument('app/debug-api.ts', cityTracePlugin(), source);
    expect(() => transform('')).toThrow(marker);
    expect(() => transform(`${marker}\n${marker}`)).toThrow(marker);
  });
});
