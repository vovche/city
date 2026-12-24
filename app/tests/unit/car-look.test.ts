import { describe, expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { createCarMotion } from '../../src/drive/car-motion';
import { createHeroCars } from '../../src/drive/hero/hero-car';
import { lacquerOf } from '../../src/traffic/car-batch';
import { BRAKE_STEPS, packLamps, packPaint, SIGNAL_UNIT } from '../../src/traffic/car-instances';
import { CAR_KINDS, CAR_LACQUERS, CAR_PAINTS, carVertexData } from '../../src/traffic/car-model';
import { partClassByte, WHEEL_KIND } from '../../src/traffic/car-parts';
import { withWheels, type CarGeometryData } from '../../src/traffic/car-wheels';

const FRAME_S = 1 / 60;

/** Drives straight to −z with the given speeds, one per frame. */
function drive(speeds: readonly number[], turnPerFrame = 0) {
  const motion = createCarMotion(0.3, 2.5);
  let [x, z, yaw] = [0, 0, 0];
  motion.step(x, z, yaw, FRAME_S);
  for (const speed of speeds) {
    yaw += turnPerFrame;
    x -= Math.sin(yaw) * speed * FRAME_S;
    z -= Math.cos(yaw) * speed * FRAME_S;
    motion.step(x, z, yaw, FRAME_S);
  }
  return motion.state;
}
const steady = (speed: number, frames: number): number[] => new Array(frames).fill(speed);

describe('numbers the car shader unpacks', () => {
  test('a paint survives the way through one float', () => {
    const packed = Math.fround(packPaint([1, 0.5, 0.2]));
    expect([packed % 256, Math.floor(packed / 256) % 256, Math.floor(packed / 65536)]).toEqual([
      255, 128, 51,
    ]);
  });

  test('lamps: lights, brake steps and the indicator side', () => {
    expect(packLamps(false, 0, 0)).toBe(0);
    expect(packLamps(true, 1, 0)).toBe(1 + BRAKE_STEPS * 2);
    expect(Math.floor(packLamps(true, 1, -1) / SIGNAL_UNIT)).toBe(1);
    expect(Math.floor(packLamps(false, 0, 1) / SIGNAL_UNIT)).toBe(2);
  });

  test('every map paint has a lacquer, any index gives one', () => {
    expect(CAR_LACQUERS).toHaveLength(CAR_PAINTS.length);
    expect(lacquerOf(-1)).toEqual(lacquerOf(CAR_LACQUERS.length - 1));
  });
});

describe('wheels added to a body', () => {
  const body: CarGeometryData = {
    positions: new Float32Array(9),
    normals: new Float32Array(9),
    uvs: null,
    colours: new Uint8Array(12),
    wheels: null,
    indices: new Uint32Array([0, 1, 2]),
  };
  const spec = {
    front: { x: 0.65, z: -1.2, radius: 0.3, width: 0.18 },
    rear: { x: 0.65, z: 1.3, radius: 0.3, width: 0.18 },
  };

  test('four round wheels on the ground; only the front pair steers; coarser when far', () => {
    const near = withWheels(body, spec, 0);
    const far = withWheels(body, spec, 2);
    expect(near.indices.length).toBeGreaterThan(far.indices.length * 2);
    let [lowest, front, rear] = [1, 0, 0];
    for (let v = 3; v < near.positions.length / 3; v++) {
      lowest = Math.min(lowest, near.positions[v * 3 + 1]!);
      const [, , z, kind] = near.wheels!.slice(v * 4, v * 4 + 4);
      if (kind === WHEEL_KIND.front) front++;
      if (kind === WHEEL_KIND.rear) rear++;
      expect(kind === WHEEL_KIND.front).toBe(z! < 0);
    }
    expect(lowest).toBeCloseTo(0, 2);
    expect(front).toBe(rear);
  });

  test('faces of the wheels agree with their normals', () => {
    const { positions, normals, indices } = withWheels(body, spec, 0);
    let agree = 0;
    const point = (i: number) => positions.slice(i * 3, i * 3 + 3);
    for (let t = 3; t < indices.length; t += 3) {
      const [a, b, c] = [point(indices[t]!), point(indices[t + 1]!), point(indices[t + 2]!)];
      const [ux, uy, uz] = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
      const [vx, vy, vz] = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
      const n = normals.slice(indices[t]! * 3, indices[t]! * 3 + 3);
      const facing =
        (uy * vz - uz * vy) * n[0]! + (uz * vx - ux * vz) * n[1]! + (ux * vy - uy * vx) * n[2]!;
      // Clockwise index order is the front in the right-handed scene.
      if (facing < 0) agree++;
    }
    expect(agree / (indices.length / 3 - 1)).toBeGreaterThan(0.97);
  });
});

test('the far silhouettes carry paint, glass and lamp classes and stay cheap', () => {
  for (const kind of CAR_KINDS) {
    const { colors, indices } = carVertexData(kind);
    const classes = new Set<number>();
    for (let i = 3; i < colors!.length; i += 4) classes.add(Math.round(colors![i]! * 255));
    for (const part of ['body', 'glass', 'frontLamp', 'rearLamp'] as const)
      expect(classes.has(partClassByte(part))).toBe(true);
    expect(indices!.length / 3).toBeLessThan(260);
  }
});

test('buses have their own light palette', () => {
  for (let paint = 0; paint < CAR_LACQUERS.length; paint++)
    expect(Math.max(...lacquerOf(paint, 'bus'))).toBeGreaterThan(0.8);
});

test('the car of the player turns into a silhouette far away and comes back', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const heroes = createHeroCars(scene);
  const mesh = heroes.create('sedan', 3);
  heroes.setPose(mesh, 0, 0, 0, 0);
  const camera = new FreeCamera('eye', new Vector3(0, 2, 300), scene);
  const frame = (): number => {
    camera.setTarget(Vector3.Zero());
    camera.computeWorldMatrix();
    scene.updateTransformMatrix();
    scene.onBeforeActiveMeshesEvaluationObservable.notifyObservers(scene);
    const far = scene.getMeshByName('cars/far-sedan') as Mesh | null;
    return far?.isEnabled() ? far.thinInstanceCount : 0;
  };
  expect([frame(), mesh.isVisible]).toEqual([1, false]);
  camera.position.z = 8;
  expect([frame(), mesh.isVisible]).toEqual([0, true]);
  heroes.dispose();
  expect([scene.meshes.length, scene.materials.length, scene.textures.length]).toEqual([0, 0, 0]);
  scene.dispose();
  engine.dispose();
});

describe('motion of the body and wheels', () => {
  test('wheels roll by the way travelled, backwards too', () => {
    expect(drive(steady(3, 20)).spin).toBeCloseTo((3 * 20 * FRAME_S) / 0.3, 3);
    expect(drive(steady(-3, 20)).spin).toBeLessThan(0);
  });

  test('braking dips the nose and lights the lamps, speeding up lifts it', () => {
    const slowing = Array.from({ length: 40 }, (_, i) => 15 - i * 0.12);
    const braking = drive([...steady(15, 60), ...slowing]);
    expect(braking.pitch).toBeGreaterThan(0.01);
    expect(braking.brake).toBeGreaterThan(0.8);
    const faster = drive(Array.from({ length: 40 }, (_, i) => i * 0.12));
    expect(faster.pitch).toBeLessThan(-0.01);
    expect(faster.brake).toBe(0);
  });

  test('a left turn leans the body to the right and steers the front wheels left', () => {
    const state = drive(steady(12, 60), 0.008);
    expect(state.roll).toBeLessThan(-0.01);
    expect(state.steer).toBeGreaterThan(0.05);
  });

  test('a teleport does not throw the car about', () => {
    const motion = createCarMotion(0.3, 2.5);
    motion.step(0, 0, 0, FRAME_S);
    motion.step(500, 40, 1, FRAME_S);
    expect(motion.state).toMatchObject({ pitch: 0, roll: 0, brake: 0, spin: 0 });
  });
});
