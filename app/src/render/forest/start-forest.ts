// Loads the forest behind the running game: plants, models, pictures; it joins when all is there.
import type { Scene } from '@babylonjs/core/scene';
import type { TreeTops } from '../city/water/tree-tops';
import type { CityRenderer } from '../city/city-renderer';
import { getHeightfieldState } from '../city-heightfield';
import { FRAME } from '../light/frame-block';
import type { Quality } from '../quality-levels';
import { addCrownsToLight, bakePlantLight } from './far-light';
import { createFarPass, uploadPlants } from './far-pass';
import { takeFarPictures } from './far-pictures';
import { loadForest, loadTrees } from './forest-client';
import { createForest, type Forest } from './forest-layer';
import type { ForestRequest } from './forest-worker';
import { FOREST_LOOKS } from './forest-reach';
import { makeStandInTrees } from './stand-in-trees';
import { createTreeGeometry } from './tree-geometry';
import { createTreePass } from './tree-pass';
import { createTreeTextures } from './tree-textures';

const LIBRARY_ROOT = '/assets/trees';

export interface ForestOptions extends Omit<ForestRequest, 'frame' | 'sun'> {
  scene: Scene;
  renderer: CityRenderer;
  quality: Quality;
  signal: AbortSignal;
  onTops(tops: TreeTops): void;
}

export async function startForest(options: ForestOptions): Promise<Forest> {
  const { scene, renderer, quality, signal, onTops, ...request } = options;
  const { context } = renderer;
  const { gl, raw, lean } = context;
  const look = structuredClone(FOREST_LOOKS[quality]);
  const { meta } = getHeightfieldState(scene)!;
  const at = FRAME.sun;
  const sunNow = () => [...context.frame.values.subarray(at, at + 3)] as [number, number, number];
  const sun = sunNow();
  const frame = { x0: meta.x0, z0: meta.z0, width: meta.width };
  const [data, library] = await Promise.all([
    loadForest({ ...request, frame, sun }, signal, onTops),
    loadTrees({ root: LIBRARY_ROOT, lean }, signal).then(found => found ?? makeStandInTrees()),
  ]);
  const geometry = raw(() => createTreeGeometry(gl, library));
  const textures = await createTreeTextures(gl, raw, library.pictures);
  const pictures = await takeFarPictures(context, library, geometry, textures, look.tile);
  if (signal.aborted) throw new Error('The forest was closed');
  const [solid, far] = raw(() => {
    const plants = uploadPlants(gl, data.far);
    // First the light the houses leave to the trees, then the shade of the trees for the rest.
    const light = bakePlantLight(context, data.far, plants, renderer.lightMap);
    const size = { width: meta.width, size: renderer.lightMapPixels };
    addCrownsToLight(gl, data.crowns, renderer.lightMap, sunNow(), size);
    renderer.onLightBaked((lightMap, towards) => {
      bakePlantLight(context, data.far, plants, lightMap, light);
      addCrownsToLight(gl, data.crowns, lightMap, towards, size);
    });
    return [
      createTreePass(context, library, geometry, textures),
      createFarPass(context, data.far, plants, light, pictures, { ...look.far }),
    ] as const;
  });
  while (!raw(() => [solid.ready(), far.ready()].every(Boolean))) {
    if (gl.isContextLost() || signal.aborted) throw new Error('The forest was closed');
    await new Promise(done => setTimeout(done, 10));
  }
  const parts = { context, look, plants: data.plants, library, geometry, solid, far };
  const forest = createForest({ ...parts, onShade: renderer.refreshSun });
  renderer.add(forest);
  context.memory.add('layers', 'ліс', () => forest.stats.megabytes * 2 ** 20);
  return forest;
}
