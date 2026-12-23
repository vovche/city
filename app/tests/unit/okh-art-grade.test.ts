import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { buildingMaterial } from '../../src/render/okh-art/model-material';

const uniform = (mat: ShaderMaterial) =>
  (mat as unknown as { _vectors3: Record<string, Vector3> })._vectors3.grade!;
const frame = (scene: Scene) => scene.onBeforeRenderObservable.notifyObservers(scene);
const make = (scene: Scene, name = 'silicate') =>
  buildingMaterial(scene, name, new Color3(0.5, 0.5, 0.5), false, 'day');

function setup() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const ipc = scene.imageProcessingConfiguration;
  ipc.toneMappingEnabled = true;
  ipc.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  ipc.exposure = 1.25;
  ipc.contrast = 1.15;
  return { engine, scene, ipc };
}

test('building materials follow the live city grade', () => {
  const { engine, scene, ipc } = setup();
  const mat = make(scene);
  const glass = make(scene, 'glass');
  expect(uniform(mat).asArray()).toEqual([1, 1.25, 1.15]);
  const vector = uniform(mat);
  ipc.exposure = 0.8;
  ipc.contrast = 1.05;
  frame(scene);
  expect(uniform(mat)).toBe(vector);
  for (const m of [mat, glass]) expect(uniform(m).asArray()).toEqual([1, 0.8, 1.05]);
  engine.dispose();
});

test('ungraded when disabled, linear only when a post process grades', () => {
  const { engine, scene, ipc } = setup();
  const mat = make(scene);
  const mode = () => (frame(scene), uniform(mat).x);
  ipc.toneMappingEnabled = false;
  expect(mode()).toBe(0);
  ipc.toneMappingEnabled = true;
  ipc.isEnabled = false;
  expect(mode()).toBe(0);
  ipc.applyByPostProcess = true;
  expect(mode()).toBe(0);
  ipc.isEnabled = true;
  expect(mode()).toBe(2);
  ipc.applyByPostProcess = false;
  expect(mode()).toBe(1);
  engine.dispose();
});

test('one frame observer per scene', () => {
  const { engine, scene } = setup();
  make(scene);
  const count = scene.onBeforeRenderObservable.observers.length;
  make(scene).dispose();
  make(scene, 'glass');
  expect(scene.onBeforeRenderObservable.observers.length).toBe(count);
  engine.dispose();
});

test('shader grades after fog with the image processing of StandardMaterial', () => {
  const { engine, scene } = setup();
  const source = (make(scene).shaderPath as { fragmentSource: string }).fragmentSource;
  expect(source.indexOf('applyImageProcessing(')).toBeGreaterThan(source.indexOf('vFogColor,c'));
  for (const name of ['helperFunctions', 'imageProcessingFunctions']) {
    expect(source).toContain(`#include<${name}>`);
    expect(ShaderStore.IncludesShadersStore[name]).toBeString();
  }
  engine.dispose();
});
