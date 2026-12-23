// A one-tile city with real Babylon meshes and a real HUD. Faults are injected at the
// importer, collision preparation and last validation, before publishing the new source.
import { Engine } from '@babylonjs/core/Engines/engine';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { CityStreamer } from '../../src/app/city-streamer';
import { DEFAULT_TUNING } from '../../src/app/stream-policy';
import { connectBake } from '../../src/build/bake-client';
import { createBuildMode } from '../../src/build/build-mode';
import type { Editor } from '../../src/build/editor';
import type { CrossingDynamics } from '../../src/drive/crossing-dynamics';
import { attachLayers } from '../../src/render/layers';
import { loadWorld, type WorldSource } from '../../src/render/world';

export type Fault = 'none' | 'mesh' | 'surface' | 'editor' | 'decoration';

async function start() {
  const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
  // The importer supplies meshes directly. Keep fake URLs out of browser Cache Storage.
  Object.defineProperty(window, 'caches', { value: undefined, configurable: true });
  const engine = new Engine(canvas);
  const scene = new Scene(engine);
  const visibility = attachLayers(scene);
  const worldJson = { spawn: { x: 560, z: 560 }, buildingIds: ['osm/1', 'osm/2'] };
  const source: WorldSource = {
    json: worldJson as unknown as WorldSource['json'],
    hash: '0123456789abcdef',
    spawnChunkId: '4_4',
    glbUrl: '/base.glb',
    chunks: [
      { id: '4_4', glbUrl: '/base.glb', centre: [560, 560], bounds: [100, 100, 1020, 1020] },
    ],
  };
  const mode = await createBuildMode({
    scene,
    canvas,
    visibility,
    worldHash: source.hash,
    world: worldJson,
    driveUrl: '/drive.json',
  });
  let fail: Fault = 'none';
  const world = await loadWorld(
    scene,
    source,
    () => {},
    message => {
      throw Error(message);
    },
    {
      decodeTile: null,
      importMeshes: (async (url: string) => {
        if (fail === 'mesh') throw Error('fault:mesh');
        return { meshes: [MeshBuilder.CreateBox('tile:' + url, {}, scene)] };
      }) as never,
    },
  );
  const streamer = new CityStreamer({
    tiles: [],
    tuning: DEFAULT_TUNING,
    getPosition: () => undefined,
    load: async () => false,
    unload: () => {},
  });
  let tracks: CrossingDynamics | null = null,
    published = 0;
  const editor = () => (window as unknown as { __edit: Editor }).__edit;
  const initial = editor();
  const build = connectBake(mode, {
    world,
    source,
    streamer,
    look: null,
    tourServices: () => ({}),
    prepare() {
      if (fail === 'surface') throw Error('fault:surface');
      if (fail === 'editor') {
        const camera = editor().context.rts;
        const original = camera.setTopAt;
        camera.setTopAt = () => {
          camera.setTopAt = original;
          throw Error('fault:editor');
        };
      }
      return next => {
        ++published;
        tracks?.dispose();
        tracks = next;
        if (fail === 'decoration') throw Error('fault:decoration');
      };
    },
  });
  initial.select(1);
  initial.hideUnderCursor(null);
  initial.select(0);
  initial.setViewMode('blueprint');
  initial.setSlice(24);
  const bakeTest = {
    fault: (fault: Fault) => {
      fail = fault;
    },
    read: () => {
      const e = editor();
      return {
        initial: e === initial,
        published,
        hash: world.hash,
        store: e.store.worldHash,
        meshes: scene.meshes.filter(m => m.name.startsWith('tile:')).map(m => m.name),
        body: document.body.classList.contains('bell-editor'),
        hud: document.querySelectorAll('.bell-edit').length,
        selection: e.selected,
        hidden: [...e.view.hiddenTargets()],
        slice: e.sliceM,
        view: e.viewMode,
        tracks: !!tracks,
        bytes: e.fileText(),
        dirty: e.unsaved,
      };
    },
  };
  Object.assign(window, { bakeTest });
  engine.runRenderLoop(() => {
    build.update(1 / 60);
    scene.render();
    document.body.dataset.ready = '1';
  });
  return bakeTest;
}
declare global {
  interface Window {
    bakeTest: Awaited<ReturnType<typeof start>>;
  }
}
void start();
