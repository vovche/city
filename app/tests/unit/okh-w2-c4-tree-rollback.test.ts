import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { createZpTreeManager } from '../../src/app/zp-trees';
import type { Lighting } from '../../src/render/lighting';
import { createCityTreeSystem } from '../../src/render/volumetric-trees';

function tree(scene: Scene, x: number) {
  const mesh = new Mesh('region_tree_a', scene);
  const data = new VertexData();
  data.positions = [x - 1, 0, 1, x + 1, 0, 1, x, 5, 3];
  data.indices = [0, 1, 2];
  data.applyToMesh(mesh);
  return mesh;
}

test('runtime shadow failure and later publication undo both allow the same chunk and rows to retry', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const shadows = new Set<AbstractMesh>();
  let fail = false;
  const lighting = {
    setShadows(_enabled: boolean, meshes: readonly AbstractMesh[]) {
      for (const mesh of meshes) shadows.add(mesh);
      if (fail) {
        fail = false;
        throw Error('attachment failed');
      }
    },
    removeShadows(meshes: readonly AbstractMesh[]) {
      for (const mesh of meshes) shadows.delete(mesh);
    },
  } as Lighting;
  const manager = createZpTreeManager({ scene, lighting });
  const check = (count: number) => {
    expect(manager.count()).toBe(count);
    const live = scene.meshes.filter(m => m.metadata?.volumetricTree);
    expect(live.length).toBe(count === 1 ? 2 : 4);
    expect(shadows.size).toBe(live.length);
    for (const mesh of live) {
      expect(shadows.has(mesh)).toBe(true);
      expect(mesh.isEnabled()).toBe(true);
      expect((mesh as Mesh).thinInstanceCount).toBe(
        mesh.name.endsWith('/0_0') ? (count === 1 ? 1 : 2) : 1,
      );
    }
  };
  try {
    await manager.loadInitial({ staticMeshes: [tree(scene, 990)] }, null);
    manager.updateCamera(1000, 0);
    manager.setQuality('low', true);
    check(1);
    const append = () =>
      manager.onChunk([tree(scene, 990), tree(scene, 995), tree(scene, 1040)], 'tile');
    fail = true;
    expect(append).toThrow('attachment failed');
    check(1);
    const undo = append();
    check(3);
    expect(typeof undo).toBe('function');
    undo?.();
    check(1);
    append();
    undo?.();
    check(3);
    append();
    check(3);
    const empty = manager.onChunk([], 'empty');
    empty?.();
    manager.onChunk([tree(scene, 1050)], 'empty');
    expect(manager.count()).toBe(4);
  } finally {
    manager.dispose();
    scene.dispose();
    engine.dispose();
  }
});

for (const lazy of [true, false]) {
  test(`undo restores bounds, unrelated meshes and sector membership (lazy=${lazy})`, () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const system = createCityTreeSystem(
      scene,
      {
        format: 'bell-trees',
        version: 1,
        species: ['oak'],
        trees: [
          [900, 0, 0, 1, 0, 0],
          [-10, 0, 0, 1, 0, 0],
        ],
      },
      { lazy, sectorM: 1024, activeDistanceM: { low: 100 } },
    );
    try {
      system.setQuality('low');
      const visible = () => system.shadowCasters().filter(m => m.isEnabled());
      const outside = visible();
      expect(outside.length).toBe(2);
      const undo = system.addTrees([
        [10, 0, 0, 1, 0, 0],
        [10, 0, -10, 1, 0, 0],
      ]);
      expect(visible().length).toBe(6);
      expect(typeof undo).toBe('function');
      undo?.();
      undo?.();
      expect(system.treeCount()).toBe(2);
      expect(visible().length).toBe(2);
      for (const mesh of outside) expect(visible().includes(mesh)).toBe(true);
      system.setCameraPos(900, 0);
      expect(visible().length).toBe(2);
      for (const mesh of visible()) expect((mesh as Mesh).thinInstanceCount).toBe(1);
    } finally {
      system.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
}
