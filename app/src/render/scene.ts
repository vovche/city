import type { Engine } from '@babylonjs/core/Engines/engine';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Scene } from '@babylonjs/core/scene';
import './babylon-side-effects';
import { registerWebGL1Footprint } from './webgl1-fragment';
import { installFastDraws } from './fast-draws';

/** Classic background and fog colour. */
export const SKY_HEX = '#dfe6e0';

export interface RenderContext {
  engine: Engine;
  scene: Scene;
}

/** MSAA is off on dense touch screens: it costs more than it gives there. */
export function wantsAntialias(): boolean {
  const dense = window.devicePixelRatio >= 2;
  const touch = window.matchMedia('(pointer: coarse)').matches;
  return !(dense && touch);
}

/** Scene setup on a ready engine (WebGL2 by default, WebGPU when asked: gpu-backend.ts). */
export function createRenderContext(engine: Engine): RenderContext {
  installFastDraws();
  registerWebGL1Footprint(engine);
  const scene = new Scene(engine);
  const instrumentation = new SceneInstrumentation(scene);
  scene.onDisposeObservable.addOnce(() => instrumentation.dispose());
  scene.useRightHandedSystem = true;
  const sky = Color3.FromHexString(SKY_HEX);
  scene.clearColor = new Color4(sky.r, sky.g, sky.b, 1);
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = sky;
  scene.skipPointerMovePicking = true;
  return { engine, scene };
}
