import { afterEach, beforeEach, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import type { Material } from '@babylonjs/core/Materials/material';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import {
  fastDraws,
  forgetPerMeshPlugin,
  installFastDraws,
  registerPerMeshPlugin,
} from '../../src/render/fast-draws';

let engine: NullEngine;
let scene: Scene;
let drawn: { count: number; world: number }[];

/** Babylon draws through vertex array objects only on a real GPU: the null engine gets stand-ins. */
class DrawingEngine extends NullEngine {
  constructor() {
    super();
    this._caps.vertexArrayObject = true;
  }
  override recordVertexArrayObject(): WebGLVertexArrayObject {
    return {} as WebGLVertexArrayObject;
  }
  override bindVertexArrayObject(): void {}
  override releaseVertexArrayObject(): void {}
  override drawElementsType(_mode: number, _start: number, count: number): void {
    this._drawCalls.addCount(1, false);
    drawn.push({ count, world: worldX });
  }
}
/** x of the last world matrix sent to the shader. */
let worldX = 0;

beforeEach(() => {
  drawn = [];
  engine = new DrawingEngine();
  installFastDraws();
  scene = new Scene(engine);
  new HemisphericLight('sun', Vector3.Up(), scene);
  const camera = new FreeCamera('eye', new Vector3(0, 0, -50), scene);
  camera.setTarget(Vector3.Zero());
});
afterEach(() => {
  fastDraws.enabled = true;
  scene.dispose();
  engine.dispose();
});

function box(x: number, material: Material): Mesh {
  const mesh = CreateBox(`box${x}`, {}, scene);
  mesh.position.x = x;
  mesh.material = material;
  mesh.freezeWorldMatrix();
  const send = mesh.transferToEffect.bind(mesh);
  mesh.transferToEffect = world => {
    worldX = world.m[12]!;
    send(world);
  };
  return mesh;
}
/** Draws one frame after everything has compiled; returns how each mesh was drawn. */
async function frame(): Promise<{ normal: number; followers: number; worlds: number[] }> {
  // Babylon imports its shaders on first use: until then nothing is drawn.
  await scene.whenReadyAsync();
  scene.render();
  scene.render();
  const { normal, followers } = fastDraws;
  drawn = [];
  scene.render();
  return {
    normal: fastDraws.normal - normal,
    followers: fastDraws.followers - followers,
    worlds: drawn.map(d => d.world),
  };
}

test('one material: the first mesh takes the normal path, the rest follow with their matrices', async () => {
  const material = new StandardMaterial('wall', scene);
  for (const x of [1, 2, 3]) box(x, material);
  scene.render();
  material.freeze();
  expect(await frame()).toEqual({ normal: 1, followers: 2, worlds: [1, 2, 3] });
  fastDraws.enabled = false;
  expect(await frame()).toEqual({ normal: 0, followers: 0, worlds: [1, 2, 3] });
});

test('another material starts a new run', async () => {
  const [a, b] = [new StandardMaterial('a', scene), new StandardMaterial('b', scene)];
  box(1, a);
  box(2, b);
  box(3, a);
  expect(await frame()).toEqual({ normal: 2, followers: 1, worlds: [1, 3, 2] });
});

test('whatever draws in its own way or is watched takes the normal path', async () => {
  const material = new StandardMaterial('wall', scene);
  const meshes = [1, 2, 3, 4].map(x => box(x, material));
  expect((await frame()).followers).toBe(3);
  let seen = 0;
  meshes[1]!.onBeforeRenderObservable.add(() => seen++);
  // The watched mesh cannot lead either: the one behind it starts again.
  expect(await frame()).toMatchObject({ normal: 3, followers: 1 });
  expect(seen).toBe(3);
  meshes[2]!.visibility = 0.999;
  scene.render();
  material.disableDepthWrite = true;
  expect((await frame()).followers).toBe(0);
});

test('a mesh with other lights does not follow until its material is frozen', async () => {
  const material = new StandardMaterial('wall', scene);
  const [, second] = [1, 2].map(x => box(x, material));
  const lamp = new PointLight('lamp', Vector3.Zero(), scene);
  expect((await frame()).followers).toBe(1);
  lamp.excludedMeshes = [second!];
  expect((await frame()).followers).toBe(0);
});

test('a mesh that Babylon skipped does not lead the next one', async () => {
  const material = new StandardMaterial('wall', scene);
  const [first] = [1, 2, 3].map(x => box(x, material));
  expect(await frame()).toMatchObject({ normal: 1, followers: 2 });
  first!.subMeshes[0]!.render = () => first!.subMeshes[0]!;
  expect(await frame()).toEqual({ normal: 2, followers: 1, worlds: [2, 3] });
});

test('per-mesh uniforms are written for every follower until the plugin is taken off', async () => {
  const material = new StandardMaterial('wall', scene);
  for (const x of [1, 2, 3]) box(x, material);
  const bound: string[] = [];
  registerPerMeshPlugin(material, {
    readsMesh: subMesh => subMesh.getMesh().name !== 'box2',
    bindMesh: (_ubo, _scene, subMesh) => bound.push(subMesh.getMesh().name),
  });
  forgetPerMeshPlugin(material, {}); // a separate plugin was removed
  await frame();
  expect(new Set(bound)).toEqual(new Set(['box3']));
  forgetPerMeshPlugin(material);
  bound.length = 0;
  await frame();
  expect(bound).toEqual([]);
});

test('a ShaderMaterial mesh in another place takes the normal path', async () => {
  const material = new ShaderMaterial(
    'own',
    scene,
    {
      vertexSource:
        'attribute vec3 position;uniform mat4 worldViewProjection;' +
        'void main(){gl_Position=worldViewProjection*vec4(position,1.);}',
      fragmentSource: 'void main(){gl_FragColor=vec4(1.);}',
    },
    { attributes: ['position'], uniforms: ['worldViewProjection'] },
  );
  box(0, material);
  box(2, material);
  expect(await frame()).toMatchObject({ normal: 2, followers: 0 });
});
