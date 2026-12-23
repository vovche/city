// The flat box index must answer exactly what scene.pickWithRay answers.
import { afterEach, describe, expect, test } from 'bun:test';
import { Ray } from '@babylonjs/core/Culling/ray';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateLines } from '@babylonjs/core/Meshes/Builders/linesBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import { createGroundPickIndex } from '../../src/render/ground-pick-index';
import { classifyGroundKind, createGroundProbe } from '../../src/render/pedestrian-ground';

const HALF_AREA_M = 60;
const CELL_M = 0.5;
/** Cells between two compared ones: a prime step walks over all edges in the end. */
const GRID_STEP = 5;
const MATERIALS = ['road_minor', 'sidewalk', 'green_grass', 'terrain', 'roof_slate', 'water'];

const engines: NullEngine[] = [];
afterEach(() => engines.splice(0).forEach(engine => engine.dispose()));

function randomizer(seed: number): () => number {
  let a = seed;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 2 ** 32;
  };
}

function setup(seed = 1, origin = 0) {
  const engine = new NullEngine();
  engine.getCaps().instancedArrays = true;
  engines.push(engine);
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const random = randomizer(seed);
  const between = (min: number, max: number) => min + (max - min) * random();
  const materials = MATERIALS.map(name => new StandardMaterial(name, scene));
  const accepts = (mesh: AbstractMesh): boolean =>
    mesh.isEnabled() &&
    mesh.isVisible &&
    !!mesh.material &&
    classifyGroundKind(mesh.material.name) !== 'none';
  let made = 0;
  /** A bumpy 4 x 4 patch; neighbours share heights so that coplanar overlaps happen. */
  function patch(material = materials[made % materials.length]!): Mesh {
    const size = between(4, 40);
    const flat = random() < 0.4;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= 4; i++)
      for (let j = 0; j <= 4; j++) {
        positions.push((i / 4 - 0.5) * size, flat ? 0 : between(-0.4, 0.4), (j / 4 - 0.5) * size);
        if (i === 4 || j === 4) continue;
        const n = i * 5 + j;
        indices.push(n, n + 1, n + 5, n + 1, n + 6, n + 5);
      }
    const mesh = new Mesh(`m${made++}`, scene);
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.applyToMesh(mesh, true);
    mesh.material = material;
    mesh.position.set(
      origin + between(-HALF_AREA_M, HALF_AREA_M),
      Math.round(between(0, 2)),
      origin + between(-HALF_AREA_M, HALF_AREA_M),
    );
    return mesh;
  }
  const freeze = (mesh: Mesh): Mesh => {
    mesh.freezeWorldMatrix();
    mesh.doNotSyncBoundingInfo = true;
    return mesh;
  };
  const index = createGroundPickIndex(scene, accepts);
  const ray = new Ray(Vector3.Zero(), new Vector3(0, -1, 0), 2400);
  /** Compares every cell of the area; returns how many hit something. */
  function compare(): number {
    let hits = 0;
    const cells = HALF_AREA_M / CELL_M;
    for (let ix = -cells; ix <= cells; ix += GRID_STEP)
      for (let iz = -cells; iz <= cells; iz += GRID_STEP) {
        ray.origin.set(origin + ix * CELL_M, 1200, origin + iz * CELL_M);
        // The index goes first: Babylon's pick would refresh matrices for it.
        const found = index.pick(ray);
        const wanted = scene.pickWithRay(ray, accepts)!;
        const same =
          (found?.hit ?? false) === wanted.hit &&
          (found?.pickedMesh ?? null) === wanted.pickedMesh &&
          (found?.pickedPoint?.y ?? null) === (wanted.pickedPoint?.y ?? null);
        if (!same)
          throw new Error(
            `cell ${ix},${iz}: ${found?.pickedMesh?.name} ${found?.pickedPoint?.y}, ` +
              `Babylon ${wanted.pickedMesh?.name} ${wanted.pickedPoint?.y}`,
          );
        if (wanted.hit) hits++;
      }
    return hits;
  }
  const nextTask = () => new Promise<void>(done => setTimeout(done, 0));
  /** Unsignalled changes are looked for in a few meshes per task that picks. */
  async function lookAtAll(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      index.pick(ray);
      await nextTask();
    }
  }
  return {
    scene,
    random,
    between,
    materials,
    accepts,
    patch,
    freeze,
    index,
    ray,
    compare,
    nextTask,
    lookAtAll,
  };
}

type World = ReturnType<typeof setup>;

function tangledWorld(world: World, count = 90): Mesh[] {
  const { scene, between, patch, freeze } = world;
  const root = new TransformNode('mirrored', scene);
  root.scaling.x = -1;
  root.position.y = 0.5;
  const meshes: Mesh[] = [];
  for (let i = 0; i < count; i++) {
    const mesh = patch();
    if (i % 3 === 1) mesh.rotation.set(between(-0.6, 0.6), between(-3, 3), between(-0.6, 0.6));
    if (i % 4 === 1) mesh.scaling.set(between(0.2, 3), between(0.2, 3), between(-3, -0.2));
    if (i % 11 === 5) mesh.scaling.y = 0;
    if (i % 13 === 6) {
      mesh.parent = root;
      mesh.position.x *= -1;
    }
    if (i % 7 === 2) mesh.isVisible = false;
    if (i % 9 === 4) mesh.setEnabled(false);
    // Two in five keep moving; the frozen ones never sync their world bounds again.
    if (i % 5 > 1) freeze(mesh);
    meshes.push(mesh);
  }
  const box = CreateBox('box', { size: 9 }, scene);
  box.material = world.materials[1]!;
  meshes.push(freeze(box));
  return meshes;
}

/** These two pick many times; a CI runner needs longer than the default 5 s. */
const SLOW_RUNNER_MS = 30_000;

describe('ground pick index', () => {
  for (const [name, origin] of [
    ['at the origin', 0],
    ['far from it', 9000],
  ] as const)
    test(`matches Babylon for hidden, scaled, frozen and moving meshes ${name}`, () => {
      const world = setup(7, origin);
      tangledWorld(world);
      expect(world.compare()).toBeGreaterThan(1000);
    });

  test('coplanar surfaces: the earlier mesh wins, also after the list changed', async () => {
    const world = setup(3);
    const slabs = [1, 0, 3].map(at => {
      const slab = CreateBox(`slab${at}`, { width: 50, depth: 50, height: 1 }, world.scene);
      slab.material = world.materials[at]!;
      return world.freeze(slab);
    });
    const top = () => {
      world.ray.origin.set(0, 1200, 0);
      return world.index.pick(world.ray)?.pickedMesh?.name;
    };
    expect(top()).toBe('slab1');
    world.compare();
    slabs[0]!.dispose();
    expect(top()).toBe('slab0');
    const again = CreateBox('again', { width: 50, depth: 50, height: 1 }, world.scene);
    again.material = world.materials[1]!;
    expect(top()).toBe('slab0');
    await world.nextTask();
    world.compare();
  });

  test('sees added, removed, hidden and shown meshes at once', () => {
    const world = setup(11);
    const meshes = tangledWorld(world);
    world.compare();
    for (let round = 0; round < 6; round++) {
      for (let i = 0; i < 5; i++)
        meshes.splice(Math.floor(world.random() * meshes.length), 1)[0]!.dispose();
      // As many again, so that the length alone tells nothing.
      for (let i = 0; i < 5; i++) meshes.push(world.freeze(world.patch()));
      for (const mesh of meshes) {
        if (world.random() < 0.1) mesh.isVisible = !mesh.isVisible;
        if (world.random() < 0.1) mesh.setEnabled(!mesh.isEnabled());
        if (world.random() < 0.1) mesh.material = world.materials[round]!;
        if (!mesh.isWorldMatrixFrozen) mesh.position.x += world.between(-3, 3);
      }
      world.compare();
    }
  });

  test(
    'follows a frozen mesh that is frozen elsewhere, thawed or moved, in the same task',
    () => {
      const world = setup(5);
      const meshes = tangledWorld(world).filter(mesh => mesh.isWorldMatrixFrozen);
      world.compare();
      const some = () => meshes[Math.floor(world.random() * meshes.length)]!;
      for (let round = 0; round < 5; round++) {
        const moved = some();
        moved.position.x += 9;
        moved.freezeWorldMatrix();
        const thawed = some();
        thawed.unfreezeWorldMatrix();
        thawed.position.z -= 12;
        world.compare();
        thawed.position.z += 20;
        world.compare();
      }
    },
    SLOW_RUNNER_MS,
  );

  test(
    'follows changes of a frozen mesh that nobody signals',
    async () => {
      const world = setup(5);
      const meshes = tangledWorld(world).filter(
        mesh => mesh.isWorldMatrixFrozen && world.accepts(mesh),
      );
      world.compare();
      const scaled = (mesh: Mesh, by: number) =>
        mesh.getVerticesData('position')!.map(value => value * by);
      const changes: ((mesh: Mesh) => void)[] = [
        mesh => mesh.freezeWorldMatrix(Matrix.Translation(world.between(-40, 40), 1, 0)),
        // Assigned while frozen: Babylon moves the mesh at the next matrix read.
        mesh => (mesh.position = new Vector3(world.between(-40, 40), 1, world.between(-40, 40))),
        mesh => (mesh.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), 1)),
        mesh => mesh.setVerticesData('position', scaled(mesh, 1.7), true),
        mesh => mesh.updateVerticesData('position', scaled(mesh, 1.5), true),
        mesh => mesh.thinInstanceAdd(Matrix.Translation(6, 0, 6)),
        mesh => {
          mesh.thinInstanceEnablePicking = true;
          mesh.thinInstanceAdd([Matrix.Identity(), Matrix.Translation(12, 0.2, -6)]);
        },
        mesh => (mesh.thinInstanceCount = 0),
      ];
      for (const change of changes) {
        for (let i = 0; i < 12; i++) change(meshes[Math.floor(world.random() * meshes.length)]!);
        await world.lookAtAll();
        world.compare();
        await world.lookAtAll();
        world.compare();
      }
    },
    SLOW_RUNNER_MS,
  );

  test('finds a frozen mesh at its assigned position before anything else moves it there', async () => {
    const world = setup(6);
    const slab = CreateBox('slab', { size: 4 }, world.scene);
    slab.material = world.materials[1]!;
    world.freeze(slab);
    await world.lookAtAll();
    // A ray through the old place would make Babylon move the slab.
    world.ray.origin.set(-50, 1200, -50);
    slab.position = new Vector3(30, 0, 30);
    await world.lookAtAll();
    world.ray.origin.set(30, 1200, 30);
    expect(world.index.pick(world.ray)?.pickedMesh).toBe(slab);
  });

  test('lines are hit beyond their bounds', () => {
    const world = setup(9);
    const line = CreateLines(
      'line',
      { points: [new Vector3(-20, 1, 1), new Vector3(20, 1, 1)] },
      world.scene,
    );
    line.intersectionThreshold = 2;
    line.material!.name = 'sidewalk';
    line.freezeWorldMatrix();
    line.doNotSyncBoundingInfo = true;
    expect(world.compare()).toBeGreaterThan(30);
  });
});

test('the ground probe keeps answering past its cache limit', () => {
  const world = setup(4);
  const slab = CreateBox('slab', { width: 400, depth: 400, height: 2 }, world.scene);
  slab.material = world.materials[1]!;
  world.freeze(slab);
  const probe = createGroundProbe(world.scene);
  for (let ix = -60; ix < 60; ix++)
    for (let iz = -60; iz < 60; iz++) {
      expect(probe.isWalkable(ix * CELL_M, iz * CELL_M)).toBe(true);
      if (iz % 20 === 0)
        expect(probe.surfaceYAt(ix * CELL_M + 0.2, iz * CELL_M + 0.1)).toBeCloseTo(1, 9);
    }
  expect(probe.isWalkable(-1000, 1000)).toBe(false);
  expect(probe.surfaceYAt(-1000, 1000)).toBeNull();
  // One corner of the cell is still on the slab.
  expect(probe.surfaceYAt(200.2, 200.2)).toBeCloseTo(1, 9);
});
