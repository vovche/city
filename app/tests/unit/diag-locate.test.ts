import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { parseCam } from '../../src/app/params';
import { forwardFromYawPitch, type CameraPose } from '../../src/camera/pose';
import {
  formatCamNumbers,
  formatCamPose,
  formatTargetLine,
  meshIdOf,
  poseFromCamera,
} from '../../src/ui/diag-locate';

function dot(a: readonly number[], b: readonly number[]): number {
  return a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
}

describe('locate camera pose formatting', () => {
  test('prints metres 1 decimal and radians 2 decimals, parseCam round-trips the view direction', () => {
    const pose: CameraPose = { x: 12.34, y: 5.67, z: -9.87, yaw: 1.234, pitch: -0.456 };
    const line = formatCamPose(pose);
    expect(line).toBe('cam 12.3,5.7,-9.9,1.23,-0.46');
    const parsed = parseCam(line.slice('cam '.length));
    expect(parsed).not.toBeNull();
    const before = forwardFromYawPitch(pose.yaw, pose.pitch);
    const after = forwardFromYawPitch(parsed!.yaw, parsed!.pitch);
    expect(dot(before, after)).toBeGreaterThan(0.9999);
  });

  test('normalises negative zero and keeps the exact freecam comma format', () => {
    const numbers = formatCamNumbers({ x: -0.01, y: 0, z: 0, yaw: -0.001, pitch: 0 });
    expect(numbers).toBe('0.0,0.0,0.0,0.00,0.00');
    expect(parseCam(numbers)).toEqual({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0 });
  });

  test('poseFromCamera recovers the pose of a right-handed scene camera', () => {
    const scene = new Scene(new NullEngine());
    scene.useRightHandedSystem = true;
    const pose: CameraPose = { x: 10, y: 20, z: -30, yaw: 0.7, pitch: -0.2 };
    const camera = new UniversalCamera('probe', new Vector3(pose.x, pose.y, pose.z), scene);
    const f = forwardFromYawPitch(pose.yaw, pose.pitch);
    camera.setTarget(new Vector3(pose.x + f[0], pose.y + f[1], pose.z + f[2]));
    const recovered = poseFromCamera(camera, scene, new Vector3());
    expect(recovered.x).toBeCloseTo(pose.x, 4);
    expect(recovered.y).toBeCloseTo(pose.y, 4);
    expect(recovered.z).toBeCloseTo(pose.z, 4);
    expect(recovered.yaw).toBeCloseTo(pose.yaw, 4);
    expect(recovered.pitch).toBeCloseTo(pose.pitch, 4);
    const parsed = parseCam(formatCamNumbers(recovered));
    expect(parsed).not.toBeNull();
    expect(dot(f, forwardFromYawPitch(parsed!.yaw, parsed!.pitch))).toBeGreaterThan(0.9999);
    scene.dispose();
  });
});

describe('locate target formatting', () => {
  test('names mesh, material, distance and metadata id', () => {
    expect(
      formatTargetLine({
        mesh: 'outdoor/batch/c1_2/0',
        material: 'house_facade_tex',
        distance: 42.36,
        id: 'tile c1_2',
      }),
    ).toBe('ціль: outdoor/batch/c1_2/0 · house_facade_tex · 42.4 м · tile c1_2');
    expect(formatTargetLine(null)).toBe('ціль: —');
  });

  test('reads metadata ids and name-encoded room/tile ids', () => {
    const meta = (metadata: unknown, name = 'mesh') =>
      ({ name, metadata }) as unknown as AbstractMesh;
    expect(meshIdOf(meta({ buildingId: 'osm/42' }))).toBe('osm/42');
    expect(meshIdOf(meta({ tileId: '5_5' }))).toBe('5_5');
    expect(meshIdOf(meta(null, 'static/room/class-1-01/wall'))).toBe('room class-1-01');
    expect(meshIdOf(meta(null, 'static/zone/shelter/floor'))).toBe('zone shelter');
    expect(meshIdOf(meta(null, 'outdoor/batch/5_5/3'))).toBe('tile 5_5');
    expect(meshIdOf(meta({ layer: 'okhtyrka' }))).toBe('layer okhtyrka');
    expect(meshIdOf(meta(null, 'plain'))).toBeNull();
  });
});
