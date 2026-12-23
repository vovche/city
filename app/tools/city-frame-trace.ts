import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import type { TraceEvent } from './city-frame-stats';

export { cityTracePlugin } from './city-frame-hooks';
export {
  attributeFrames,
  frameStats,
  tileFailure,
  type TraceEvent,
  type TraceFrame,
} from './city-frame-stats';

// Keep the first cause in the report. Subsequent recovery failures remain in the trace.
export function importSummary(events: readonly TraceEvent[], tile: number) {
  const typeOf = (name: string) =>
    events.find(event => event.kind === 'tile' && event.tile === tile && event.name === name)
      ?.type ?? null;
  return { importer: typeOf('importer'), fallbackReason: typeOf('fallbackReason') };
}

interface TileTrace {
  tile: number;
  id: string;
  variant: string;
}

type TileAccess = {
  variants: () => Map<string, string> | undefined;
  idle: () => boolean;
  deferred: () => number | null;
  hold: () => Promise<void>;
};

type WorkerTiming = Pick<
  PerformanceResourceTiming,
  | 'name'
  | 'startTime'
  | 'responseEnd'
  | 'duration'
  | 'initiatorType'
  | 'fetchStart'
  | 'responseStart'
  | 'responseStatus'
  | 'transferSize'
  | 'encodedBodySize'
  | 'decodedBodySize'
>;

// This code is imported into the client only by the explicit benchmark build.
export function createCityTrace() {
  const SLOW_CALL_MS = 2;
  let active = false;
  let mainDraw = false;
  let renderingTargets = false;
  let mainCamera: Scene['activeCamera'] = null;
  let sequence = 0;
  let lapStart = 0;
  const events: TraceEvent[] = [];
  const pending = new Map<string, TileTrace>();
  const drawn = new Set<number>();
  const releases = new Map<number, Map<Mesh, () => void>>();
  let restoreGL: (() => void) | undefined;
  let scene: Scene;
  const push = (event: TraceEvent) => {
    if (active) events.push(event);
  };
  const tileEvent = (
    tile: TileTrace | undefined,
    name: string,
    detail: Partial<TraceEvent> = {},
  ) => {
    if (tile && active && tile.tile > lapStart)
      push({ kind: 'tile', name, start: performance.now(), ...tile, ...detail });
  };
  return {
    version: 2,
    lastTileWork: 0,
    events,
    workerResources: [] as WorkerTiming[],
    pending,
    tiles: null as TileAccess | null,
    current: undefined as TileTrace | undefined,
    frame: undefined as ((t: number, renderMs: number) => void) | undefined,
    start(gl?: WebGL2RenderingContext) {
      if (gl) {
        // Observe the native calls only in a measured lap, without patching Babylon.
        // Allocation and initialization only. Routine UBO writes alone can exceed
        // half a million calls per lap and overwhelm the browser's report channel.
        const methods = ['createBuffer', 'bufferData'] as const;
        const restore = methods.map(name => {
          const original = gl[name] as (...args: unknown[]) => unknown;
          const prior = Object.getOwnPropertyDescriptor(gl, name);
          Object.defineProperty(gl, name, {
            configurable: true,
            value: (...args: unknown[]) => {
              const start = performance.now();
              try {
                return original.apply(gl, args);
              } finally {
                push({
                  kind: 'gl',
                  name,
                  start,
                  end: performance.now(),
                  clock: 'sync',
                  ...this.current,
                });
              }
            },
          });
          return () => {
            if (prior) Object.defineProperty(gl, name, prior);
            else Reflect.deleteProperty(gl, name);
          };
        });
        restoreGL = () => restore.forEach(undo => undo());
      }
      lapStart = sequence;
      events.length = 0;
      this.workerResources.length = 0;
      active = true;
    },
    stop() {
      active = false;
      this.frame = undefined;
      restoreGL?.();
      restoreGL = undefined;
      for (const meshes of releases.values()) for (const release of meshes.values()) release();
      releases.clear();
      pending.clear();
      drawn.clear();
    },
    attach(target: Scene) {
      scene = target;
      scene.onBeforeRenderTargetsRenderObservable.add(() => {
        renderingTargets = true;
      });
      scene.onAfterRenderTargetsRenderObservable.add(() => {
        renderingTargets = false;
      });
      scene.onBeforeDrawPhaseObservable.add(() => {
        mainDraw =
          active && !renderingTargets && releases.size > 0 && scene.activeCamera === mainCamera;
      });
      scene.onAfterDrawPhaseObservable.add(() => {
        mainDraw = false;
      });
      scene.onEnvironmentTextureChangedObservable.add(texture =>
        push({
          kind: 'probe',
          name: 'environment',
          start: performance.now(),
          texture: texture?.uniqueId ?? null,
        }),
      );
      const dirty = scene.markAllMaterialsAsDirty;
      scene.markAllMaterialsAsDirty = function (flag, predicate) {
        if (!active) return dirty.call(this, flag, predicate);
        const start = performance.now();
        try {
          return dirty.call(this, flag, predicate);
        } finally {
          push({
            kind: 'probe',
            name: 'globalDirty',
            clock: 'sync',
            start,
            end: performance.now(),
            flag,
            texture: this.environmentTexture?.uniqueId ?? null,
            materials: this.materials.length,
            meshes: this.meshes.length,
          });
        }
      };
    },
    beforeRender(camera: Scene['activeCamera']) {
      mainCamera = camera;
      return this.frame ? performance.now() : 0;
    },
    afterRender(start: number) {
      if (!this.frame) return;
      const now = performance.now();
      this.frame(now, now - start);
    },
    begin(id: string, variant: string, previous?: string) {
      this.lastTileWork = performance.now();
      if (!active) return undefined;
      const tile = { tile: ++sequence, id, variant };
      pending.set(id, tile);
      tileEvent(tile, 'request', { previous });
      return tile;
    },
    finish(
      tile: TileTrace | undefined,
      outcome: boolean | 'superseded' | 'error' | 'importError',
      error?: unknown,
    ) {
      this.lastTileWork = performance.now();
      if (!tile || pending.get(tile.id) !== tile) return;
      const name = typeof outcome === 'boolean' ? (outcome ? 'ready' : 'noTile') : outcome;
      tileEvent(tile, name, error === undefined ? {} : { error: String(error) });
      pending.delete(tile.id);
    },
    mark: tileEvent,
    span<T>(
      tile: TileTrace | undefined,
      name: string,
      fn: () => T,
      type?: string,
      onlySlow = false,
    ): T {
      if (!tile || !active || tile.tile <= lapStart) return fn();
      const start = performance.now();
      const previous = this.current;
      this.current = tile;
      try {
        return fn();
      } finally {
        this.current = previous;
        const end = performance.now();
        if (!onlySlow || end - start > SLOW_CALL_MS)
          tileEvent(tile, name, { start, end, clock: 'sync', type });
      }
    },
    step<T, R>(tile: TileTrace | undefined, name: string, work: (item: T) => R, onlySlow = false) {
      return (item: T) => this.span(tile, name, () => work(item), undefined, onlySlow);
    },
    wall(tile: TileTrace | undefined, name: string, start: number) {
      tileEvent(tile, name, { start, end: performance.now(), clock: 'wall' });
    },
    watch(tile: TileTrace | undefined, meshes: readonly AbstractMesh[]) {
      if (!tile || !active || tile.tile <= lapStart || drawn.has(tile.tile)) return;
      const watched = releases.get(tile.tile) ?? new Map<Mesh, () => void>();
      for (const mesh of meshes as readonly Mesh[]) {
        if (watched.has(mesh) || !('onBeforeDrawObservable' in mesh) || !mesh.getTotalVertices())
          continue;
        const signal = mesh.onBeforeDrawObservable;
        const observer = signal.add(() => {
          if (!mainDraw || renderingTargets || !scene.getEngine().getColorWrite()) return;
          drawn.add(tile.tile);
          tileEvent(tile, 'firstDraw');
          for (const unsubscribe of watched.values()) unsubscribe();
          releases.delete(tile.tile);
        });
        watched.set(mesh, () => signal.remove(observer));
      }
      if (watched.size) releases.set(tile.tile, watched);
    },
    watchCube(cube: RenderTargetTexture) {
      let start: number | undefined;
      let meshes = 0;
      const texture = cube.uniqueId;
      cube.onBeforeBindObservable.add(() => {
        if (!active || !renderingTargets) return;
        start = performance.now();
        meshes = cube.renderList?.length ?? 0;
        push({ kind: 'probe', name: 'cubeBegin', start, texture, meshes });
      });
      cube.onAfterRenderObservable.add(face => {
        if (renderingTargets && start !== undefined)
          push({ kind: 'probe', name: 'cubeFace', start: performance.now(), texture, face });
      });
      cube.onAfterUnbindObservable.add(() => {
        if (!renderingTargets || start === undefined) return;
        push({
          kind: 'probe',
          name: 'cubePass',
          clock: 'sync',
          start,
          end: performance.now(),
          texture,
          meshes,
        });
        start = undefined;
      });
    },
    capture(texture: number, meshes: number) {
      push({ kind: 'probe', name: 'request', start: performance.now(), texture, meshes });
    },
    unload(id: string, variant: string | undefined, start: number) {
      this.lastTileWork = performance.now();
      push({
        kind: 'tile',
        name: 'unload',
        start,
        end: performance.now(),
        clock: 'sync',
        id,
        variant,
      });
    },
  };
}

export const cityTrace = createCityTrace();

declare global {
  interface Window {
    __cityTrace?: ReturnType<typeof createCityTrace>;
  }
}
