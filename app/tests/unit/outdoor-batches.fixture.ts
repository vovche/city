import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { type BatchableWorld } from '../../src/render/outdoor-batches';

export function texture(scene: Scene, name: string): RawTexture {
  const raw = RawTexture.CreateRGBATexture(
    new Uint8Array([255, 255, 255, 255]),
    1,
    1,
    scene,
    false,
    false,
  );
  raw.name = name;
  raw.url = `data:image/png;base64,${name}`;
  return raw;
}

export function card(
  scene: Scene,
  name: string,
  tint: Color3,
  diffuse: RawTexture,
  transparencyMode = Material.MATERIAL_OPAQUE,
): Mesh {
  const mesh = CreateBox(name, { size: 2 }, scene);
  const material = new StandardMaterial(`${name}-material`, scene);
  material.diffuseColor = tint;
  material.diffuseTexture = diffuse;
  material.transparencyMode = transparencyMode;
  if (transparencyMode === Material.MATERIAL_ALPHATEST) {
    material.useAlphaFromDiffuseTexture = true;
    material.alphaCutOff = 0.4;
  }
  mesh.material = material;
  return mesh;
}

interface Fixture {
  scene: Scene;
  world: BatchableWorld;
  room: Mesh;
  blend: Mesh;
  sources: Mesh[];
  dispose(): void;
}

export function setup(): Fixture {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const foliage = texture(scene, 'foliage');
  const foliageClone = texture(scene, 'foliage');
  const red = card(
    scene,
    'static/vegetation/c0_0/colour-red',
    new Color3(0.5, 0.25, 0.125),
    foliage,
    Material.MATERIAL_ALPHATEST,
  );
  const blue = card(
    scene,
    'static/vegetation/c0_0/colour-blue',
    new Color3(0.1, 0.2, 0.3),
    foliageClone,
    Material.MATERIAL_ALPHATEST,
  );
  const green = card(
    scene,
    'static/vegetation/c1_0/colour-green',
    new Color3(0.05, 0.4, 0.05),
    foliage,
  );
  const yellow = card(
    scene,
    'static/vegetation/c1_0/colour-yellow',
    new Color3(0.6, 0.6, 0.1),
    foliageClone,
  );
  const blend = card(
    scene,
    'static/vegetation/c0_0/glass',
    Color3.White(),
    foliage,
    Material.MATERIAL_ALPHABLEND,
  );
  const room = CreateBox('static/room/class-a/desk', { size: 1 }, scene);
  const world: BatchableWorld = {
    staticMeshes: [red, blue, green, yellow, blend, room],
    outdoorMeshes: [red, blue, green, yellow, blend],
    outdoorRevision: 0,
  };
  return {
    scene,
    world,
    room,
    blend,
    sources: [red, blue, green, yellow],
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}
