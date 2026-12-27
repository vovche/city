import { test, expect } from 'bun:test';
import { BUTTON } from '../../src/game/state';
import { createTouchMotion } from '../../src/input/touch-motion';

const rect = { left: 3, top: 7, width: 390, height: 844 } as DOMRect;

function driver() {
  let speed: number | undefined = 0;
  const motion = createTouchMotion({ getCarSpeed: () => speed });
  const sample = () => {
    const input = { seq: 0, forward: motion.y, strafe: motion.x, buttons: 0, yaw: 0 };
    motion.apply(input);
    return input;
  };
  return {
    motion,
    sample,
    setSpeed: (next?: number) => {
      speed = next;
    },
  };
}

test('a gesture near the bottom edge does not engage reverse on a nudge or a turn', () => {
  const { motion, sample } = driver();
  motion.start(90, 817, rect);
  motion.move(92, 815);
  expect(sample()).toMatchObject({ forward: 0, strafe: 0 });
  motion.move(102, 815);
  expect(sample()).toMatchObject({ forward: 0, strafe: 12 / 52 });
  motion.move(88, 740);
  expect(sample()).toMatchObject({ forward: 1, strafe: 0 });
});

test('pedals split the axes in either touch order and stay split until the thumb lifts', () => {
  for (const pedalsFirst of [true, false]) {
    const { motion, sample } = driver();
    if (pedalsFirst) motion.pedals(true, false);
    motion.start(90, 700, rect);
    motion.move(142, 612);
    if (!pedalsFirst) motion.pedals(true, false);
    expect(sample()).toMatchObject({ forward: 1, strafe: 1 });
    motion.pedals(false, false);
    expect(sample()).toMatchObject({ forward: 0, strafe: 1 });
    motion.move(38, 800);
    expect(sample()).toMatchObject({ forward: 0, strafe: -1 });
    motion.lift();
    motion.start(90, 700, rect);
    motion.move(90, 752);
    expect(sample()).toMatchObject({ forward: -1, strafe: 0 });
  }
});

test('brake overrides gas and holds at the line until a deliberate reverse press', () => {
  const { motion, sample, setSpeed } = driver();
  setSpeed(11);
  motion.pedals(true, false);
  motion.pedals(true, true);
  expect(sample()).toMatchObject({ forward: -1, buttons: 0 });
  motion.pedals(false, true);
  for (const speed of [3, 0.18, 0, 0, -0.06, 0]) {
    setSpeed(speed);
    expect(sample()).toMatchObject(
      speed === 3 ? { forward: -1 } : { forward: 0, buttons: BUTTON.HANDBRAKE },
    );
  }
  motion.pedals(false, false);
  expect(sample()).toMatchObject({ forward: 0, buttons: 0 });
  motion.pedals(false, true);
  expect(sample()).toMatchObject({ forward: -1, buttons: 0 });
  setSpeed(-2.8);
  motion.pedals(true, false);
  expect(sample()).toMatchObject({ forward: 1, buttons: 0 });
});

test('sliding from gas straight to brake at a standstill never selects reverse', () => {
  const { motion, sample } = driver();
  motion.pedals(true, false);
  motion.pedals(false, true);
  expect(sample()).toMatchObject({ forward: 0, buttons: BUTTON.HANDBRAKE });
  motion.clear();
  expect(sample()).toMatchObject({ forward: 0, buttons: 0 });
});

test('changing seats drops pedal input and restores free movement', () => {
  const { motion, sample, setSpeed } = driver();
  motion.pedals(true, false);
  setSpeed();
  expect(sample()).toMatchObject({ forward: 0, buttons: 0 });
  motion.pedals(false, true);
  motion.start(90, 700, rect);
  motion.move(142, 648);
  expect(sample().forward).toBeCloseTo(Math.SQRT1_2);
  expect(sample().strafe).toBeCloseTo(Math.SQRT1_2);
  setSpeed(0);
  motion.lift();
  expect(sample()).toMatchObject({ forward: 0, strafe: 0, buttons: 0 });
});

test('one-thumb running has a stable walk band and cannot carry into a ladder or car', () => {
  let canRun = true;
  const motion = createTouchMotion({ canRun: () => canRun });
  const sample = (distance: number) => {
    motion.move(94, 700 - distance);
    const input = { seq: 1, forward: motion.y, strafe: motion.x, buttons: 0, yaw: 0 };
    motion.apply(input);
    return input.buttons;
  };
  motion.start(94, 700, rect);
  expect(sample(52)).toBe(0);
  expect(sample(84)).toBe(0);
  expect(sample(102)).toBe(BUTTON.SPRINT);
  expect(sample(84)).toBe(BUTTON.SPRINT);
  expect(sample(71)).toBe(0);
  expect(sample(112)).toBe(BUTTON.SPRINT);
  canRun = false;
  const input = { seq: 2, forward: 1, strafe: 0, buttons: 0, yaw: 0 };
  motion.apply(input);
  expect(input.buttons).toBe(0);
  expect(sample(128)).toBe(0);
});
