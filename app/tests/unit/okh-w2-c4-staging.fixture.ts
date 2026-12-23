import { afterEach } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { WorldJson } from '../../src/app/world-json';
import { loadWorld, type WorldSource } from '../../src/render/world';

export const source: WorldSource = {
  glbUrl: '/spawn.glb',
  hash: null,
  json: { doors: [] } as unknown as WorldJson,
  chunks: [{ id: 'a', glbUrl: '/a.glb', farUrl: '/far.glb', centre: [0, 0] }],
};
export function createFixture() {
  let engine: NullEngine | undefined;
  afterEach(() => {
    engine?.dispose();
    engine = undefined;
  });
  return fixture;
  async function fixture(invalidName = false) {
    engine = new NullEngine();
    const scene = new Scene(engine);
    let failures = 0;
    const imports: Promise<void>[] = [];
    const world = await loadWorld(
      scene,
      source,
      () => {},
      () => {},
      {
        importMeshes: (async (url: string) => {
          if (imports.length) await imports.shift();
          if (failures > 0) {
            failures--;
            throw Error('network');
          }
          const root = new TransformNode(url, scene);
          const meshes = Array.from({ length: 4 }, (_, i) => {
            const mesh = MeshBuilder.CreateBox('static/outdoor/c0_0/tree' + i, {}, scene);
            mesh.parent = root;
            if (invalidName && url.includes('/a.glb')) mesh.name = null as unknown as string;
            mesh.material = new StandardMaterial('tree', scene);
            if (i === 2) mesh.isVisible = false;
            if (i === 3) mesh.setEnabled(false);
            return mesh;
          });
          return { meshes, transformNodes: [root] };
        }) as never,
      },
    );
    return {
      scene,
      world,
      holdImport() {
        let release!: () => void;
        let reject!: (error: Error) => void;
        imports.push(
          new Promise<void>((resolve, fail) => {
            release = resolve;
            reject = fail;
          }),
        );
        return { release, reject };
      },
      fail: () => {
        failures = 3;
      },
    };
  }
}
