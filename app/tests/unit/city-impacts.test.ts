import { describe, expect, test } from 'bun:test';
import {
  CAR_DOWN_S,
  PREPARE_S,
  RECOVERY_GRACE_S,
  RESPAWN_TIMEOUT_S,
  SETTLE_FRAMES,
  WASTED_S,
  createCityImpacts,
  type ImpactFrame,
  type ImpactKind,
} from '../../src/app/city-impacts';
import type { ImpactPose, MovingBody } from '../../src/drive/impact-geometry';

const pose = (x: number, z: number): ImpactPose => ({ x, y: 0, z, yaw: 0 });
const car = (z0: number, z1: number, x = 0): MovingBody => ({
  from: pose(x, z0),
  to: pose(x, z1),
  length: 4,
  width: 1.8,
  height: 1.5,
});
const person = { x: 0, y: 0, z: 0 };

function setup() {
  const events: string[] = [];
  const shown: [ImpactKind, number][] = [];
  const directions: ({ x: number; z: number } | undefined)[] = [];
  const travels: { x: number; z: number }[] = [];
  let traffic: MovingBody[] = [];
  let trains: MovingBody[] = [];
  const ground = { ready: true };
  const loading: boolean[] = [];
  const impacts = createCityImpacts({
    view: {
      show: (kind, seconds, covered) => {
        shown.push([kind, seconds]);
        loading.push(covered);
      },
      hide: () => events.push('hide'),
    },
    respawn: {
      prepare: () => events.push('prepare'),
      ready: () => ground.ready,
      place: () => events.push('place'),
    },
    onDown: (kind, direction) => {
      events.push(`down:${kind}`);
      directions.push(direction);
    },
    onTrainHit: travel => travels.push(travel),
    onUp: respawned => events.push(`up:${respawned}`),
  });
  // Producers may reuse one scratch object per visit, like the real ones are allowed to.
  const emit = (list: MovingBody[], visit: (body: MovingBody) => void): void => {
    const scratch = car(0, 0);
    for (const body of list) {
      Object.assign(scratch.from, body.from);
      Object.assign(scratch.to, body.to);
      Object.assign(scratch, { length: body.length, width: body.width, height: body.height });
      visit(scratch);
    }
  };
  const step = (over: Partial<ImpactFrame> & { cars?: MovingBody[]; rail?: MovingBody[] } = {}) => {
    traffic = over.cars ?? [];
    trains = over.rail ?? [];
    return impacts.update({
      dt: 0.05,
      active: true,
      walker: { from: person, to: person },
      car: null,
      traffic: { forEachMovingCar: visit => emit(traffic, visit) },
      crossings: { forEachMovingTrain: visit => emit(trains, visit) },
      ...over,
    });
  };
  const wait = (seconds: number): void => {
    for (let t = 0; t < seconds + 0.01; t += 0.05) step();
  };
  return { impacts, events, shown, loading, ground, directions, travels, step, wait };
}

describe('city impacts', () => {
  test('a moving traffic car knocks the walker down briefly, without WASTED', () => {
    const { impacts, events, step, wait } = setup();
    step({ cars: [car(8, -1)] });
    expect(impacts.kind()).toBe('car');
    wait(CAR_DOWN_S);
    expect(impacts.kind()).toBeNull();
    expect(events).toEqual(['down:car', 'hide', 'up:false']);
  });

  test('a car hit reports the horizontal direction the hitting car moves in', () => {
    const { directions, step } = setup();
    const miss = car(8, -8, 30);
    const side: MovingBody = { ...car(0, 0), from: pose(3, 0), to: { ...pose(1, 0), y: 2 } };
    step({ cars: [miss, side] });
    expect(directions).toEqual([{ x: -1, z: 0 }]);
  });

  test('a car that only turns into the walker reports no direction', () => {
    const { directions, step } = setup();
    step({ cars: [{ ...car(0, 0), to: { ...pose(0, 0), yaw: 0.2 } }] });
    expect(directions).toEqual([undefined]);
  });

  test('a near miss does nothing', () => {
    const { impacts, step } = setup();
    step({ cars: [car(8, -8, 3)] });
    expect(impacts.kind()).toBeNull();
  });

  test('no repeat stun during the recovery grace, then vulnerable again', () => {
    const { impacts, step, wait } = setup();
    step({ cars: [car(8, -1)] });
    wait(CAR_DOWN_S);
    step({ cars: [car(8, -1)] });
    expect(impacts.kind()).toBeNull();
    wait(RECOVERY_GRACE_S);
    step({ cars: [car(8, -1)] });
    expect(impacts.kind()).toBe('car');
  });

  test('a train hit reports the travel direction of the train that hit', () => {
    for (const [from, to, z] of [
      [-10, 0.5, 1],
      [10, -0.5, -1],
    ] as const) {
      const { directions, travels, step } = setup();
      step({ rail: [car(20, 21, 30), car(from, to)] });
      expect(travels).toEqual([{ x: 0, z }]);
      // The body's own fall is not turned by a train.
      expect(directions).toEqual([undefined]);
    }
  });

  test('a train wastes the walker, counts down and respawns once', () => {
    const { impacts, events, shown, step, wait } = setup();
    step({ rail: [car(8, -1)] });
    expect(impacts.kind()).toBe('train');
    step({ rail: [car(1, -1)] });
    wait(WASTED_S + 0.05 * SETTLE_FRAMES);
    expect(impacts.kind()).toBeNull();
    expect(events).toEqual(['down:train', 'prepare', 'place', 'hide', 'up:true']);
    expect([...new Set(shown.map(([, seconds]) => seconds))]).toEqual([5, 4, 3, 2, 1, 0]);
    step({ rail: [car(8, -1)] });
    expect(impacts.kind()).toBeNull();
  });

  test('the cover turns opaque and the destination is prefetched for the last seconds', () => {
    const { events, loading, step } = setup();
    step({ rail: [car(8, -1)] });
    step({ dt: WASTED_S - PREPARE_S - 0.1 });
    expect(events).toEqual(['down:train']);
    expect(loading.every(covered => !covered)).toBe(true);
    step({ dt: 0.1 });
    step();
    expect(events).toEqual(['down:train', 'prepare']);
    expect(loading.at(-1)).toBe(true);
  });

  test('stays WASTED and covered until the destination ground is there', () => {
    const { impacts, events, ground, step, wait } = setup();
    ground.ready = false;
    step({ rail: [car(8, -1)] });
    wait(WASTED_S + 3);
    expect(impacts.kind()).toBe('train');
    expect(events).toEqual(['down:train', 'prepare']);
    ground.ready = true;
    step();
    expect(events.at(-1)).toBe('place');
    for (let frame = 1; frame < SETTLE_FRAMES; frame++) step();
    expect(impacts.kind()).toBe('train');
    step();
    expect(impacts.kind()).toBeNull();
    expect(events).toEqual(['down:train', 'prepare', 'place', 'hide', 'up:true']);
  });

  test('the revealing frames are counted even after one huge step', () => {
    const { impacts, events, step } = setup();
    step({ rail: [car(8, -1)] });
    step({ dt: 60 });
    expect(events).toEqual(['down:train', 'prepare', 'place']);
    expect(impacts.kind()).toBe('train');
  });

  test('ground that never arrives cannot freeze the player', () => {
    const { impacts, events, ground, step, wait } = setup();
    ground.ready = false;
    step({ rail: [car(8, -1)] });
    wait(WASTED_S + RESPAWN_TIMEOUT_S + 0.05 * SETTLE_FRAMES);
    expect(impacts.kind()).toBeNull();
    expect(events).toEqual(['down:train', 'prepare', 'place', 'hide', 'up:true']);
  });

  test('disposal while waiting releases without respawning', () => {
    const { impacts, events, ground, step, wait } = setup();
    ground.ready = false;
    step({ rail: [car(8, -1)] });
    wait(WASTED_S + 1);
    impacts.dispose();
    expect(events).toEqual(['down:train', 'prepare', 'hide', 'up:false']);
  });

  test('a train upgrades a car knockdown, also right after it', () => {
    const { impacts, step } = setup();
    step({ cars: [car(8, -1)] });
    step({ rail: [car(8, -1)] });
    expect(impacts.kind()).toBe('train');
    const second = setup();
    second.step({ cars: [car(8, -1)] });
    second.wait(CAR_DOWN_S);
    second.step({ rail: [car(8, -1)] });
    expect(second.impacts.kind()).toBe('train');
  });

  test('a train wastes a stationary driven car; traffic never does', () => {
    const { impacts, step } = setup();
    const driven = car(0, 0);
    step({ walker: null, car: driven, cars: [car(8, -1)] });
    expect(impacts.kind()).toBeNull();
    step({ walker: null, car: driven, rail: [car(8, -1)] });
    expect(impacts.kind()).toBe('train');
  });

  test('a driven sweep across the train is caught even if the end pose is clear', () => {
    const { impacts, step } = setup();
    impacts.recordDrive(pose(-10, 0), pose(10, 0), { length: 4, width: 1.8, height: 1.5 }, 0.05);
    step({
      walker: null,
      car: { ...car(0, 0), from: pose(10, 0), to: pose(10, 0) },
      rail: [car(0, 0)],
    });
    expect(impacts.kind()).toBe('train');
  });

  test('pedestrian vehicles hold traffic, trains and only a moving driven car, once', () => {
    const { impacts, step } = setup();
    const size = { length: 4, width: 1.8, height: 1.5 };
    impacts.recordDrive(pose(20, 0), pose(20, 0), size, 0.05);
    const parked = car(0, 0, 20);
    expect(step({ walker: null, car: parked })).toEqual({ moving: [], stoppedCar: parked });
    impacts.recordDrive(pose(20, 0), pose(20, -1), size, 0.05);
    const frame = step({ walker: null, car: car(-1, -1, 20), cars: [car(40, 39), car(60, 59)] });
    expect(frame.moving.map(body => body.to.z)).toEqual([39, 59, -1]);
    expect(frame.stoppedCar).toBeNull();
    expect(step()).toEqual({ moving: [], stoppedCar: null });
  });

  test('outside solo city play nobody is hit and an active knockout is dropped', () => {
    const { impacts, events, step } = setup();
    step({ active: false, rail: [car(8, -1)] });
    expect(impacts.kind()).toBeNull();
    step({ rail: [car(8, -1)] });
    step({ active: false });
    expect(impacts.kind()).toBeNull();
    expect(events).toEqual(['down:train', 'hide', 'up:false']);
  });

  const size = { length: 4, width: 1.8, height: 1.5 };
  const at = (over: Partial<ImpactPose>): ImpactPose => ({ ...pose(0, 0), ...over });

  test.each([
    ['vertical settlement', at({}), at({ y: -0.2 })],
    ['exponential creep', at({}), at({ x: 0.01 })],
    ['a yaw wrap', at({ yaw: Math.PI }), at({ yaw: -Math.PI })],
    ['a creeping turn', at({}), at({ yaw: 0.004 })],
  ])('a parked car with %s is not a moving vehicle', (_name, from, to) => {
    const { impacts, step } = setup();
    impacts.recordDrive(from, to, size, 0.05);
    expect(step({ walker: null, car: car(0, 0) }).moving).toHaveLength(0);
  });

  test.each([
    ['slow driving', at({}), at({ x: 0.02 })],
    ['turning on the spot', at({}), at({ yaw: 0.01 })],
    ['turning across the yaw wrap', at({ yaw: Math.PI - 0.005 }), at({ yaw: 0.005 - Math.PI })],
  ])('%s above walking-threshold speed is swept', (_name, from, to) => {
    const { impacts, step } = setup();
    impacts.recordDrive(from, to, size, 0.05);
    expect(step({ walker: null, car: car(0, 0) }).moving).toHaveLength(1);
  });

  test('a car entering the track behind the tail is not wasted', () => {
    const { impacts, step } = setup();
    impacts.recordDrive(pose(-6, 0), pose(0, 0), size, 0.05);
    step({ walker: null, car: car(0, 0), rail: [car(0, -30)] });
    expect(impacts.kind()).toBeNull();
  });

  test('a train on the tick of a car recovery still hits', () => {
    const { impacts, events, step } = setup();
    step({ cars: [car(8, -1)] });
    step({ dt: CAR_DOWN_S, rail: [car(8, -1)] });
    expect(impacts.kind()).toBe('train');
    expect(events).toEqual(['down:car', 'hide', 'up:false', 'down:train']);
  });

  test('an inactive frame reads no producers and drops pending sweeps', () => {
    const { impacts, step } = setup();
    let visits = 0;
    impacts.recordDrive(pose(0, 0), pose(0, -1), size, 0.05);
    const vehicles = step({
      active: false,
      traffic: { forEachMovingCar: () => visits++ },
      crossings: { forEachMovingTrain: () => visits++ },
    });
    expect(vehicles).toEqual({ moving: [], stoppedCar: null });
    expect(visits).toBe(0);
    expect(step().moving).toHaveLength(0);
  });

  test('dispose clears the state without a respawn', () => {
    const { impacts, events, step } = setup();
    step({ rail: [car(8, -1)] });
    impacts.dispose();
    expect(impacts.kind()).toBeNull();
    expect(events).toEqual(['down:train', 'hide', 'up:false']);
  });
});
