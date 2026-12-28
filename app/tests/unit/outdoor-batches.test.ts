import { describe, expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import {
  mergeOutdoorBatches,
  PARKED_CARS_MESH,
  type BatchableWorld,
} from '../../src/render/outdoor-batches';
import { assertRebuiltMesh, snapshotMesh } from './geometry-helpers';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { card, setup, texture } from './outdoor-batches.fixture';

function colorAt(mesh: AbstractMesh, index: number): number[] {
  const colors = mesh.getVerticesData(VertexBuffer.ColorKind)!;
  return [colors[index * 4]!, colors[index * 4 + 1]!, colors[index * 4 + 2]!];
}

describe('outdoor material batching', () => {
  test('merges per tile and bakes material tints into vertex colours', () => {
    const fixture = setup();
    // Snapshot through the production boundary first: the merge disposes its
    // sources, and disposed meshes cannot be read afterwards.
    const snapshots = fixture.sources.map(source => snapshotMesh(source));
    try {
      const stats = mergeOutdoorBatches(fixture.scene, fixture.world);

      expect(stats.merged).toBe(4);
      expect(stats.batches).toBe(2);
      expect(stats.kept).toBe(1);
      expect(fixture.world.outdoorRevision).toBe(1);
      expect(fixture.world.outdoorMeshes.length).toBe(3);
      expect(fixture.world.staticMeshes).toContain(fixture.room);

      const batches = fixture.world.outdoorMeshes.filter(mesh =>
        mesh.name.startsWith('outdoor/batch/'),
      );
      expect(batches.length).toBe(2);
      for (const batch of batches) {
        expect(batch.getTotalVertices()).toBe(48);
        expect(batch.getTotalIndices()).toBe(72);
        expect(batch.isVerticesDataPresent(VertexBuffer.ColorKind)).toBe(true);
        expect(batch.isVerticesDataPresent(VertexBuffer.UVKind)).toBe(true);
        expect(batch.getBoundingInfo().boundingSphere.radius).toBeGreaterThan(0);
        const material = batch.material as StandardMaterial;
        expect(material.diffuseColor.equals(Color3.White())).toBe(true);
        expect(material.diffuseTexture?.name).toBe('foliage');
      }

      const c0 = batches.find(batch => batch.name.includes('/c0_0/'))!;
      const red = colorAt(c0, 0);
      const blue = colorAt(c0, 24);
      for (const [got, want] of [
        [red, [0.5, 0.25, 0.125]],
        [blue, [0.1, 0.2, 0.3]],
      ] as const) {
        for (let i = 0; i < 3; i++) expect(got[i]).toBeCloseTo(want[i]!, 5);
      }

      // Every source stays renderable inside its batch: orientation, normals,
      // UV presence, fresh bounds, carried material flags, frozen matrix.
      for (const snapshot of snapshots) {
        const tile = snapshot.name.match(/c\d+_\d+/)?.[0];
        expect(tile).toBeDefined();
        const batch = batches.find(candidate => candidate.name.includes(`/${tile}/`));
        expect(batch).toBeDefined();
        assertRebuiltMesh(snapshot, batch as Mesh, { colors: true });
      }

      for (const source of fixture.sources) expect(source.isDisposed()).toBe(true);
      expect(fixture.room.isDisposed()).toBe(false);
      expect(fixture.blend.isDisposed()).toBe(false);
      expect(fixture.world.outdoorMeshes).toContain(fixture.blend);
    } finally {
      fixture.dispose();
    }
  });

  test('does nothing when there is nothing to merge', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const single = card(
        scene,
        'static/vegetation/c0_0/only',
        Color3.White(),
        texture(scene, 'x'),
      );
      const world: BatchableWorld = {
        staticMeshes: [single],
        outdoorMeshes: [single],
        outdoorRevision: 0,
      };
      const stats = mergeOutdoorBatches(scene, world);
      expect(stats).toEqual({ merged: 0, batches: 0, kept: 1 });
      expect(world.outdoorRevision).toBe(0);
      expect(single.isDisposed()).toBe(false);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('keeps the loader side orientation on the batch', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      // The glTF loader points every mesh at the scene handedness; a fresh Mesh
      // defaults to the opposite, which would cull the whole batch (lost plaza).
      const diffuse = texture(scene, 'asphalt');
      const first = card(scene, 'static/yard/c0_1/first', new Color3(0.5, 0.55, 0.58), diffuse);
      const second = card(scene, 'static/yard/c0_1/second', new Color3(0.5, 0.55, 0.58), diffuse);
      for (const mesh of [first, second]) {
        mesh.sideOrientation = Material.CounterClockWiseSideOrientation;
      }
      const world: BatchableWorld = {
        staticMeshes: [first, second],
        outdoorMeshes: [first, second],
        outdoorRevision: 0,
      };
      const snapshots = [first, second].map(mesh => snapshotMesh(mesh));
      const stats = mergeOutdoorBatches(scene, world);

      expect(stats).toEqual({ merged: 2, batches: 1, kept: 0 });
      const batch = world.outdoorMeshes.find(mesh => mesh.name.startsWith('outdoor/batch/'))!;
      expect((batch as Mesh).sideOrientation).toBe(Material.CounterClockWiseSideOrientation);
      for (const snapshot of snapshots) {
        assertRebuiltMesh(snapshot, batch as Mesh, { colors: true });
      }
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('merges baked city parked-car parts into one tagged batch per tile', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      // Same untextured material family and bucket: plain untextured meshes would merge, but
      // car_* parts must stay separate with their names/materials for parked-mask.ts.
      const box = (name: string, color: Color3): Mesh => {
        const mesh = CreateBox(name, { size: 2 }, scene);
        const material = new StandardMaterial(`${name}-mat`, scene);
        material.diffuseColor = color;
        mesh.material = material;
        return mesh;
      };
      const red = box('static/okhtyrka/car_red', new Color3(0.45, 0.08, 0.06));
      const blue = box('static/okhtyrka/car_blue', new Color3(0.07, 0.15, 0.35));
      const wallA = box('static/yard/wall_a', new Color3(0.5, 0.5, 0.5));
      const wallB = box('static/yard/wall_b', new Color3(0.4, 0.4, 0.4));
      const world: BatchableWorld = {
        staticMeshes: [red, blue, wallA, wallB],
        outdoorMeshes: [red, blue, wallA, wallB],
        outdoorRevision: 0,
      };
      const stats = mergeOutdoorBatches(scene, world);
      // Walls merge together; the parked car parts merge once, colour-baked, with part ranges.
      expect(stats).toEqual({ merged: 4, batches: 2, kept: 0 });
      expect(red.isDisposed()).toBe(true);
      expect(blue.isDisposed()).toBe(true);
      const parked = world.outdoorMeshes.find(mesh => mesh.name === PARKED_CARS_MESH);
      expect(parked).toBeDefined();
      expect(parked!.isVerticesDataPresent(VertexBuffer.ColorKind)).toBe(true);
      expect(parked!.getTotalVertices()).toBe(48);
      expect((parked!.metadata as { parkedParts?: unknown[] }).parkedParts).toEqual([
        { part: 'car_red', start: 0, count: 24 },
        { part: 'car_blue', start: 24, count: 24 },
      ]);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('merges car_beige and car_brown into parked-parts and never merges water meshes', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const box = (name: string, color: Color3, materialName = `${name}-mat`): Mesh => {
        const mesh = CreateBox(name, { size: 2 }, scene);
        const material = new StandardMaterial(materialName, scene);
        material.diffuseColor = color;
        mesh.material = material;
        return mesh;
      };
      const beige = box('static/okhtyrka/car_beige', new Color3(0.6, 0.55, 0.42));
      const brown = box('static/okhtyrka/car_brown', new Color3(0.27, 0.14, 0.075));
      const waterA = box('static/okhtyrka/water', Color3.Black(), 'water');
      const waterB = box('static/okhtyrka/c0_0/water', Color3.Black(), 'water');
      const world: BatchableWorld = {
        staticMeshes: [beige, brown, waterA, waterB],
        outdoorMeshes: [beige, brown, waterA, waterB],
        outdoorRevision: 0,
      };
      const stats = mergeOutdoorBatches(scene, world);
      expect(stats).toEqual({ merged: 2, batches: 1, kept: 2 });
      const parked = world.outdoorMeshes.find(mesh => mesh.name === PARKED_CARS_MESH);
      expect(parked).toBeDefined();
      expect((parked!.metadata as { parkedParts?: unknown[] }).parkedParts).toEqual([
        { part: 'car_beige', start: 0, count: 24 },
        { part: 'car_brown', start: 24, count: 24 },
      ]);
      expect(waterA.isDisposed()).toBe(false);
      expect(waterB.isDisposed()).toBe(false);
      expect(world.outdoorMeshes).toContain(waterA);
      expect(world.outdoorMeshes).toContain(waterB);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('uses 16-bit indices up to 65,535 vertices and 32-bit ones above', () => {
    const engine = new NullEngine();
    engine.getCaps().uintIndices = true;
    const scene = new Scene(engine);
    try {
      const material = new StandardMaterial('wall', scene);
      /** Triangles without shared corners: as many indices as vertices. */
      const soup = (name: string, vertices: number): Mesh => {
        const mesh = new Mesh(`static/yard/c0_0/${name}`, scene);
        const data = new VertexData();
        data.positions = Float32Array.from({ length: vertices * 3 }, (_, i) => (i * 7) % 100);
        data.normals = new Float32Array(vertices * 3).fill(1);
        data.indices = Uint32Array.from({ length: vertices }, (_, i) => i);
        data.applyToMesh(mesh);
        mesh.material = material;
        return mesh;
      };
      const merge = (first: number, second: number) => {
        const meshes = [soup('first', first), soup('second', second)];
        const world: BatchableWorld = {
          staticMeshes: meshes,
          outdoorMeshes: meshes,
          outdoorRevision: 0,
        };
        expect(mergeOutdoorBatches(scene, world).batches).toBe(1);
        const indices = world.outdoorMeshes[0]!.getIndices()!;
        // Every triangle still points at its own corners.
        expect(indices.length).toBe(first + second);
        expect(Array.from(indices).every((value, i) => value === i)).toBe(true);
        return indices;
      };
      // Index 65,535 is the primitive restart of WebGL 2, so it must never appear in 16 bits.
      const short = merge(32_766, 32_769);
      expect(short).toBeInstanceOf(Uint16Array);
      expect(short.at(-1)).toBe(65_534);
      expect(merge(32_769, 32_769)).toBeInstanceOf(Uint32Array);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('does not merge meshes with different side orientations', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const diffuse = texture(scene, 'asphalt');
      const clockwise = card(scene, 'static/yard/c0_1/clockwise', Color3.White(), diffuse);
      const counter = card(scene, 'static/yard/c0_1/counter', Color3.White(), diffuse);
      clockwise.sideOrientation = Material.ClockWiseSideOrientation;
      counter.sideOrientation = Material.CounterClockWiseSideOrientation;
      const world: BatchableWorld = {
        staticMeshes: [clockwise, counter],
        outdoorMeshes: [clockwise, counter],
        outdoorRevision: 0,
      };
      const stats = mergeOutdoorBatches(scene, world);

      expect(stats).toEqual({ merged: 0, batches: 0, kept: 2 });
      expect(world.outdoorRevision).toBe(0);
      expect(clockwise.isDisposed()).toBe(false);
      expect(counter.isDisposed()).toBe(false);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
