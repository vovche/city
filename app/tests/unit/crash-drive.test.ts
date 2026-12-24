// The whole drive with destruction: a parked car gives way, and the player's car mends itself.
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { describe, expect, test } from 'bun:test';
import { createDestruction } from '../../src/destruction/destruction';
import { createPlayerDamage } from '../../src/destruction/player-damage';
import { createCityCollision } from '../../src/drive/city-collision';
import { createDriveMode, type DriveSurface } from '../../src/drive/drive';

const heights = Array.from({ length: 3 }, () => [0, 0, 0]);
const terrain = { x0: -200, z0: -200, cell: 200, n: 2, heights };

describe('the drive', () => {
  const watchedScene = () => {
    const scene = new Scene(new NullEngine());
    scene.activeCamera = new FreeCamera('eye', new Vector3(0, 3, 10), scene);
    return scene;
  };
  const surface = {
    terrain,
    spawn: { x: 0, z: 0, yaw: 0 },
    buildings: [],
    cars: [[0, -20, 1, 0, 4.5, 1.8]],
  } as unknown as DriveSurface;

  /** Drives north into the parked car for four seconds. */
  const crash = (destructible: boolean) => {
    const scene = watchedScene();
    const collision = createCityCollision(surface);
    const destruction = createDestruction({
      scene,
      quality: 'medium',
      light: 1,
      audio: { play: () => true },
      collision,
      traffic: () => null,
      world: () => null,
      treesInBox: () => [],
      surfaceAt: () => null,
      atCrossing: () => false,
      drawShoved: () => {},
      dent: () => {},
      jolt: () => {},
    });
    destruction.board(new Mesh('car', scene), { length: 4.5, width: 1.8 });
    const { contacts } = destruction;
    const options = { hud: false, ...(destructible ? { contacts } : {}) };
    const drive = createDriveMode(scene, surface, collision, undefined, null, options);
    drive.setActive(true);
    for (let i = 0; i < 240; i++) {
      drive.update(1 / 60, 1, 0, false);
      destruction.update(1 / 60, drive.pose(), true);
    }
    const result = { z: drive.pose().z, car: collision.parkedCar(0)!, state: destruction.state() };
    destruction.dispose();
    scene.dispose();
    return result;
  };

  test('shoves a parked car aside, gets a dent and drives on', () => {
    const { z, car, state } = crash(true);
    expect(car.z).toBeLessThan(-22);
    expect(z).toBeLessThan(-22);
    expect(state.damage).toBeGreaterThan(0.1);
  });

  test('without destruction the parked car is a wall', () => {
    const { z, car, state } = crash(false);
    expect(car.z).toBe(-20);
    expect(z).toBeGreaterThan(-18.5);
    expect(state.damage).toBe(0);
  });
});

test('the car mends itself after a while without hits', () => {
  const damage = createPlayerDamage();
  expect(damage.add(0.8)).toBeCloseTo(0.8);
  let puffs = 0;
  for (let i = 0; i < 24; i++) {
    expect(damage.update(1)).toBe(false);
    puffs += damage.steam(1);
  }
  expect(puffs).toBeGreaterThan(50);
  expect(damage.update(1.5)).toBe(true);
  expect(damage.amount()).toBe(0);
  expect(damage.steam(1)).toBe(0);
});
