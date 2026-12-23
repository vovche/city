// Exercise the actual editor, canvas handlers and responsive HUD without a 3D city download.
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { parseParams } from '../../src/app/params';
import { attachLayers } from '../../src/render/layers';
import { createBuildMode } from '../../src/build/build-mode';

async function start(): Promise<void> {
  const params = parseParams(location.search, location.pathname);
  if (params.mode !== 'build') throw Error('Expected a city builder route');
  const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
  const engine = new Engine(canvas);
  const scene = new Scene(engine);
  const visibility = attachLayers(scene);
  const mode = await createBuildMode({
    scene,
    canvas,
    visibility,
    worldHash: 'local',
    world: { buildingIds: ['osm/1', null] },
    driveUrl: '/drive.json',
  });
  window.addEventListener('resize', () => engine.resize());
  engine.runRenderLoop(() => {
    mode.update(1 / 60);
    scene.render();
    document.body.dataset.ready = '1';
  });
  Object.assign(window, { cityFixture: { api: mode.api, scene } });
}
void start();
