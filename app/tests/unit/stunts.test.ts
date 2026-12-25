import { describe, expect, test } from 'bun:test';
import { boxFromPose } from '../../src/drive/city-collision';
import { createHop } from '../../src/drive/stunts/hop';
import { createNearTracker, type PassingCar } from '../../src/drive/stunts/near-miss';
import {
  CHARGE_MAX,
  createStuntState,
  stepNitro,
  stepStunts,
  type Award,
  type Observation,
  type StuntState,
} from '../../src/drive/stunts/rules';
import { createVehicleState, stepVehicle, MAX_NITRO_MPS } from '../../src/drive/vehicle-dynamics';

const DT = 1 / 60;
const calm: Observation = {
  speed: 20,
  slipAngle: 0,
  slide: 0,
  airborne: false,
  landedS: 0,
  nearGaps: [],
  crashed: false,
  people: false,
};
const drift = { slipAngle: 0.5, slide: 1 };

function run(s: StuntState, o: Partial<Observation>, seconds: number): Award[] {
  const out: Award[] = [];
  for (let t = 0; t < seconds - DT / 2; t += DT) out.push(...stepStunts(s, { ...calm, ...o }, DT));
  return out;
}

describe('stunt scoring', () => {
  test('a drift pays when it ends, a longer one more', () => {
    const short = createStuntState();
    expect(run(short, drift, 1)).toEqual([]);
    const [a] = run(short, {}, 1);
    const long = createStuntState();
    run(long, drift, 2);
    const [b] = run(long, {}, 1);
    expect(a!.trick).toBe('drift');
    expect(b!.gain).toBeGreaterThan(a!.gain * 2);
    expect(short.charge).toBe(a!.gain);
  });

  test('a flick of the tail or a slow slide earns nothing', () => {
    const s = createStuntState();
    run(s, drift, 0.3);
    run(s, {}, 1);
    run(s, { ...drift, speed: 5 }, 3);
    expect(run(s, {}, 1)).toEqual([]);
  });

  test('a crash or a person ahead voids the running trick and the chain', () => {
    for (const stop of [{ crashed: true }, { people: true }]) {
      const s = createStuntState();
      run(s, { nearGaps: [0.8] }, DT);
      run(s, drift, 2);
      expect(run(s, { ...stop, nearGaps: [0.2], landedS: 1 }, DT)).toEqual([]);
      expect(run(s, {}, 1)).toEqual([]);
      expect(s.chain).toBe(0);
      expect(s.charge).toBe(6);
    }
  });

  test('chained tricks pay more, the chain runs out', () => {
    const s = createStuntState();
    const first = run(s, { nearGaps: [0.8] }, DT)[0]!;
    const second = run(s, { nearGaps: [0.8] }, DT)[0]!;
    expect(second.chain).toBe(2);
    expect(second.gain).toBeGreaterThan(first.gain);
    run(s, {}, 5);
    expect(run(s, { nearGaps: [0.8] }, DT)[0]!.gain).toBe(first.gain);
  });

  test('a closer pass pays more, a slow one nothing', () => {
    expect(run(createStuntState(), { nearGaps: [0.2] }, DT)[0]!.gain).toBe(10);
    expect(run(createStuntState(), { nearGaps: [0.2], speed: 8 }, DT)).toEqual([]);
  });

  test('a jump needs air and a clean landing', () => {
    expect(run(createStuntState(), { landedS: 0.5 }, DT)[0]!.gain).toBe(18);
    expect(run(createStuntState(), { landedS: 0.2 }, DT)).toEqual([]);
    expect(run(createStuntState(), { landedS: 0.5, slipAngle: 0.6 }, DT)).toEqual([]);
  });

  test('the meter is capped and nitro empties it in four seconds', () => {
    const s = createStuntState();
    for (let i = 0; i < 30; i++) run(s, { landedS: 1 }, DT);
    expect(s.charge).toBe(CHARGE_MAX);
    let burnt = 0;
    let burning = false;
    while ((burning = stepNitro(s, true, burning, DT))) burnt += DT;
    expect(burnt).toBeCloseTo(4, 1);
    expect(stepNitro(s, true, false, DT)).toBe(false);
  });
});

describe('near misses', () => {
  const car: PassingCar = { x: 0, z: 0, yaw: 0, halfLength: 2.2, halfWidth: 0.9 };
  /** Drives north past a pole standing `side` metres right of the middle. */
  const pass = (side: number): number[] => {
    const tracker = createNearTracker();
    const pole = boxFromPose(side, -6, 0, 0.15, 0.15);
    const gaps: number[] = [];
    for (let z = 0; z > -12; z -= 0.5) {
      tracker.see('p', pole, { ...car, z });
      gaps.push(...tracker.end(DT));
    }
    return gaps;
  };

  test('counts one close pass without a touch', () => {
    expect(pass(1.6)).toHaveLength(1);
    expect(pass(-1.6)).toHaveLength(1);
  });

  test('nothing for a wide pass, or for driving at it', () => {
    expect(pass(3)).toEqual([]);
    expect(pass(0)).toEqual([]);
  });
});

describe('hop', () => {
  test('a fast car flies off the top of a ramp and lands', () => {
    const hop = createHop();
    let y = 0;
    let top = 0;
    for (let i = 0; i < 240; i++) {
      // Climbs 3 m in one second, then the deck is flat.
      const ground = Math.min(3, i * DT * 3);
      y = hop.step(DT, ground, y, ground, 25);
      top = Math.max(top, y);
    }
    expect(top).toBeGreaterThan(3.2);
    expect(y).toBe(3);
    expect(hop.takeLanding()).toBeGreaterThan(0.3);
  });

  test('a slow car and a flat road stay down', () => {
    const hop = createHop();
    for (let i = 0; i < 120; i++) hop.step(DT, Math.min(3, i * DT * 3), 0, 0, 5);
    expect(hop.airborne).toBe(false);
    hop.bump(20);
    let y = 3;
    for (let i = 0; i < 120; i++) y = hop.step(DT, 3, y, 3, 20);
    expect(hop.takeLanding()).toBeGreaterThan(0.3);
  });
});

test('nitro passes the everyday top speed, and only while the option is on', () => {
  const input = { throttle: 1, steer: 0, boost: true, handbrake: false };
  const plain = createVehicleState();
  const arcade = createVehicleState();
  for (let i = 0; i < 600; i++) {
    stepVehicle(plain, input, DT);
    stepVehicle(arcade, { ...input, nitro: true }, DT);
  }
  expect(plain.speed).toBeLessThanOrEqual(250 / 3.6);
  expect(arcade.speed).toBeGreaterThan(MAX_NITRO_MPS - 2);
});
