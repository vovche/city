import { expect, test } from 'bun:test';
import { ACTIVE_M, createDispatch } from '../../src/bus/dispatch';
import { busLines } from '../../src/bus/network';
import { createLine, TERMINAL_DWELL_S } from '../../src/bus/timetable';
import { rectangleGap } from '../../src/drive/impact-geometry';
import { createPostArm } from '../../src/inspection/arm';
import { arrival, createLane, FIRST_COACH } from '../../src/inspection/lane';
import { createBusYield } from '../../src/traffic/bus-yield';
import { createPeopleGrid } from '../../src/traffic/people-grid';
import { signalColor } from '../../src/traffic/signal-phase';
import { BodyTable } from '../../src/traffic/traffic-bodies';
import { createTrafficCar } from '../../src/traffic/traffic-car';
import { poseOnRibbon } from '../../src/traffic/traffic-pose';
import { RIBBON_STEP_M } from '../../src/traffic/traffic-ribbon';

const RATE_HZ = 20;
const STEP_S = 1 / RATE_HZ;
const car = { x: 0, z: -60, yaw: 0, width: 1.9, length: 4.7 };
const light = { s: 125, offsetS: 0, axis: 0 };

function service(lights = false) {
  const plan = createLine({
    id: 'test',
    kind: 'city',
    number: '1',
    name: 'test',
    fare: 10,
    points: [
      [0, 0, 10],
      [0, -400, 10],
      [100, -400, 10],
      [100, 0, 10],
    ],
    stops: [
      { stop: 'a', towards: 'b', s: 0, terminal: true },
      { stop: 'b', towards: 'a', s: 400, terminal: false },
    ],
    signals: lights ? [light] : [],
  });
  return { ...plan, buses: 1 };
}

test('the minute of silence holds the bus and its departure board on the same route metre', () => {
  const dispatch = createDispatch([service()]);
  const tick = (at: number, held: boolean) =>
    dispatch.update(at, car, [], null, null, undefined, [], held)[0]!;
  const start = TERMINAL_DWELL_S + 5;
  const { s, x, z, speed } = tick(start, false);
  expect(speed).toBeGreaterThan(0);
  const due = dispatch.lines[0]!.nextAt(1, start).seconds;
  for (const elapsed of [0.1, 1, 19, 44, 59.8]) {
    const bus = tick(start + elapsed, true);
    expect(bus).toMatchObject({ s, x, z, speed: 0 });
    expect(bus.state.speed).toBe(0);
    expect(dispatch.lines[0]!.nextAt(1, start + elapsed).seconds).toBeCloseTo(due);
  }
  expect(tick(start + 60, false).s).toBe(s);
  const next = tick(start + 60 + STEP_S, false);
  expect(next.s).toBeGreaterThan(s);
  expect(next.s - s).toBeLessThan(0.1);
});

test('a bus stops before a driver, the display follows its delay, and it pulls away again', () => {
  const plan = service();
  const solo = createDispatch([plan]);
  const partner = createDispatch([plan]);
  const now = 61;
  for (let i = TERMINAL_DWELL_S * RATE_HZ; i <= now * RATE_HZ; i++) {
    const t = i / RATE_HZ;
    const bus = solo.update(t, car, [], car, null)[0]!;
    expect(rectangleGap(car.x - bus.x, car.z - bus.z, bus.yaw, bus, car.yaw, car)).toBeGreaterThan(
      1,
    );
    partner.update(t, car, [], null, null);
  }
  const line = solo.lines[0]!;
  const held = line.state(0, now);
  expect(held.s).toBeGreaterThan(45);
  expect(held.speed).toBe(0);
  expect(held.stop).toBeNull();
  expect(held.doors).toBe(0);
  expect(line.nextAt(1, now).seconds).toBeGreaterThan(plan.nextAt(1, now).seconds + 8);
  expect(partner.lines[0]!.state(0, now)).toEqual(plan.state(0, now));
  const edge = { x: ACTIVE_M + 1, z: -60 };
  expect(solo.update(now + STEP_S, edge, [], car, null)[0]!.speed).toBe(0);
  const first = solo.update(now + 2 * STEP_S, car, [], null, null)[0]!;
  expect(first.speed).toBeGreaterThan(0);
  expect(first.speed).toBeLessThan(0.1);
  for (let i = 3; i <= 10 * RATE_HZ; i++) solo.update(now + i * STEP_S, car, [], null, null);
  expect(line.state(0, now + 10).s).toBeGreaterThan(90);
});

test('a scheduled coach stops, receives clearance and carries its delay beyond the gate', () => {
  const dispatch = createDispatch([service()]);
  const stop = { ...car, y: 0 };
  const arm = createPostArm(stop);
  const lane = createLane(arm);
  let rest = 0,
    passed = false;
  for (let i = TERMINAL_DWELL_S * RATE_HZ; i <= 90 * RATE_HZ; i++) {
    const id = arm.clearedCoach;
    const obstacle = id === null ? arm.body : { ...arm.body, cleared: dispatch.fleet[id]! };
    const bus = dispatch.update(i / RATE_HZ, car, [], null, null, undefined, [obstacle])[0]!;
    const measurement = arrival(stop, FIRST_COACH, { ...bus, y: 0 }, bus.length, bus.width);
    lane.step(STEP_S, measurement ? [measurement] : [], false);
    if (measurement && bus.speed < 0.1 && measurement.front < 0) rest += STEP_S;
    if (measurement && measurement.front > 0 && measurement.rear <= 0) {
      expect(arm.clearedCoach).toBe(0);
      passed = true;
    }
  }
  expect(rest).toBeGreaterThan(2);
  expect(passed).toBe(true);
  expect(arm.closed).toBe(true);
  expect(dispatch.fleet[0]!.s).toBeGreaterThan(90);
});

test('a late bus respects the light actually showing after it waits for someone on foot', () => {
  const plan = service(true);
  const solo = createDispatch([plan]);
  let crossed = false,
    waited = false;
  for (let i = TERMINAL_DWELL_S * RATE_HZ; i <= 120 * RATE_HZ; i++) {
    const t = i / RATE_HZ;
    const bus = solo.update(t, car, [], null, t < 65 ? car : null)[0]!;
    if (t === 60) {
      expect(bus.s).toBeLessThan(55);
      expect(bus.speed).toBe(0);
    }
    if (bus.s > light.s - 3 && bus.speed === 0 && signalColor(t, 0, 0) === 'red') {
      expect(bus.state.stop).toBeNull();
      waited = true;
    }
    if (bus.s >= light.s) {
      expect(signalColor(t, 0, 0)).toBe('green');
      crossed = true;
      break;
    }
  }
  expect(waited && crossed).toBe(true);
});

test('only the coach approaching the three-point turn holds its reversing space', () => {
  const plan = busLines().find(l => l.route.reverse)!;
  const { from, to } = plan.route.reverse!;
  const eye = plan.path.at(from);
  const until = plan.nextAt(1, 0).seconds;
  const dispatch = createDispatch([plan]);
  const near = dispatch.update(until, eye, [], null, null);
  const bus = near.find(c => c.state.stop === 1)!;
  expect(bus.reversingInto?.length).toBeCloseTo(bus.length + to - from);
  const left = until + bus.state.left + 30;
  dispatch.update(left, eye, [], null, null);
  expect(bus.reversingInto).toBeUndefined();
});

test('drivers give a turning bus room only with a clear path behind them', () => {
  const a = createTrafficCar(0, 0);
  a.width = 1.8;
  a.length = 4.5;
  for (let k = 0; k < 32; k++) {
    a.ribbon.push(0, -k * RIBBON_STEP_M, 0, -1, 12, 0.6);
    a.ribbon.setHeight(k, 0, 0);
  }
  a.travel = 12;
  a.wait = 5;
  a.blocker = 1;
  a.currentSpeed = 0;
  poseOnRibbon(a);
  const table = new BodyTable(3);
  table.set(0, a);
  table.count = 1;
  table.add({ x: 0, z: -19, yaw: Math.PI / 2, length: 11, width: 2.5, giveWay: 0 }, false);
  const people = createPeopleGrid();
  const { leaveRoom: ease, reset } = createBusYield(1, table, people);
  people.add(0, 0, -9.6, 0.4);
  expect(ease(a, 0, STEP_S)).toBe(false);
  expect(a.travel).toBe(12);
  people.clear();
  table.add({ ...car, z: -7.1 });
  expect(ease(a, 0, STEP_S)).toBe(false);
  expect(a.travel).toBe(12);
  table.count = 2;
  expect(ease(a, 0, STEP_S)).toBe(true);
  expect(a.travel).toBeLessThan(12);
  expect(a.travel).toBeGreaterThan(11.9);
  expect(a.shift).toBeGreaterThan(0);
  reset(0);
  a.wait = 0;
  expect(ease(a, 0, STEP_S)).toBe(false);
});

test('both rail approaches stop at the warning and a coach on the deck keeps going', () => {
  let approaches = 0;
  for (const plan of busLines())
    for (const gate of plan.route.rail ?? []) {
      approaches++;
      const eye = plan.path.at(gate.s);
      let at = 0;
      while (at < plan.cycle && plan.state(0, at).s < gate.s) at += STEP_S;
      expect(at).toBeLessThan(plan.cycle);
      const solo = createDispatch([{ ...plan, buses: 1 }]);
      const closed = (id: string) => id === gate.id;
      for (let i = -12 * RATE_HZ; i <= 10 * RATE_HZ; i++) {
        const b = solo.update(at + i * STEP_S, eye, [], null, null, closed)[0]!;
        expect(b.s).toBeLessThan(gate.s - 1);
      }
      const waiting = solo.lines[0]!.state(0, at + 10);
      expect(waiting.s).toBeGreaterThan(gate.s - 2);
      expect(waiting.speed).toBe(0);
      expect(waiting.stop).toBeNull();
      expect(waiting.doors).toBe(0);
      for (let i = 10 * RATE_HZ + 1; i <= 22 * RATE_HZ; i++) {
        solo.update(at + i * STEP_S, eye, [], null, null, () => false);
      }
      expect(solo.lines[0]!.state(0, at + 22).s).toBeGreaterThan(gate.s + 20);
      const clearing = createDispatch([{ ...plan, buses: 1 }]);
      for (let i = 0; i < 6 * RATE_HZ; i++) {
        clearing.update(at + 1 + i * STEP_S, eye, [], null, null, closed);
      }
      expect(clearing.lines[0]!.state(0, at + 7).s).toBeCloseTo(plan.state(0, at + 7).s, 3);
    }
  expect(approaches).toBeGreaterThanOrEqual(2);
});
