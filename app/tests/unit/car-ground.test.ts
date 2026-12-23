import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import type { CarModelSpec } from '../../src/traffic/car-catalog';
import { MAX_TILT_RAD, SURFACE_CLEARANCE_M, WHEEL_INSET_M } from '../../src/drive/car-ground';
import { placeParkedCars, writeParkedMatrix } from '../../src/drive/parked-placement';
import { createSurfaceIndex } from '../../src/drive/surface-index';

const SHA = 'e'.repeat(64);
const SPECS: CarModelSpec[] = [
  {
    id: 'vaz2107',
    name: 'vaz2107',
    file: 'vaz2107.glb',
    kind: 'sedan',
    role: 'car',
    length: 4.145,
    width: 1.5,
    height: 1.45,
    triangles: 3800,
    bytes: 300_000,
    sha256: SHA,
    credits: 'Author, CC BY 4.0',
  },
];

const engines: NullEngine[] = [];
const scenes: Scene[] = [];
afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
});

function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

/** Flat/tilted quad mesh with a material name the surface index recognises. */
function groundMesh(
  scene: Scene,
  name: string,
  materialName: string,
  height: (x: number, z: number) => number,
): Mesh {
  const mesh = new Mesh(name, scene);
  const half = 30;
  const positions = [
    -half,
    height(-half, -half),
    -half,
    half,
    height(half, -half),
    -half,
    half,
    height(half, half),
    half,
    -half,
    height(-half, half),
    half,
  ];
  const data = new VertexData();
  data.positions = positions;
  data.indices = [0, 1, 2, 0, 2, 3];
  data.applyToMesh(mesh);
  mesh.material = new StandardMaterial(materialName, scene);
  return mesh;
}

function transformPoint(
  matrix: Float32Array,
  x: number,
  y: number,
  z: number,
): [number, number, number] {
  return [
    x * matrix[0]! + y * matrix[4]! + z * matrix[8]! + matrix[12]!,
    x * matrix[1]! + y * matrix[5]! + z * matrix[9]! + matrix[13]!,
    x * matrix[2]! + y * matrix[6]! + z * matrix[10]! + matrix[14]!,
  ];
}

/** World positions of the wheel bottoms at the four inset footprint corners. */
function wheelBottoms(
  placement: { length: number; width: number; sx: number; sz: number },
  matrix: Float32Array,
): [number, number, number][] {
  const halfW = placement.width / 2 - WHEEL_INSET_M;
  const halfL = placement.length / 2 - WHEEL_INSET_M;
  const corners: [number, number][] = [
    [-halfW, -halfL],
    [halfW, -halfL],
    [-halfW, halfL],
    [halfW, halfL],
  ];
  return corners.map(([u, v]) => transformPoint(matrix, u / placement.sx, 0, v / placement.sz));
}

describe('M1: cars rest on the rendered ground surface', () => {
  test('a road mesh raised 0.3 m above the DEM lifts the wheels onto the road', () => {
    const scene = sceneFor();
    const roadY = 10.3;
    const road = groundMesh(scene, 'road', 'road_major', () => roadY);
    const surface = createSurfaceIndex();
    expect(surface.addTile('t0', [road])).not.toBeNull();
    const placements = placeParkedCars(
      [[0, 0, 0, 1, 4.52, 1.78]],
      SPECS,
      () => 10,
      (x, z) => surface.heightAt(x, z),
    );
    expect(placements).toHaveLength(1);
    const placement = placements[0]!;
    const matrix = new Float32Array(16);
    writeParkedMatrix(matrix, 0, placement);
    for (const [, y] of wheelBottoms(placement, matrix)) {
      expect(y).toBeGreaterThanOrEqual(roadY - 0.005);
      expect(y).toBeLessThanOrEqual(roadY + SURFACE_CLEARANCE_M + 0.005);
    }
    expect(placement.pitch).toBeCloseTo(0, 6);
    expect(placement.roll).toBeCloseTo(0, 6);
  });

  test('a car on a sloped road pitches to the slope and no wheel sinks', () => {
    const scene = sceneFor();
    const slope = 0.08;
    const road = groundMesh(scene, 'road', 'road_dirt', (_x, z) => 10 + slope * z);
    const surface = createSurfaceIndex();
    surface.addTile('t0', [road]);
    // tz = -1 points the nose at -z (yaw = 0), so the rear (+z) is uphill.
    const placements = placeParkedCars(
      [[0, 0, 0, -1, 4.52, 1.78]],
      SPECS,
      () => 10,
      (x, z) => surface.heightAt(x, z),
    );
    const placement = placements[0]!;
    const slopeAngle = Math.atan(slope);
    expect(Math.abs(placement.pitch - slopeAngle)).toBeLessThan((0.5 * Math.PI) / 180);
    const matrix = new Float32Array(16);
    writeParkedMatrix(matrix, 0, placement);
    for (const [, y, z] of wheelBottoms(placement, matrix)) {
      expect(y).toBeGreaterThanOrEqual(10 + slope * z - 0.005);
    }
  });

  test('buildings, props, water and other cars are excluded from surface picks', () => {
    const scene = sceneFor();
    const road = groundMesh(scene, 'road', 'road_major', () => 10.3);
    const building = groundMesh(scene, 'building', 'building_default', () => 18);
    const car = groundMesh(scene, 'car', 'car_red', () => 19);
    const water = groundMesh(scene, 'water', 'water', () => 17);
    const surface = createSurfaceIndex();
    surface.addTile('t0', [road, building, car, water]);
    expect(surface.heightAt(0, 0)).toBeCloseTo(10.3, 6);
  });

  test('tilt is clamped to 8 degrees on steep terrain', () => {
    const scene = sceneFor();
    const steep = groundMesh(scene, 'road', 'road_major', (_x, z) => 10 + 0.4 * z);
    const surface = createSurfaceIndex();
    surface.addTile('t0', [steep]);
    const [placement] = placeParkedCars(
      [[0, 0, 0, 1, 4.52, 1.78]],
      SPECS,
      () => 10,
      (x, z) => surface.heightAt(x, z),
    );
    expect(Math.abs(placement!.pitch)).toBeLessThanOrEqual(MAX_TILT_RAD);
  });
});
