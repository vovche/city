// The realistic car against the table: the turning circle, the sprint and the braking distance.
import { describe, expect, test } from 'bun:test';
import { CAR_SPECS, KIND_SPECS, type CarSpec } from '../../src/drive/car-specs';
import { pathRadius, realCarOf, realFrom } from '../../src/drive/realistic';
import { tractionFor } from '../../src/drive/traction';
import {
  createVehicleState,
  stepVehicle,
  worldVelocity,
  type VehicleInput,
} from '../../src/drive/vehicle-dynamics';

const DT = 1 / 120;
const ALL = Object.entries({ ...CAR_SPECS, ...KIND_SPECS }) as [string, CarSpec][];

function car(spec: CarSpec, keys: Partial<VehicleInput>, speed = 0) {
  const state = Object.assign(createVehicleState(), { speed });
  const input: VehicleInput = {
    throttle: 0,
    steer: 0,
    boost: false,
    handbrake: false,
    real: realFrom(spec),
    ...keys,
  };
  return { state, input };
}

/** Full lock at walking pace: the radius of the path the middle of the car draws, m. */
function turnRadius(spec: CarSpec): number {
  const { state, input } = car(spec, { steer: 1 }, 3);
  const velocity = { x: 0, z: 0 };
  let x = 0;
  let z = 0;
  let length = 0;
  let turned = 0;
  for (let i = 0; i < 10 / DT; i++) {
    state.speed = 3;
    const yaw = state.yaw;
    stepVehicle(state, input, DT);
    worldVelocity(state, velocity);
    if (i * DT < 2) continue;
    x += velocity.x * DT;
    z += velocity.z * DT;
    length += Math.hypot(velocity.x, velocity.z) * DT;
    turned += Math.abs(state.yaw - yaw);
  }
  expect(Number.isFinite(x + z)).toBe(true);
  return length / turned;
}

/** The outer front wheel of a car whose middle runs on this radius draws this circle, m. */
function circleOf(spec: CarSpec, radius: number): number {
  const rear = Math.sqrt(radius ** 2 - (spec.wheelbase / 2) ** 2);
  return 2 * Math.hypot(rear + spec.track / 2, spec.wheelbase);
}

function secondsTo(spec: CarSpec, kmh: number): number {
  const { state, input } = car(spec, { throttle: 1 });
  let t = 0;
  for (; state.speed < kmh / 3.6 && t < 60; t += DT) stepVehicle(state, input, DT);
  return t;
}

function stoppingMetres(spec: CarSpec, traction?: VehicleInput['traction']): number {
  const { state, input } = car(
    spec,
    { throttle: -1, ...(traction ? { traction } : {}) },
    100 / 3.6,
  );
  let metres = 0;
  while (state.speed > 0.3) {
    stepVehicle(state, input, DT);
    metres += state.speed * DT;
  }
  return metres;
}

describe('the realistic car keeps the figures of its table', () => {
  test('turning circle within 3 %', () => {
    for (const [id, spec] of ALL) {
      const radius = turnRadius(spec);
      expect(Math.abs(radius / pathRadius(spec) - 1), id).toBeLessThan(0.03);
      expect(Math.abs(circleOf(spec, radius) / spec.circle - 1), id).toBeLessThan(0.03);
    }
  });

  test('sprint within 3 %', () => {
    for (const [id, spec] of ALL) {
      const [kmh, seconds] = spec.sprint;
      expect(Math.abs(secondsTo(spec, kmh) / seconds - 1), id).toBeLessThan(0.03);
    }
  });

  test('braking distance from 100 km/h within 3 %', () => {
    for (const [id, spec] of ALL)
      expect(Math.abs(stoppingMetres(spec) / spec.braking - 1), id).toBeLessThan(0.03);
  });

  test('the top speed is the car’s own, Shift or not', () => {
    const spec = CAR_SPECS.vaz2107!;
    const { state, input } = car(spec, { throttle: 1, boost: true });
    for (let t = 0; t < 120; t += DT) stepVehicle(state, input, DT);
    expect(state.speed * 3.6).toBeGreaterThan(0.97 * spec.top);
    expect(state.speed * 3.6).toBeLessThanOrEqual(spec.top);
  });

  test('the arcade nitro still pushes past the car’s own top speed', () => {
    const spec = CAR_SPECS.vaz2107!;
    const { state, input } = car(spec, { nitro: true }, spec.top / 3.6);
    for (let t = 0; t < 3; t += DT) stepVehicle(state, input, DT);
    expect(state.speed * 3.6).toBeGreaterThan(1.3 * spec.top);
  });

  test('sideways grip holds the turn at speed', () => {
    for (const [id, spec] of ALL) {
      const { state, input } = car(spec, { steer: 1, throttle: 1 }, 20);
      for (let t = 0; t < 1.5; t += DT) stepVehicle(state, input, DT);
      expect(Math.abs(state.yawRate * state.speed) / 9.81, id).toBeLessThan(spec.grip * 1.05);
    }
  });

  test('ice stretches the braking, more for a heavy car', () => {
    const ice = tractionFor('asphalt', 0, false, 'ice');
    const light = CAR_SPECS.tavria!;
    const heavy = { ...light, mass: 3000 };
    expect(stoppingMetres(light, ice)).toBeGreaterThan(3 * light.braking);
    expect(stoppingMetres(heavy, ice)).toBeGreaterThan(stoppingMetres(light, ice));
  });

  test('every model is one object, the sculpted cars go by their kind', () => {
    expect(realCarOf('smart', 'hatchback')).toBe(realCarOf('smart', 'hatchback'));
    expect(realCarOf(undefined, 'van')).toBe(realCarOf('unknown', 'van'));
  });

  test('the handbrake still throws the car into a drift', () => {
    for (const [id, spec] of ALL) {
      const { state, input } = car(spec, { steer: 1, throttle: 1, handbrake: true }, 18);
      for (let t = 0; t < 1; t += DT) stepVehicle(state, input, DT);
      expect(state.slide, id).toBeGreaterThan(0.9);
    }
  });
});
