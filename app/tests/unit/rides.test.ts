import { describe, expect, test } from 'bun:test';
import { climbTime } from '../../src/app/ladder-climb';
import { closingSpeed, stepRide, RIDE_SPECS, type RideState } from '../../src/drive/ride-motion';
import { spreadStands, STAND_ROW, STAND_SPACING_M } from '../../src/drive/ride-spots';
import stands from '../../src/drive/ride-stands.json';
import { WALK_SPEED_MPS } from '../../src/drive/onfoot';

const still = (): RideState => ({ x: 0, z: 0, yaw: 0, speed: 0, steer: 0 });
const run = (state: RideState, kind: 'bicycle' | 'scooter', s: number, throttle: number) => {
  for (let t = 0; t < s; t += 1 / 30)
    stepRide(kind, state, { throttle, steer: 0, sprint: false }, 'asphalt', 0, 1 / 30);
};

describe('riding', () => {
  test('both are faster than walking and alike', () => {
    for (const kind of ['bicycle', 'scooter'] as const) {
      const state = still();
      run(state, kind, 8, 1);
      expect(state.speed).toBeGreaterThan(WALK_SPEED_MPS);
      expect(state.speed).toBeCloseTo(RIDE_SPECS[kind].top, 1);
      expect(state.z).toBeLessThan(-20);
    }
  });

  test('coasting stops, the brake stops sooner', () => {
    const coasting = still();
    const braking = still();
    coasting.speed = braking.speed = 5;
    run(coasting, 'bicycle', 1, 0);
    run(braking, 'bicycle', 1, -1);
    expect(braking.speed).toBeLessThan(coasting.speed);
    expect(coasting.speed).toBeGreaterThan(4);
  });

  test('a wet field is slow and a wet skid throws the rider', () => {
    const field = still();
    for (let i = 0; i < 300; i++)
      stepRide('scooter', field, { throttle: 1, steer: 0, sprint: false }, 'field', 1, 1 / 30);
    expect(field.speed).toBeLessThan(2);
    const skid = { ...still(), speed: 6 };
    const input = { throttle: -1, steer: 1, sprint: false };
    expect(stepRide('bicycle', skid, input, 'asphalt', 1, 1 / 30)).toBe(true);
    expect(stepRide('bicycle', { ...still(), speed: 6 }, input, 'asphalt', 0, 1 / 30)).toBe(false);
  });
  test('a wall met head on counts in full however shallow, a graze hardly', () => {
    const state = { ...still(), speed: 5 };
    // Looking to −z, pushed back to +z.
    expect(closingSpeed(state, 0, 0.02)).toBeCloseTo(5, 5);
    expect(closingSpeed(state, 0.2, 0.02)).toBeLessThan(1);
  });
});

describe('stands', () => {
  test('two of each', () => {
    expect([...STAND_ROW]).toEqual(['bicycle', 'bicycle', 'scooter', 'scooter']);
  });

  test('are never nearer than the spacing and one is by the start', () => {
    expect(stands.length).toBeGreaterThan(20);
    for (const [i, a] of stands.entries())
      for (const b of stands.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(STAND_SPACING_M - 1);
    expect(Math.hypot(stands[0]!.x - 574, stands[0]!.z - 357)).toBeLessThan(40);
  });

  test('spread keeps the first and takes the densest', () => {
    const first = { x: 0, z: 0, yaw: 0 };
    const taken = spreadStands(first, [
      { x: 2500, z: 0, yaw: 0, density: 1 },
      { x: 2600, z: 0, yaw: 0, density: 9 },
      { x: 100, z: 0, yaw: 0, density: 50 },
    ]);
    expect(taken.map(s => s.x)).toEqual([0, 2600]);
  });
});

test('the climbing loop goes on with the height', () => {
  expect(climbTime(0.13)).toBeCloseTo(0.225, 5);
  expect(climbTime(0.13 + 0.64)).toBeCloseTo(climbTime(0.13), 5);
});
