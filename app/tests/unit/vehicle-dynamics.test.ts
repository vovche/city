import { describe, expect, test } from 'bun:test';
import {
  createVehicleState,
  hitWall,
  MAX_BOOST_MPS,
  MAX_FORWARD_MPS,
  slipAngle,
  stepVehicle,
  travelSpeed,
  worldVelocity,
  type VehicleInput,
  type VehicleState,
} from '../../src/drive/vehicle-dynamics';

type Keys = Partial<VehicleInput>;
interface Run {
  state: VehicleState;
  x: number;
  z: number;
  /** largest body angle seen, rad */
  widest: number;
}

const start = (speed = 0): Run => ({
  state: Object.assign(createVehicleState(), { speed }),
  x: 0,
  z: 0,
  widest: 0,
});

/** Drives like `drive.ts`: frames of `1 / fps` split into substeps of at most 1/120 s. */
function drive(run: Run, seconds: number, keys: Keys, fps = 60): Run {
  const input = { throttle: 0, steer: 0, boost: false, handbrake: false, ...keys };
  const velocity = { x: 0, z: 0 };
  const parts = Math.ceil(120 / fps);
  const dt = 1 / fps / parts;
  for (let i = 0; i < Math.round(seconds * fps) * parts; i++) {
    stepVehicle(run.state, input, dt);
    worldVelocity(run.state, velocity);
    run.x += velocity.x * dt;
    run.z += velocity.z * dt;
    run.widest = Math.max(run.widest, Math.abs(slipAngle(run.state)));
  }
  return run;
}

const deg = (rad: number): number => (rad * 180) / Math.PI;
/** A turn entered on the handbrake for one second, then held on the gas. */
const drift = (seconds: number, fps = 60): Run =>
  drive(
    drive(start(20), 1, { throttle: 1, steer: 1, handbrake: true }, fps),
    seconds,
    { throttle: 1, steer: 1 },
    fps,
  );

describe('engine and brakes', () => {
  test('the straight launch keeps the acceleration of the city bench', () => {
    const run = drive(start(), 5, { throttle: 1 });
    // dv/dt = 14 (1 − v / v_top): the exact solution of the launch.
    const k = 14 / MAX_FORWARD_MPS;
    expect(run.state.speed).toBeCloseTo(MAX_FORWARD_MPS * (1 - Math.exp(-k * 5)), 0);
    const metres = MAX_FORWARD_MPS * (5 - (1 - Math.exp(-k * 5)) / k);
    expect(Math.abs(-run.z - metres)).toBeLessThan(1);
    expect(Math.abs(run.x)).toBeLessThan(1e-9);
  });

  test('releasing the nitro slows the car down instead of snapping to 120 km/h', () => {
    const run = drive(start(), 15, { throttle: 1, boost: true });
    expect(run.state.speed).toBeGreaterThan(0.9 * MAX_BOOST_MPS);
    const before = run.state.speed;
    drive(run, 1 / 60, { throttle: 1 });
    expect(before - run.state.speed).toBeLessThan(0.5);
    drive(run, 6, { throttle: 1 });
    expect(run.state.speed).toBeLessThan(1.1 * MAX_FORWARD_MPS);
  });

  test('half a brake brakes half as hard, and S from standstill reverses', () => {
    const full = drive(start(30), 1, { throttle: -1 });
    const half = drive(start(30), 1, { throttle: -0.5 });
    expect(30 - full.state.speed).toBeCloseTo(2 * (30 - half.state.speed), 1);
    expect(drive(start(), 3, { throttle: -1 }).state.speed).toBeCloseTo(-7, 6);
  });

  test('the handbrake stops the car and holds it', () => {
    const run = drive(start(15), 4, { handbrake: true });
    expect(run.state.speed).toBe(0);
    drive(run, 1, { handbrake: true, throttle: 1 });
    expect(run.state.speed).toBeLessThan(0.1);
  });
});

describe('steering', () => {
  test('right turns right in both directions of travel', () => {
    expect(drive(start(10), 0.5, { steer: 1 }).state.yaw).toBeLessThan(-0.2);
    expect(drive(start(-5), 0.5, { steer: 1 }).state.yaw).toBeGreaterThan(0.1);
  });

  test('a standing car does not turn', () => {
    expect(drive(start(), 1, { steer: 1 }).state.yaw).toBe(0);
  });

  test('the same key turns less at speed and barely slides without the handbrake', () => {
    const town = drive(start(12), 1, { throttle: 0.4, steer: 1 });
    const fast = drive(start(33), 1, { throttle: 1, steer: 1 });
    expect(Math.abs(fast.state.yawRate)).toBeLessThan(0.7 * Math.abs(town.state.yawRate));
    expect(deg(town.widest)).toBeLessThan(8);
    expect(deg(fast.widest)).toBeLessThan(8);
    expect(fast.state.slide).toBe(0);
  });
});

describe('drift', () => {
  test('handbrake and steering swing the tail out, gas and steering hold it', () => {
    const run = drift(3);
    expect(run.state.slide).toBe(1);
    expect(deg(Math.abs(slipAngle(run.state)))).toBeGreaterThan(25);
    expect(travelSpeed(run.state)).toBeGreaterThan(8);
    // Turning right the car travels to the left of its nose.
    expect(slipAngle(run.state)).toBeLessThan(0);
  });

  test('no speed and no key makes the car spin out', () => {
    for (const speed of [8, 15, 25, 33, 50, 69])
      for (const throttle of [-1, 0, 1])
        for (const boost of [false, true]) {
          const run = drive(start(speed), 6, { throttle, boost, steer: 1, handbrake: true });
          expect(deg(run.widest)).toBeLessThan(65);
          expect(Number.isFinite(run.x + run.z + run.state.yaw)).toBe(true);
        }
  });

  test('letting go straightens the car and keeps most of its speed', () => {
    const run = drift(1);
    const before = travelSpeed(run.state);
    drive(run, 1.2, { throttle: 1 });
    expect(run.state.slide).toBe(0);
    expect(deg(Math.abs(slipAngle(run.state)))).toBeLessThan(2);
    expect(run.state.speed).toBeGreaterThan(0.8 * before);
  });

  test('steering against the turn ends it sooner than letting go', () => {
    const angleAfter = (steer: number): number => {
      const run = drive(drift(1), 0.4, { throttle: 1, steer });
      return Math.abs(slipAngle(run.state));
    };
    expect(angleAfter(-1)).toBeLessThan(angleAfter(0));
  });

  test('the handbrake alone in a straight line keeps the car straight', () => {
    const run = drive(start(25), 2, { handbrake: true });
    expect(run.state.yaw).toBe(0);
    expect(run.state.slide).toBe(0);
  });

  test('30, 60 and 144 frames per second drive the same drift', () => {
    const [slow, mid, fast] = [30, 60, 144].map(fps => drift(3, fps)) as [Run, Run, Run];
    for (const run of [slow, fast]) {
      expect(Math.hypot(run.x - mid.x, run.z - mid.z)).toBeLessThan(0.6);
      expect(Math.abs(run.state.yaw - mid.state.yaw)).toBeLessThan(0.04);
    }
  });
});

describe('walls', () => {
  test('a glancing contact slides along, a frontal one stops', () => {
    // Travelling mostly along −z into a wall that faces +x.
    const glancing = Object.assign(createVehicleState(0.2), { speed: 20 });
    hitWall(glancing, 1, 0, 1 / 120);
    expect(travelSpeed(glancing)).toBeGreaterThan(18);
    const velocity = { x: 0, z: 0 };
    worldVelocity(glancing, velocity);
    expect(velocity.x).toBeGreaterThanOrEqual(0);

    const frontal = Object.assign(createVehicleState(), { speed: 20 });
    hitWall(frontal, 0, 1, 1 / 120);
    expect(Math.abs(frontal.speed)).toBeLessThan(3);
  });

  test('driving away from a wall is free', () => {
    const state = Object.assign(createVehicleState(), { speed: 10 });
    hitWall(state, 0, -1, 1 / 120);
    expect(state.speed).toBe(10);
  });
});

describe('the gas always gets the car going', () => {
  const GO = 3;

  test('after reversing with the wheel turned the other way', () => {
    for (const steer of [1, -1])
      for (const seconds of [0.3, 0.7, 1.5]) {
        const run = drive(start(), seconds, { throttle: -1, steer });
        drive(run, 1, { throttle: 1, steer: -steer });
        expect(run.state.speed).toBeGreaterThan(GO);
      }
  });

  test('after a handbrake stop in a turn, whatever the wheel does next', () => {
    for (const steer of [1, 0, -1])
      for (let tenths = 5; tenths < 40; tenths++) {
        const run = drive(start(15), tenths / 10, { steer: 1, handbrake: true });
        drive(run, 1.5, { throttle: 1, steer });
        expect(run.state.speed).toBeGreaterThan(GO);
      }
  });

  test('against a wall: gas and steering turn the nose away', () => {
    for (const offDeg of [0, 3, 10])
      for (const steer of [1, -1]) {
        const s = createVehicleState((offDeg * Math.PI) / 180);
        const input = { throttle: 1, steer, boost: false, handbrake: false };
        for (let i = 0; i < 8 * 120 && s.speed < GO; i++) {
          stepVehicle(s, input, 1 / 120);
          // A wall right ahead: its normal looks back at the car, +z.
          hitWall(s, 0, 1, 1 / 120);
        }
        expect(s.speed).toBeGreaterThan(GO);
      }
  });

  test('a car that is not pressed against anything does not turn on the spot', () => {
    const run = drive(start(), 1, { steer: 1 });
    expect(run.state.yaw).toBe(0);
  });
});
