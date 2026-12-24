import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { createZpTreeManager } from '../../src/app/zp-trees';
import { createCityTreeSystem } from '../../src/render/volumetric-trees';

function tree(scene: Scene, x: number) {
  const mesh = new Mesh('region_tree_a', scene);
  const data = new VertexData();
  data.positions = [x - 1, 0, 1, x + 1, 0, 1, x, 5, 3];
  data.indices = [0, 1, 2];
  data.applyToMesh(mesh);
  return mesh;
}

test('a publication undo lets the same chunk and rows be published again', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const manager = createZpTreeManager({ scene });
  const check = (count: number) => {
    expect(manager.count()).toBe(count);
    const live = scene.meshes.filter(m => m.metadata?.volumetricTree);
    expect(live.length).toBe(count === 1 ? 2 : 4);
    for (const mesh of live) {
      expect(mesh.isEnabled()).toBe(true);
      expect((mesh as Mesh).thinInstanceCount).toBe(
        mesh.name.endsWith('/0_0') ? (count === 1 ? 1 : 2) : 1,
      );
    }
  };
  try {
    await manager.loadInitial({ staticMeshes: [tree(scene, 990)] }, null);
    manager.updateCamera(1000, 0);
    manager.setQuality('low');
    check(1);
    const append = () =>
      manager.onChunk([tree(scene, 990), tree(scene, 995), tree(scene, 1040)], 'tile');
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
