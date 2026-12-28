// Loads the forest behind the running game: plants, models, pictures; it joins when all is there.
import type { Scene } from '@babylonjs/core/scene';
import type { TreeTops } from '../city/water/tree-tops';
import type { CityRenderer } from '../city/city-renderer';
import { getHeightfieldState } from '../city-heightfield';
import { FRAME } from '../light/frame-block';
import type { Quality } from '../quality-levels';
import { createForestLight, type ForestLight } from './far-light';
import { createFarPass, uploadPlants, type FarPass } from './far-pass';
import { takeFarPictures } from './far-pictures';
import { loadForest, loadTrees } from './forest-client';
import { createForest, type Forest } from './forest-layer';
import type { ForestRequest } from './forest-worker';
import { FOREST_LOOKS } from './forest-reach';
import { makeStandInTrees } from './stand-in-trees';
import { createTreeGeometry } from './tree-geometry';
import { createTreePass, type TreePass } from './tree-pass';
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
  const checkOpen = () => {
    if (signal.aborted || gl.isContextLost()) throw new Error('The forest was closed');
  };
  let plants: WebGLTexture | undefined;
  let light: ForestLight | undefined;
  let solid: TreePass | undefined;
  let far: FarPass | undefined;
  try {
    checkOpen();
    const passes = raw(() => {
      plants = uploadPlants(gl, data.far);
      const size = { width: meta.width, size: renderer.lightMapPixels };
      light = createForestLight(context, data.far, plants, data.crowns, size);
      solid = createTreePass(context, library, geometry, textures);
      far = createFarPass(context, data.far, plants, light, pictures, { ...look.far });
      return { solid, far, light };
    });
    const ready = () =>
      [passes.solid.ready(), passes.far.ready()].every(Boolean) && passes.light.ready();
    while (!raw(ready)) {
      await new Promise(done => setTimeout(done, 10));
      checkOpen();
    }
    const parts = { context, look, plants: data.plants, library, geometry, ...passes };
    const forest = createForest({ ...parts, onShade: renderer.refreshSun });
    // The hour may have changed while the programs linked.
    raw(() => passes.light.bake(renderer.lightMap, sunNow()));
    renderer.onLightBaked(passes.light.bake);
    renderer.add(forest);
    context.memory.add('layers', 'ліс', () => forest.stats.megabytes * 2 ** 20);
    return forest;
  } catch (error) {
    raw(() => {
      if (far) far.dispose();
      else {
        if (plants) gl.deleteTexture(plants);
        light?.dispose();
        pictures.dispose();
      }
      if (solid) solid.dispose();
      else textures.dispose();
      geometry.dispose();
    });
    throw error;
  }
}
