import { expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import {
  mergeOutdoorBatches,
  mergeOutdoorBatchesIncremental,
  type BatchableWorld,
} from '../../src/render/outdoor-batches';
import { TileBudget } from '../../src/render/tile-budget';

function snapshot(mesh: AbstractMesh) {
  return ['position', 'normal', 'uv', 'uv2', 'color']
    .map(kind => Array.from(mesh.getVerticesData(kind)!))
    .concat([Array.from(mesh.getIndices()!)]);
}

function setup(scene: Scene, hidden: boolean, quantized = false) {
  const owner = CreateBox('old', {}, scene);
  owner.setVerticesData(
    'uv2',
    Float32Array.from(owner.getVerticesData('uv')!, v => v * 0.6),
  );
  owner.setVerticesData('color', new Float32Array(owner.getTotalVertices() * 4).fill(0.75));
  if (quantized) {
    for (const kind of ['position', 'normal']) {
      const data = Int16Array.from(owner.getVerticesData(kind)!, v => Math.round(v * 32767));
      owner.setVerticesBuffer(
        new VertexBuffer(scene.getEngine(), data, kind, {
          size: 3,
          stride: 3,
          type: VertexBuffer.SHORT,
          normalized: true,
        }),
      );
    }
  }
  const before = snapshot(owner);
  const parent = new TransformNode('tile', scene);
  parent.position.set(6, -3, 4);
  if (quantized) {
    // Inherited glTF quantization transform from Okhtyrka 7_3, grave_green.
    parent.position.set(2228.8919677734375, 27.163031578063965, -1048.8955078125);
    parent.scaling.setAll(129.24560546875);
  }
  const copies: number[] = [];
  const sources = [
    'translated',
    'shared',
    'rotated',
    'scaled',
    'mirror',
    'tiny',
    'negative',
    'zero',
  ].map((name, i) => {
    const mesh = owner.clone('static/city/c1_2/' + name, parent);
    mesh.position.set(i, 0.25, -1);
    if (quantized && i === 0) mesh.position.setAll(0);
    const material = new StandardMaterial(name, scene);
    material.diffuseColor.set(0.25, 0.5, 0.1 * i);
    mesh.material = material;
    mesh.isVisible = !hidden;
    copies.push(0);
    const read = mesh.getVerticesData.bind(mesh);
    mesh.getVerticesData = (kind, shared, force, ...rest) => {
      if (force && (kind === 'position' || kind === 'normal')) copies[i] = copies[i]! + 1;
      return read(kind, shared, force, ...rest);
    };
    return mesh;
  });
  sources[2]!.rotation.y = 0.6;
  sources[3]!.scaling.set(2, 3, 1);
  sources[4]!.scaling.x = -1;
  sources[5]!.rotation.z = 1e-8;
  sources[6]!.scaling.setAll(-2);
  sources[7]!.scaling.setAll(0);
  const world: BatchableWorld = {
    staticMeshes: [...sources],
    outdoorMeshes: [...sources],
    outdoorRevision: 0,
  };
  const intended = new Map<AbstractMesh, boolean>(sources.map(mesh => [mesh, true]));
  return { world, owner, before, sources, intended, copies };
}

for (const quantized of [false, true]) {
  test(`hidden merge skips forced copies for exact positive uniform world transforms (quantized: ${quantized})`, async () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      const reference = setup(scene, false, quantized);
      const stats = mergeOutdoorBatches(scene, reference.world);
      const { world, owner, before, sources, intended, copies } = setup(scene, true, quantized);
      expect(
        await mergeOutdoorBatchesIncremental(scene, world, new TileBudget(scene), intended),
      ).toEqual(stats);
      expect(stats.batches).toBe(1);
      const batch = world.outdoorMeshes[0]!;
      expect(snapshot(batch)).toEqual(snapshot(reference.world.outdoorMeshes[0]!));
      expect(batch.isVisible).toBe(false);
      expect([...intended.entries()]).toEqual([[batch, true]]);
      expect(sources.every(mesh => mesh.isDisposed())).toBe(true);
      expect(owner.isDisposed()).toBe(false);
      expect(snapshot(owner)).toEqual(before);
      expect(reference.copies).toEqual([2, 2, 2, 2, 2, 2, 2, 2]);
      expect(copies).toEqual([0, 0, 2, 2, 2, 2, 2, 2]);
    } finally {
      engine.dispose();
    }
  });
}

test('failed hidden extraction leaves shared geometry and source owners intact', async () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const { world, owner, before, sources, intended } = setup(scene, true);
    sources[3]!.getVerticesData = () => {
      throw new Error('read failed');
    };
    await expect(
      mergeOutdoorBatchesIncremental(scene, world, new TileBudget(scene), intended),
    ).rejects.toThrow('read failed');
    expect(snapshot(owner)).toEqual(before);
    expect(sources.every(mesh => !mesh.isDisposed() && intended.has(mesh))).toBe(true);
    expect(world.outdoorMeshes).toEqual(sources);
  } finally {
    engine.dispose();
  }
});
