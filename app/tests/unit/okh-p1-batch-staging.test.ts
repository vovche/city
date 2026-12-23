import { Animation } from '@babylonjs/core/Animations/animation';
import { TileBudget } from '../../src/render/tile-budget';
import { isTreeCanopyMesh } from '../../src/render/lighting';
import { expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import {
  mergeOutdoorBatches,
  mergeOutdoorBatchesIncremental,
  PARKED_CARS_MESH,
  type BatchableWorld,
} from '../../src/render/outdoor-batches';
import { assertRebuiltMesh, snapshotMesh } from './geometry-helpers';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { card, setup, texture } from './outdoor-batches.fixture';

test('road batches separate and retain both depth offsets independently', () => {
  const fixture = setup();
  try {
    const atlas = texture(fixture.scene, 'asphalt');
    const offsets: [number, number][] = [
      [-1, -2],
      [-3, -2],
      [-1, -4],
    ];
    const roads = offsets.flatMap(([zOffset, zOffsetUnits]) =>
      [0, 1].map(i => {
        const road = card(fixture.scene, 'static/yard/c0_0/road' + i, Color3.White(), atlas);
        Object.assign(road.material!, { zOffset, zOffsetUnits });
        return road;
      }),
    );
    const world: BatchableWorld = { staticMeshes: roads, outdoorMeshes: roads, outdoorRevision: 0 };
    expect(mergeOutdoorBatches(fixture.scene, world)).toEqual({ merged: 6, batches: 3, kept: 0 });
    expect(world.outdoorMeshes.map(m => [m.material!.zOffset, m.material!.zOffsetUnits])).toEqual(
      offsets,
    );
  } finally {
    fixture.dispose();
  }
});

function hideTile(world: BatchableWorld) {
  const intended = new Map<AbstractMesh, boolean>();
  for (const mesh of world.staticMeshes) {
    intended.set(mesh, mesh.isVisible);
    mesh.isVisible = false;
  }
  return intended;
}

test('hidden tile spends the shared budget across whole groups and source disposal', async () => {
  const fixture = setup();
  const stock = setup();
  try {
    for (const { scene, world, sources } of [fixture, stock]) {
      const atlas = (sources[0]!.material as StandardMaterial).diffuseTexture as RawTexture;
      for (const mesh of sources.slice(0, 2)) {
        mesh.metadata = { treeCanopy: true };
        mesh.position.x = 5;
        mesh.rotation.y = 0.5;
        mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
        mesh.setVerticesData(VertexBuffer.UV2Kind, mesh.getVerticesData(VertexBuffer.UVKind)!);
      }
      const extra = [
        'car_red',
        'car_blue',
        'hidden',
        'disabled',
        'hero_lod_A',
        'hero_lod_B',
        'single',
      ].map(name => card(scene, name, Color3.White(), atlas));
      extra[2]!.isVisible = false;
      extra[3]!.setEnabled(false);
      world.staticMeshes.push(...extra);
      world.outdoorMeshes.push(...extra);
    }
    const { scene, world, sources } = fixture;
    const snapshots = sources.map(m => snapshotMesh(m));
    const intended = hideTile(world);
    const old = CreateBox('live', {}, scene);
    const frames: [number, number][] = [];
    let time = 0;
    const budget = new TileBudget(scene, () => 2, {
      now: () => time++,
      nextFrame: async () => {
        expect(old.isVisible).toBe(true);
        expect(scene.meshes.every(m => m === old || !m.isVisible)).toBe(true);
        frames.push([
          scene.meshes.filter(m => !intended.has(m) && m !== old).length,
          sources.filter(m => m.isDisposed()).length,
        ]);
      },
    });
    budget.charge(null, () => {
      time += 2;
    });
    const stats = await mergeOutdoorBatchesIncremental(scene, world, budget, intended);
    expect(stats).toEqual(mergeOutdoorBatches(stock.scene, stock.world));
    expect(stats).toEqual({ merged: 6, batches: 3, kept: 6 });
    expect(frames[0]).toEqual([0, 0]);
    expect(frames).toContainEqual([2, 0]);
    expect(frames.some(([count, disposed]) => count === 3 && disposed > 0 && disposed < 4)).toBe(
      true,
    );
    expect(world.staticMeshes.map(m => m.name)).toEqual(stock.world.staticMeshes.map(m => m.name));
    for (const [i, m] of world.outdoorMeshes.entries()) {
      const reference = stock.world.outdoorMeshes[i]!;
      expect(m.isVisible).toBe(false);
      expect(intended.get(m)).toBe(reference.isVisible);
      expect(m.isEnabled()).toBe(reference.isEnabled());
      expect(m.metadata).toEqual(reference.metadata);
      if (i < 6) continue;
      expect(m.material!.isFrozen).toBe(false);
      expect(reference.material!.isFrozen).toBe(true);
      expect(m.material!.getActiveTextures()[0]?.name).toBe('foliage');
      for (const kind of (m as Mesh).getVerticesDataKinds())
        expect(m.getVerticesData(kind)).toEqual(reference.getVerticesData(kind));
      expect(m.getIndices()).toEqual(reference.getIndices());
    }
    const batches = world.outdoorMeshes.slice(-3);
    expect(isTreeCanopyMesh(batches[0]!)).toBe(true);
    expect(batches[2]!.name).toBe(PARKED_CARS_MESH);
    snapshots.forEach((snapshot, i) =>
      assertRebuiltMesh(snapshot, batches[Math.floor(i / 2)] as Mesh, { colors: true }),
    );
  } finally {
    fixture.dispose();
    stock.dispose();
  }
});

test('a second batch failing during material setup releases both outputs and keeps original owners', async () => {
  const fixture = setup();
  const { scene, world, sources } = fixture;
  try {
    const intended = hideTile(world);
    const originals = [...scene.meshes];
    const materials = [...scene.materials];
    const atlas = (sources[0]!.material as StandardMaterial).diffuseTexture!;
    let time = 0;
    const budget = new TileBudget(scene, () => 1, {
      now: () => time++,
      nextFrame: async () => {
        if (scene.meshes.length > originals.length) {
          Object.defineProperty(sources[2]!.material!, 'twoSidedLighting', {
            configurable: true,
            get() {
              throw new Error('invalid lighting');
            },
          });
        }
      },
    });
    await expect(mergeOutdoorBatchesIncremental(scene, world, budget, intended)).rejects.toThrow(
      'invalid lighting',
    );
    expect(scene.meshes.length).toBe(originals.length);
    expect(scene.materials.length).toBe(materials.length);
    for (const material of materials) expect(scene.materials).toContain(material);
    expect(scene.textures).toContain(atlas);
    expect(world.outdoorRevision).toBe(0);
    for (const mesh of originals) {
      expect(mesh.isDisposed()).toBe(false);
      expect(mesh.isVisible).toBe(false);
      expect(world.staticMeshes).toContain(mesh);
      expect(intended.get(mesh)).toBe(true);
    }
  } finally {
    fixture.dispose();
  }
});

test('animated meshes and animated materials keep their owners during staging', async () => {
  const fixture = setup();
  const { scene, world, sources } = fixture;
  try {
    const motion = new Animation('move', 'position.x', 30, Animation.ANIMATIONTYPE_FLOAT);
    sources[0]!.animations.push(motion);
    sources[2]!.material!.animations = [
      new Animation('fade', 'alpha', 30, Animation.ANIMATIONTYPE_FLOAT),
    ];
    const intended = hideTile(world);
    expect(
      await mergeOutdoorBatchesIncremental(scene, world, new TileBudget(scene), intended),
    ).toEqual({ merged: 0, batches: 0, kept: 5 });
    for (const mesh of sources) {
      expect(mesh.isDisposed()).toBe(false);
      expect(mesh.isVisible).toBe(false);
      expect(intended.get(mesh)).toBe(true);
    }
  } finally {
    fixture.dispose();
  }
});

test('staging keeps a disabled child and its transform parent alive', async () => {
  const fixture = setup();
  const { scene, world, sources } = fixture;
  try {
    const child = sources[2]!;
    child.parent = sources[0]!;
    child.setEnabled(false);
    const intended = hideTile(world);
    await mergeOutdoorBatchesIncremental(scene, world, new TileBudget(scene), intended);
    expect(child.isDisposed()).toBe(false);
    expect(child.parent).toBe(sources[0]!);
    expect(sources[0]!.isDisposed()).toBe(false);
    expect(child.isEnabled()).toBe(false);
  } finally {
    fixture.dispose();
  }
});

test('a rejected frame while building discards provisional batches without touching the live tile', async () => {
  const fixture = setup();
  const { scene, world, sources } = fixture;
  try {
    const live = CreateBox('live', {}, scene);
    live.material = sources[0]!.material;
    const intended = hideTile(world);
    const count = scene.meshes.length;
    const materials = scene.materials.length;
    let time = 0;
    const budget = new TileBudget(scene, () => 1, {
      now: () => time++,
      nextFrame: async () => {
        if (scene.meshes.length > count) throw new Error('cancelled');
      },
    });
    await expect(mergeOutdoorBatchesIncremental(scene, world, budget, intended)).rejects.toThrow(
      'cancelled',
    );
    expect(scene.meshes.length).toBe(count);
    expect(scene.materials.length).toBe(materials);
    expect(live.isVisible).toBe(true);
    expect(live.isDisposed()).toBe(false);
    expect(scene.materials).toContain(live.material!);
    expect(sources.every(m => !m.isDisposed() && !m.isVisible)).toBe(true);
  } finally {
    fixture.dispose();
  }
});
