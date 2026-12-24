import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { isTreeCanopyMesh } from '../../src/render/lighting';
import { mergeOutdoorBatches, type BatchableWorld } from '../../src/render/outdoor-batches';

function build() {
  const scene = new Scene(new NullEngine());
  const mesh = (name: string, materialName: string): Mesh => {
    const m = CreateBox(name, { size: 2 }, scene);
    m.material = new StandardMaterial(materialName, scene);
    return m;
  };
  return { scene, mesh };
}

test('an exported crown is known by its material, name, sub-materials or batch stamp', () => {
  const { scene, mesh } = build();
  try {
    expect(isTreeCanopyMesh(mesh('a', 'tree_canopy_a'))).toBe(true);
    expect(isTreeCanopyMesh(mesh('static/okhtyrka/tree_canopy_b', 'plain'))).toBe(true);
    // W4 photo-card crowns: recognised by material and by mesh name alike.
    expect(isTreeCanopyMesh(mesh('cards', 'foliage_tree'))).toBe(true);
    expect(isTreeCanopyMesh(mesh('static/okhtyrka/foliage_tree', 'plain'))).toBe(true);
    const stamped = mesh('outdoor/batch/c0_0/0', 'outdoor-batch/x');
    stamped.metadata = { treeCanopy: true };
    expect(isTreeCanopyMesh(stamped)).toBe(true);
    for (const name of ['tree_trunk', 'tree_birch', 'house_brick_red'])
      expect(isTreeCanopyMesh(mesh('static', name))).toBe(false);
    const multi = new Mesh('multi', scene);
    const materials = new MultiMaterial('mm', scene);
    materials.subMaterials.push(new StandardMaterial('tree_canopy_c', scene));
    multi.material = materials;
    expect(isTreeCanopyMesh(multi)).toBe(true);
    const volumetric = mesh('volumetric_tree_1', 'tree_canopy_a');
    volumetric.metadata = { volumetricTree: true };
    expect(isTreeCanopyMesh(volumetric)).toBe(false);
  } finally {
    scene.dispose();
  }
});

test('crowns merged into an outdoor batch stay recognisable, trunks do not become crowns', () => {
  const { scene, mesh } = build();
  try {
    const at = (name: string, material: string, x: number) => {
      const m = mesh('static/vegetation/c0_0/' + name, material);
      m.position.set(x, 0, 0);
      return m;
    };
    const meshes = [
      at('tree_canopy_a-1', 'tree_canopy_a', 0),
      at('tree_canopy_a-2', 'tree_canopy_a', 5),
      at('foliage_tree-1', 'foliage_tree', 10),
      at('tree_trunk-1', 'tree_trunk', 20),
      at('tree_trunk-2', 'tree_trunk', 25),
    ];
    const world: BatchableWorld = {
      staticMeshes: [...meshes],
      outdoorMeshes: [...meshes],
      outdoorRevision: 0,
    };
    expect(mergeOutdoorBatches(scene, world)).toMatchObject({ merged: 5, batches: 2 });
    const crowns = world.staticMeshes.filter(isTreeCanopyMesh);
    expect(crowns.length).toBe(1);
    expect(crowns[0]!.material!.name).toMatch(/^tree_canopy/);
  } finally {
    scene.dispose();
  }
});
