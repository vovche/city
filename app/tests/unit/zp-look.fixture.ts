import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { UnregisterAllMaterialPlugins } from '@babylonjs/core/Materials/materialPluginManager';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import { createLighting } from '../../src/render/lighting';
import type { LoadedWorld, WorldSource } from '../../src/render/world';

const originalFetch = globalThis.fetch;

export function resetZpLook() {
  globalThis.fetch = originalFetch;
  UnregisterAllMaterialPlugins();
}

export function boxMesh(
  scene: Scene,
  name: string,
  materialName: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  options: { textured?: boolean } = {},
): Mesh {
  const xs = [x - w / 2, x + w / 2];
  const ys = [y - h / 2, y + h / 2];
  const zs = [z - d / 2, z + d / 2];
  const positions: number[] = [];
  const normals: number[] = [];
  for (let ix = 0; ix < 2; ix++)
    for (let iy = 0; iy < 2; iy++)
      for (let iz = 0; iz < 2; iz++) {
        positions.push(xs[ix]!, ys[iy]!, zs[iz]!);
        normals.push(0, 1, 0);
      }
  const indices = [0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6];
  const mesh = new Mesh(name, scene);
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  data.applyToMesh(mesh);
  const material = new StandardMaterial(materialName, scene);
  if (options.textured) {
    material.diffuseTexture = RawTexture.CreateRGBATexture(
      new Uint8Array([255, 255, 255, 255]),
      1,
      1,
      scene,
      false,
      false,
    );
  }
  mesh.material = material;
  return mesh;
}

export function build(meshes: Mesh[] = [], engine = new NullEngine()) {
  // As on every GPU that can render into half-float textures.
  engine.getCaps().colorBufferHalfFloat = true;
  const scene = new Scene(engine);
  const camera = new FreeCamera('cam', new Vector3(0, 3, 0), scene);
  scene.activeCamera = camera;
  const lighting = createLighting(scene);
  const world = {
    staticMeshes: meshes,
    outdoorRevision: 0,
    meshRevision: 0,
    chunkVariants: new Map(),
    reconfigure: (change: () => void) => change(),
    json: { source: { exporter: 'osm-okhtyrka@0.1' } },
  } as unknown as LoadedWorld;
  const source = {
    glbUrl: '/okhtyrka/okhtyrka-0_0.glb',
    json: world.json,
    hash: null,
    spawnChunkId: '0_0',
  } as unknown as WorldSource;
  return {
    scene,
    engine,
    camera,
    lighting,
    world,
    source,
    dispose: () => {
      scene.dispose();
      engine.dispose();
    },
  };
}
