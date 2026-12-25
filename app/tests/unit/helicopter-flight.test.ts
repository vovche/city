import { expect, test } from 'bun:test';
import { BUTTON } from '../../src/game/state';
import {
  HELICOPTER_FLIGHT,
  isHelicopterLanded,
  stepHelicopterFlight,
  type HelicopterFlightState,
} from '../../src/drive/helicopter-flight';

const flatGround = (): number => 10;
const fresh = (): HelicopterFlightState => ({
  x: 0,
  y: 10,
  z: 0,
  yaw: 0,
  speed: 0,
  vy: 0,
  grounded: true,
});

test('the helicopter sits on its pad until the climb button lifts it', () => {
  const state = fresh();
  for (let i = 0; i < 30; i++)
    stepHelicopterFlight(state, { forward: 0, strafe: 0, buttons: 0 }, 1 / 60, flatGround);
  expect(state.y).toBe(10);
  expect(state.vy).toBe(0);
  expect(isHelicopterLanded(state, flatGround())).toBe(true);

  for (let i = 0; i < 60; i++)
    stepHelicopterFlight(
      state,
      { forward: 0, strafe: 0, buttons: BUTTON.HANDBRAKE },
      1 / 60,
      flatGround,
    );
  expect(state.y).toBeGreaterThan(10.5);
  expect(isHelicopterLanded(state, flatGround())).toBe(false);
});

test('forward thrust moves along the nose and the tail rotor turns right', () => {
  const state = fresh();
  state.y = 30;
  for (let i = 0; i < 60; i++)
    stepHelicopterFlight(state, { forward: 1, strafe: 0, buttons: 0 }, 1 / 60, flatGround);
  expect(state.speed).toBeGreaterThan(0);
  expect(state.z).toBeLessThan(-0.1);
  expect(Math.abs(state.x)).toBeLessThan(1e-6);

  const before = state.yaw;
  for (let i = 0; i < 30; i++)
    stepHelicopterFlight(state, { forward: 0, strafe: 1, buttons: 0 }, 1 / 60, flatGround);
  expect(state.yaw).toBeLessThan(before);
});

test('releasing the controls coasts to a stop and descending lands on the ground', () => {
  const state = fresh();
  state.y = 30;
  for (let i = 0; i < 60; i++)
    stepHelicopterFlight(state, { forward: 1, strafe: 0, buttons: 0 }, 1 / 60, flatGround);
  for (let i = 0; i < 60 * 4; i++)
    stepHelicopterFlight(state, { forward: 0, strafe: 0, buttons: 0 }, 1 / 60, flatGround);
  expect(Math.abs(state.speed)).toBeLessThan(0.01);

  state.x = 0;
  state.z = 0;
  for (let i = 0; i < 60 * 5; i++)
    stepHelicopterFlight(
      state,
      { forward: 0, strafe: 0, buttons: BUTTON.SPRINT },
      1 / 60,
      flatGround,
    );
  expect(state.y).toBe(10);
  expect(state.vy).toBe(0);
  expect(isHelicopterLanded(state, flatGround())).toBe(true);
});

test('a building below the hull stops the helicopter and costs speed', () => {
  const state = fresh();
  state.y = 14;
  state.z = 0;
  state.speed = HELICOPTER_FLIGHT.maxForwardMps;
  let hits = 0;
  const wall = {
    collideCircle(x: number, z: number) {
      if (z < -5) {
        hits++;
        return { x, z: -5, hit: true };
      }
      return { x, z, hit: false };
    },
  };
  for (let i = 0; i < 30; i++)
    stepHelicopterFlight(state, { forward: 1, strafe: 0, buttons: 0 }, 1 / 60, flatGround, wall);
  expect(hits).toBeGreaterThan(0);
  expect(state.z).toBeGreaterThanOrEqual(-5.01);
  expect(state.speed).toBeLessThan(HELICOPTER_FLIGHT.maxForwardMps);
});
