import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { RoadHoles } from '../../src/drive/potholes';
import type { SurfaceHeightSource } from '../../src/drive/surface-index';
import type { RoadSpots } from '../../src/render/city/ground/road-spots';
import { createPuddleDecals } from '../../src/weather/puddle-decals';
import {
  BROKEN_EDGE,
  buildRoadSpots,
  PUDDLES_FROM_WET,
  type RoadSpotMesh,
} from '../../src/weather/road-spots';

const grade: SurfaceHeightSource = {
  kindAt: () => 'asphalt',
  heightAt: (x, z) => 12 + x * 0.02 + z * 0.08,
};
const hole = { x: 2, z: 4, radius: 0.69, depth: 0.097 };
const holes: RoadHoles = {
  inCell: (x, z) => (x === 0 && z === 0 ? hole : null),
  depthAt: (x, z) => (Math.hypot(x - hole.x, z - hole.z) <= hole.radius ? hole.depth : 0),
};

test('a pothole follows the road grade and matches the wheel simulation at its centre', () => {
  const {
    indices,
    positions,
    uvs,
    holes: shape,
  } = buildRoadSpots(grade, holes, 24, 0, 0, 0, false);
  const corners = positions.length / 3;
  expect(corners).toBeGreaterThan(3);
  expect(indices.length).toBe((corners - 1) * 3);
  expect(Math.max(...indices)).toBe(corners - 1);
  const rim = hole.radius * BROKEN_EDGE;
  const lift = positions.at(-2)! - grade.heightAt(hole.x, hole.z)!;
  expect(lift).toBeGreaterThan(0);
  expect(lift).toBeLessThan(hole.depth);
  for (let i = 0; i < corners; i++) {
    const x = positions[i * 3]!,
      y = positions[i * 3 + 1]!,
      z = positions[i * 3 + 2]!;
    expect(x).toBeCloseTo(hole.x + rim * uvs[i * 2]!);
    expect(z).toBeCloseTo(hole.z + rim * uvs[i * 2 + 1]!);
    expect(y).toBeCloseTo(grade.heightAt(x, z)! + lift);
    expect(shape[i * 3 + 2]).toBe(hole.radius);
    expect(shape[i * 3 + 1]! * shape[i * 3 + 2]!).toBeCloseTo(holes.depthAt(hole.x, hole.z));
  }
  expect(uvs.slice(-2)).toEqual([0, 0]);
  expect(buildRoadSpots(grade, holes, 24, 0, 0, 1, true).positions).toEqual(positions);
});

test('one visible batch follows rain, winter, renderer changes and interior transitions', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const mesh = createPuddleDecals(scene, grade, 45, () => holes);
  const uploads: RoadSpotMesh[] = [];
  const layer: RoadSpots = {
    visible: false,
    raining: false,
    ready: () => true,
    dispose: () => {},
    replace(data) {
      uploads.push(data);
    },
  };
  const at = { x: 0, z: 0 };
  try {
    mesh.update(at, 0, 0, 1, false, layer);
    expect(uploads.length).toBe(1);
    expect(layer.visible).toBeTrue();
    expect(scene.meshes.length).toBe(0);
    mesh.update(at, 0.12, PUDDLES_FROM_WET - 0.01, 1, false, layer);
    expect(uploads.length).toBe(1);
    mesh.update(at, 0.12, PUDDLES_FROM_WET, 1, false, layer);
    expect(uploads.length).toBe(2);
    expect(uploads[1]!.indices.length).toBeGreaterThan(uploads[0]!.indices.length);
    mesh.update(at, 0.1, 1, 1, true, layer);
    expect(uploads[2]!).toEqual(uploads[0]!);
    mesh.update(null, 0.1, 0, 1, true, layer);
    expect(layer.visible).toBeFalse();
    mesh.update(at, 0.1, 0, 1, true);
    expect(scene.meshes.length).toBe(1);
    expect(scene.meshes[0]!.isEnabled()).toBeTrue();
    mesh.update(at, 0.1, 0, 1, true, layer);
    expect(scene.meshes[0]!.isEnabled()).toBeFalse();
    expect(layer.visible).toBeTrue();
    expect(uploads.length).toBe(4);
    mesh.update({ x: 100, z: 100 }, 0.1, 0, 1, true, layer);
    expect(layer.visible).toBeFalse();
    mesh.update(at, 0.1, 0, 1, true, layer);
    expect(layer.visible).toBeTrue();
  } finally {
    mesh.dispose();
    expect(layer.visible).toBeFalse();
    expect(scene.meshes.length).toBe(0);
    scene.dispose();
    engine.dispose();
  }
});
