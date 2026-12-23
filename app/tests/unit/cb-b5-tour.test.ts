import { afterEach, expect, test } from 'bun:test';
import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Culling/ray';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { createBakeTour, type BakeTour } from '../../src/build/bake-tour';
import type { DriveSurface } from '../../src/drive/drive';
import { createWaterField } from '../../src/drive/water-field';

const engines: NullEngine[] = [];
afterEach(() => {
  for (const engine of engines.splice(0)) engine.dispose();
});

function setup() {
  const engine = new NullEngine();
  engines.push(engine);
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const editor = new TargetCamera('editor', new Vector3(10, 40, 20), scene);
  return { scene, editor };
}

const origin = { x: 0, z: 0, yaw: 0 };

function surface(extra: Partial<DriveSurface> = {}): DriveSurface {
  return {
    spawn: { x: 60, z: 60, yaw: 1 },
    terrain: {
      x0: -80,
      z0: -80,
      cell: 40,
      n: 4,
      heights: Array.from({ length: 5 }, () => Array<number>(5).fill(3)),
    },
    buildings: [],
    roads: [
      [
        'residential',
        [
          [0, 30],
          [0, -30],
        ],
      ],
    ],
    ...extra,
  };
}

function rect(minX: number, minZ: number, maxX: number, maxZ: number): number[] {
  return [minX, minZ, maxX, minZ, maxX, maxZ, minX, maxZ, 3, 10];
}

function advance(tour: BakeTour, frames: number, ...codes: string[]) {
  const keys = new Set(codes);
  for (let i = 0; i < frames; i++) tour.update(1 / 60, keys);
  return tour.pose();
}

test('walk snaps to the nearest street, faces along it and follows pointer and physical keys', () => {
  const { scene, editor } = setup();
  const tour = createBakeTour(scene, surface(), 'walk', { x: 4, z: 7, yaw: Math.PI });
  expect(tour.pose()).toMatchObject({ x: 0, z: 7, speed: 0 });
  expect(Math.abs(tour.pose().yaw)).toBeCloseTo(Math.PI);
  expect(scene.activeCamera).not.toBe(editor);
  expect(scene.activeCamera!.position.y - tour.pose().y).toBeCloseTo(1.7);

  expect(advance(tour, 30, 'ArrowUp').z).toBeCloseTo(9);
  expect(advance(tour, 1, 'KeyW', 'ShiftRight').speed).toBeCloseTo(7);
  expect(advance(tour, 1, 'w').speed).toBe(0);
  const pose = tour.pose();
  tour.look(100, -100);
  expect(tour.pose().yaw).not.toBe(pose.yaw);
  const view = scene.activeCamera!.getForwardRay().direction;
  expect(view.y).toBeGreaterThan(0);
  expect(advance(tour, 12, 'KeyW').x).toBeLessThan(pose.x);
  tour.dispose();
  expect(scene.activeCamera).toBe(editor);
});

test('both tours stop at a thin building wall, and the car can reverse', () => {
  for (const kind of ['walk', 'drive'] as const) {
    const { scene } = setup();
    const tour = createBakeTour(
      scene,
      surface({ buildings: [rect(-15, -6.6, 15, -6)] }),
      kind,
      origin,
    );
    const blocked = advance(tour, 240, 'KeyW', 'ShiftLeft');
    expect(blocked.z).toBeLessThan(-3);
    expect(blocked.z).toBeGreaterThan(-6);
    expect(blocked.speed).toBeCloseTo(0);
    const reverse = advance(tour, 30, 'ArrowDown');
    expect(reverse.z).toBeGreaterThan(blocked.z);
    if (kind === 'drive') expect(reverse.speed).toBeLessThan(0);
    tour.dispose();
  }
});

test('a parked car blocks the street projection but leaves a nearby aligned start', () => {
  const { scene } = setup();
  const tour = createBakeTour(scene, surface({ cars: [[0, 0, 0, 1, 4.2, 1.8]] }), 'drive', origin);
  const pose = tour.pose();
  expect(pose.x).toBe(0);
  expect(Math.abs(pose.z)).toBeGreaterThan(3);
  expect(Math.abs(pose.z)).toBeLessThan(6);
  expect(pose.yaw).toBeCloseTo(0);
  tour.dispose();
});

test('drive uses a chase camera and disposes only its own scene resources', () => {
  const { scene, editor } = setup();
  const originalMesh = new Mesh('editor-object', scene);
  const originalCameras = [editor];
  scene.activeCameras = originalCameras;
  const before = [scene.materials.length, scene.multiMaterials.length, scene.textures.length];
  const tour = createBakeTour(scene, surface(), 'drive', origin);
  const camera = scene.activeCamera!;
  expect(scene.activeCameras).toEqual([camera]);
  expect(camera.position.z).toBeGreaterThan(tour.pose().z);
  expect(scene.meshes.some(mesh => mesh.name.startsWith('hero-car/'))).toBe(true);
  const pose = advance(tour, 35, 'KeyW', 'ArrowRight');
  expect(pose.x).toBeGreaterThan(0);
  expect(pose.yaw).toBeLessThan(0);
  tour.look(100, 100);
  expect(tour.pose()).toEqual(pose);
  tour.dispose();
  tour.dispose();
  expect(scene.activeCamera).toBe(editor);
  expect(scene.activeCameras).toBe(originalCameras);
  expect(scene.cameras).toEqual([editor]);
  expect(scene.meshes).toEqual([originalMesh]);
  expect(scene.transformNodes).toHaveLength(0);
  expect([scene.materials.length, scene.multiMaterials.length, scene.textures.length]).toEqual(
    before,
  );
});

test('a legacy surface without roads uses nearby dry ground and rejects a flooded start', () => {
  const { scene, editor } = setup();
  const legacy = surface({ roads: undefined });
  const target = { x: 5, z: 5, yaw: 1 };
  const tour = createBakeTour(scene, legacy, 'walk', target);
  expect(tour.pose()).toMatchObject(target);
  tour.dispose();

  const water = MeshBuilder.CreateGround(
    'static/okhtyrka/water',
    { width: 140, height: 140 },
    scene,
  );
  water.position.y = 10;
  expect(() => createBakeTour(scene, legacy, 'drive', target)).toThrow(
    'Поруч немає безпечного місця',
  );
  expect(scene.cameras).toEqual([editor]);
  expect(scene.activeCamera).toBe(editor);
  expect(scene.meshes).toEqual([water]);
});

test('a bridge deck provides dry support above the loaded river for either mode', () => {
  const { scene } = setup();
  const water = MeshBuilder.CreateGround(
    'static/okhtyrka/water',
    { width: 100, height: 100 },
    scene,
  );
  water.position.y = 5;
  const bridge = surface({ bridges: [[4, 0, -25, 7, 0, 25, 7]] });

  for (const kind of ['walk', 'drive'] as const) {
    const tour = createBakeTour(scene, bridge, kind, origin);
    const start = tour.pose();
    expect(start).toMatchObject({ x: 0, z: 0 });
    expect(start.y).toBeGreaterThanOrEqual(7);
    expect(advance(tour, 30, 'KeyW').z).toBeLessThan(-1);
    expect(tour.pose().y).toBeCloseTo(start.y);
    tour.dispose();
  }
});

test('drive respects a live level-crossing arm and continues once it lifts', () => {
  const { scene } = setup();
  let down = true;
  const armZ = -8;
  const tour = createBakeTour(scene, surface(), 'drive', origin, {
    obstacles: {
      forEachArm(minX, minZ, maxX, maxZ, visit) {
        if (minZ <= armZ && maxZ >= armZ && minX <= 5 && maxX >= -5) {
          visit(0, 'crossing', -5, armZ, 5, armZ, down);
        }
      },
      onDeck: (_slot, _x, z) => z < armZ && z > -14,
    },
  });
  const blocked = advance(tour, 120, 'KeyW', 'ShiftLeft');
  expect(blocked.z).toBeLessThan(-5);
  expect(blocked.z).toBeGreaterThan(armZ);
  expect(blocked.speed).toBe(0);

  down = false;
  expect(advance(tour, 60, 'KeyW').z).toBeLessThan(armZ);
  tour.dispose();
});

test('drive reacts to water streamed during a tour and leaves the shared field intact', () => {
  const { scene } = setup();
  const water = createWaterField();
  const tour = createBakeTour(scene, surface(), 'drive', origin, { water });
  const river = new Float32Array([-20, 5, -8, 20, 5, -8, 0, 5, -40]);
  water.addTile('river', river);

  const blocked = advance(tour, 120, 'KeyW');
  expect(blocked.z).toBeLessThan(-5);
  expect(blocked.z).toBeGreaterThan(-8);
  expect(blocked.speed).toBe(0);

  water.removeTile('river');
  expect(advance(tour, 60, 'KeyW').z).toBeLessThan(-8);
  water.addTile('river', river);
  tour.dispose();
  expect(water.surfaceAt(0, -10)).toBeCloseTo(5);
  expect(water.triangleCount()).toBe(1);
});

test('drive fits the car to the current rendered surface, including pitch and roll', () => {
  const { scene } = setup();
  let elevation = 6;
  const tour = createBakeTour(scene, surface(), 'drive', origin, {
    ground: { heightAt: (x, z) => elevation + 0.05 * x + 0.08 * z },
  });
  expect(tour.pose().y).toBeCloseTo(6.01);
  const car = scene.getMeshByName('hero-car/sedan-0')!;
  expect(car.rotation.x).toBeCloseTo(Math.atan(0.08));
  expect(car.rotation.z).toBeCloseTo(Math.atan(0.05));

  elevation = 8;
  expect(advance(tour, 1).y).toBeCloseTo(8.01);
  tour.dispose();
});
