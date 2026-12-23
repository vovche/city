import { describe, expect, test } from 'bun:test';
import type { Page } from 'playwright-core';
import { sumskaLap } from '../../tools/city-sumska';
import { Observable } from '@babylonjs/core/Misc/observable';
import type { Scene } from '@babylonjs/core/scene';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import {
  attributeFrames,
  createCityTrace,
  frameStats,
  tileFailure,
  type TraceEvent,
} from '../../tools/city-frame-trace';

const pose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
const frames = (...timestamps: number[]) => timestamps.map(t => ({ t, pose, renderMs: 1 }));

function attach(trace: ReturnType<typeof createCityTrace>) {
  const signals = {
    onBeforeDrawPhaseObservable: new Observable<void>(),
    onAfterDrawPhaseObservable: new Observable<void>(),
    onBeforeRenderTargetsRenderObservable: new Observable<void>(),
    onAfterRenderTargetsRenderObservable: new Observable<void>(),
    onEnvironmentTextureChangedObservable: new Observable<null>(),
  };
  const camera = {};
  let colorWrite = true;
  trace.attach({
    ...signals,
    activeCamera: camera,
    getEngine: () => ({ getColorWrite: () => colorWrite }),
  } as unknown as Scene);
  trace.beforeRender(camera as Scene['activeCamera']);
  return {
    ...signals,
    color: (enabled: boolean) => {
      colorWrite = enabled;
    },
  };
}

describe('Sumska timing', () => {
  test('uses strict thresholds on raw frame durations', () => {
    expect(frameStats([50, 50.001, 100, 100.001])).toMatchObject({ over50: 3, over100: 1 });
    expect(frameStats([1, 2, 3, 4])).toMatchObject({ p50: 2, p95: 4, p99: 4 });
    expect(frameStats([])).toMatchObject({ count: 0, p99: null, max: null });
  });

  test('assigns a point on the braking boundary once and changes input on the subsequent delta', () => {
    const events: TraceEvent[] = [{ kind: 'tile', name: 'published', start: 40 }];
    const intervals = attributeFrames(frames(0, 40, 60, 80), events, 40, 60);
    expect(intervals.map(frame => frame.phase)).toEqual(['drive', 'brake-stop', 'brake-stop']);
    expect(intervals.map(frame => frame.motion)).toEqual(['driving', 'braking', 'stopped']);
    expect(intervals.map(frame => frame.eventIndices)).toEqual([[0], [], []]);
  });

  test('keeps overlapping tile and reflection work and gives a quiet frame an empty list', () => {
    const events: TraceEvent[] = [
      { kind: 'tile', name: 'releaseOld', start: 60, end: 75, clock: 'sync' },
      { kind: 'tile', name: 'firstDraw', start: 79 },
      { kind: 'probe', name: 'cubePass', start: 74, end: 78, clock: 'sync' },
      { kind: 'tile', name: 'import', start: 10, end: 61, clock: 'wall' },
    ];
    const intervals = attributeFrames(frames(0, 60, 80, 100), events, null, null);
    expect(intervals.map(frame => frame.eventIndices)).toEqual([[3], [0, 1, 2, 3], []]);
    expect(attributeFrames(frames(1), [], null, null)).toEqual([]);
  });
  test('records every six-face pass on the same cubemap', () => {
    const trace = createCityTrace();
    const before = new Observable<RenderTargetTexture>();
    const face = new Observable<number>();
    const after = new Observable<RenderTargetTexture>();
    const cube = {
      uniqueId: 42,
      renderList: [],
      onBeforeBindObservable: before,
      onAfterRenderObservable: face,
      onAfterUnbindObservable: after,
    } as unknown as RenderTargetTexture;
    const scene = attach(trace);
    trace.watchCube(cube);
    trace.start();
    const render = () => {
      before.notifyObservers(cube);
      for (let index = 0; index < 6; index++) face.notifyObservers(index);
      after.notifyObservers(cube);
    };
    render(); // isReadyForRendering emits the same cube observables.
    expect(trace.events).toEqual([]);
    for (let pass = 0; pass < 2; pass++) {
      scene.onBeforeRenderTargetsRenderObservable.notifyObservers();
      render();
      scene.onAfterRenderTargetsRenderObservable.notifyObservers();
    }
    expect(trace.events.filter(event => event.name === 'cubePass')).toHaveLength(2);
    expect(
      trace.events.filter(event => event.name === 'cubeFace').map(event => event.face),
    ).toEqual([0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]);
    expect(trace.events.every(event => event.texture === 42)).toBe(true);
  });
  test('times native buffer calls with sync tile ownership and restores the context', () => {
    const trace = createCityTrace();
    const buffer = {};
    const createBuffer = function (this: unknown) {
      expect(this).toBe(gl);
      return buffer;
    };
    const gl = {
      createBuffer,
      bufferData() {},
      bufferSubData() {},
    } as unknown as WebGL2RenderingContext;
    const dynamicUpdate = gl.bufferSubData;
    trace.start(gl);
    // Hundreds of routine UBO updates per frame must not flood the CDP transfer.
    expect(gl.bufferSubData).toBe(dynamicUpdate);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, new Float32Array(4));
    const tile = trace.begin('tile', 'near');
    trace.span(tile, 'mergeSlice', () => {
      expect(gl.createBuffer()).toBe(buffer);
      gl.bufferData(gl.ARRAY_BUFFER, 16, gl.STATIC_DRAW);
    });
    trace.stop();
    expect(gl.createBuffer).toBe(createBuffer);
    expect(
      trace.events.filter(event => event.kind === 'gl').map(event => [event.name, event.id]),
    ).toEqual([
      ['createBuffer', 'tile'],
      ['bufferData', 'tile'],
    ]);
  });

  test('firstDraw skips target and depth-only draws and releases every mesh observer', () => {
    const trace = createCityTrace();
    const scene = attach(trace);
    trace.start();
    const tile = trace.begin('tile', 'near');
    const draw = new Observable<void>();
    const other = new Observable<void>();
    const mesh = (signal: Observable<void>) =>
      ({ getTotalVertices: () => 3, onBeforeDrawObservable: signal }) as unknown as Mesh;
    trace.watch(tile, [mesh(draw)]);
    trace.watch(tile, [mesh(other)]);
    scene.onBeforeRenderTargetsRenderObservable.notifyObservers();
    draw.notifyObservers();
    scene.onAfterRenderTargetsRenderObservable.notifyObservers();
    scene.onBeforeDrawPhaseObservable.notifyObservers();
    scene.color(false);
    draw.notifyObservers();
    expect(trace.events.map(event => event.name)).toEqual(['request']);
    scene.color(true);
    draw.notifyObservers();
    expect(trace.events.map(event => event.name)).toEqual(['request', 'firstDraw']);
    expect(other.hasObservers()).toBe(false);
  });
});

test('successful tile retry preserves failures but allows supersession', () => {
  const retry = (name: string): TraceEvent[] => [
    { kind: 'tile', name, start: 1, id: 'a', variant: 'near' },
    { kind: 'tile', name: 'ready', start: 2, id: 'a', variant: 'near' },
  ];
  expect(tileFailure(retry('importError'))).toBe('Tile import errors');
  expect(tileFailure(retry('superseded'))).toBeNull();
  expect(tileFailure(retry('error'))).toBe('Tile preparation errors');
});

describe('Sumska lap acceptance', () => {
  const viewport = { width: 1280, height: 720 };
  const empty: TraceEvent = { kind: 'tile', name: 'noTile', start: 1, id: 'a', variant: 'near' };
  const ready = { ...empty, name: 'ready', start: 2 };
  async function invalid(
    events: TraceEvent[] = [],
    end: string[] = [],
    work = {},
    samples = frames(0, 1, 2),
    lap: 'normal' | 'held' = 'normal',
    endPose = pose,
  ) {
    const state = { lost: false, viewport, drawingBuffer: viewport };
    const results = [
      { centres: {} },
      {
        lap,
        changes: [],
        endPose,
        frames: samples,
        brakeAt: 1,
        stoppedAt: 2,
        events,
        reason: 'complete',
        stats: {},
        errors: [],
        shaderErrors: [],
        gl: { before: state, after: state, errorsBefore: [], errorsAfter: [] },
        endWork: { idle: true, pending: [], deferred: 0, ...work },
        nearCoverage: { brake: ['a'], stopped: ['a'], end },
      },
    ];
    const page = { evaluate: async () => results.shift() } as unknown as Page;
    return (await sumskaLap(page, lap, 30, viewport)).invalid;
  }

  test.each([{ speed: NaN }, { x: Infinity }, { z: -Infinity }, { yaw: NaN }, { y: Infinity }])(
    'rejects non-finite poses %j',
    async bad => {
      for (const lap of ['normal', 'held'] as const) {
        for (const index of [1, 3]) {
          const samples = frames(0, 1, 2, 3);
          samples[index]!.pose = { ...pose, ...bad };
          expect(await invalid([], [], {}, samples, lap)).toContain('Non-finite car pose');
        }
      }
    },
  );

  test('rejects a malformed end coverage sample', async () => {
    expect(await invalid([], [], {}, frames(0, 1, 2), 'normal', { ...pose, x: NaN })).toContain(
      'Non-finite car pose',
    );
  });

  test('accepts recovered brake and stop gaps, supersession and matching retries', async () => {
    expect(await invalid()).toEqual([]);
    expect(await invalid([{ ...empty, name: 'superseded' }])).toEqual([]);
    expect(await invalid([empty, ready])).toEqual([]);
  });

  test.each(
    [
      [empty],
      [empty, { ...ready, id: 'b' }],
      [empty, { ...ready, variant: 'far' }],
      [empty, { ...ready, name: 'published' }],
      [ready, { ...empty, start: 3 }],
    ].map(events => ({ events })),
  )('rejects unresolved noTile %j', async ({ events }) => {
    expect(await invalid(events)).toEqual(['Unrecovered tile loads']);
  });

  test('rejects missing final near coverage even with an empty queue', async () => {
    expect(await invalid([], ['a'])).toEqual(['Missing near tiles at end of lap']);
  });

  test.each([{ idle: false }, { pending: [empty] }, { deferred: 1 }])(
    'rejects remaining work %j',
    async work => {
      expect(await invalid([], [], work)).toEqual(['Tile work remained at end of lap']);
    },
  );

  test.each(['normal', 'held'] as const)(
    'bounds stalled %s setup outside page.evaluate',
    async lap => {
      const page = { evaluate: () => new Promise(() => {}) } as unknown as Page;
      const original = globalThis.setTimeout;
      let duration = 0;
      let expire: (() => void) | undefined;
      let result;
      try {
        globalThis.setTimeout = ((callback: () => void, ms: number) => {
          duration = ms;
          expire = callback;
        }) as unknown as typeof setTimeout;
        result = sumskaLap(page, lap, 45, viewport);
      } finally {
        globalThis.setTimeout = original;
      }
      expect(duration).toBeGreaterThan(lap === 'held' ? 90_000 : 45_000);
      expire!();
      await expect(result).rejects.toThrow(/Sumska.*таймаут/);
    },
  );
});
