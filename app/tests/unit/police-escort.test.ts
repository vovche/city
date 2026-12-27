import { expect, test } from 'bun:test';
import {
  aroundCar,
  clearWalk,
  followSteps,
  pickupPosition,
  stationApproach,
  walkRoute,
} from '../../src/police/escort';
import { offset, type Point } from '../../src/inspection/roadside';
import { kerbClear, rideTraffic } from '../../src/police/ride-traffic';
import { lanePose, lengthOf } from '../../src/police/route';
import { toLocal, toWorld } from '../../src/site/police/plan';
import type { Gate } from '../../src/traffic/road-rules';
import {
  beginDetention,
  stepDetention,
  sentenceLeft,
  SENTENCE_S,
} from '../../src/police/detention';
import { BONE } from '../../src/render/avatars/people-bones';
import { createClipMix, mirrorMix } from '../../src/render/avatars/people-clips';
import { CAR_TEXEL, ROW_FLOATS } from '../../src/render/cars/car-format';
import { createCarRows, pushRow } from '../../src/render/cars/car-rows';
import { CAR_FLOATS } from '../../src/traffic/car-instances';
import { doorOf, patrolDoor } from '../../src/traffic/car-doors';

const at = { x: 0, z: 0, yaw: 0 };

test('the patrol approach goes through the six metre opening and stops clear of the front door', () => {
  const way = [toWorld(7.5, -47), toWorld(7.6, -21)];
  const yard = stationApproach(way);
  expect(yard).toBeGreaterThan(14);
  const total = lengthOf(way);
  const front = lanePose(way, total);
  const { u, v } = toLocal(front.x, front.z);
  expect(u).toBeCloseTo(9.41, 1);
  expect(v).toBeCloseTo(-5.75, 1);
  for (let m = total - 6; m <= total; m += 0.2) {
    const pos = lanePose(way, m);
    const local = toLocal(pos.x, pos.z);
    expect(local.u).toBeGreaterThan(8.35);
    expect(local.u).toBeLessThan(11.65);
  }
  const elsewhere = [at];
  expect(stationApproach(elsewhere)).toBe(0);
  expect(elsewhere).toHaveLength(1);
});

test('a blocked pickup cuts to reception while preserving the sentence', () => {
  const pick = pickupPosition(
    at,
    m => ({ ...at, z: -m }),
    150,
    () => false,
    () => at,
    () => true,
    { width: 2, length: 4.4 },
  );
  expect(pick).toBeNull();
  const state = beginDetention();
  stepDetention(state, 3, false, !!pick);
  expect(state.phase).toBe('desk');
  expect(sentenceLeft(state)).toBe(SENTENCE_S);
});

const car = { width: 2, length: 4.4 };
const place = { ...at, y: 2 };
const stop: Gate = {
  kind: 'stop',
  x: 0,
  z: -8,
  hx: 0,
  hz: -1,
  half: 4,
  signal: { offsetS: 0, axis: 0 },
};
const zebra: Gate = { ...stop, kind: 'zebra', signal: null };
function gates(gate: Gate, color: 'amber' | 'red' | 'green' = 'red') {
  return {
    forNear: (_x: number, _z: number, _radius: number, fn: (g: Gate) => void) => fn(gate),
    color: () => color,
  };
}

test('the escort parks away from zebras and yields on its side of a signal', () => {
  expect(kerbClear(gates(zebra), { ...at, z: -5 }, car.length)).toBe(false);
  expect(kerbClear(gates(zebra), { ...at, z: 6 }, car.length)).toBe(true);
  const room = (g: ReturnType<typeof gates>, v = 4) =>
    rideTraffic(car, g)(place, v, null, null).room;
  expect(room(gates(stop))).toBeCloseTo(5.55);
  expect(room(gates({ ...stop, hz: 1 }))).toBe(Infinity);
  expect(room(gates(stop, 'green'))).toBe(Infinity);
  expect(room(gates(stop, 'amber'))).toBeCloseTo(5.55);
  expect(room(gates(stop, 'amber'), 12)).toBe(Infinity);
});

test('pedestrians, occupied crossings and lowered gates limit the actual step', () => {
  const drive = rideTraffic(car, gates(zebra));
  expect(drive(place, 10, null, null).limit).toBeLessThan(10);
  const people =
    (x: number, y = 2, z = -8) =>
    () =>
      [{ x, y, z }].values();
  expect(drive(place, 4, people(3), null).room).toBeCloseTo(2.9);
  expect(drive(place, 4, people(3, 10), null).room).toBe(Infinity);
  expect(drive(place, 4, people(0, 2, -3), null).room).toBe(0);
  expect(drive(place, 4, people(5.5), null).room).toBe(Infinity);
  for (const down of [true, false]) {
    const arms = {
      onDeck: () => false,
      forEachArm: (
        _a: number,
        _b: number,
        _c: number,
        _d: number,
        visit: import('../../src/traffic/traffic-arms').TrafficArmVisitor,
      ) => visit(0, 'crossing', -3, -6, 3, -6, down),
    };
    expect(drive(place, 4, null, arms).room).toBe(down ? 6 - 2.2 - 1 : Infinity);
  }
});

test('the escort walks all the way around a stopped car, or waits for a cut if blocked', () => {
  const free = aroundCar(at, 4.6, 1.9, () => true);
  const a = { x: -1.6, z: 0 },
    b = { x: 1.75, z: 1 };
  const path = walkRoute(a, b, free);
  expect(path?.at(-1)).toEqual(b);
  expect(path!.length).toBeGreaterThan(1);
  let p: Point = a;
  for (const node of path!) {
    expect(clearWalk(p, node, free)).toBe(true);
    p = node;
  }
  expect(walkRoute(a, b, p => free(p) && Math.abs(p.z) < 2.5)).toBeNull();
  expect(walkRoute(a, { x: 40, z: 50 }, () => true)).toBeNull();
});

test('pickup skips the player car and a blocked rear door', () => {
  const result = pickupPosition(
    at,
    m => ({ ...at, z: -m }),
    30,
    pose => pose.z < -6,
    pose => offset(pose, 1.64, -1.34),
    p => p.x < 1.38 || p.z < -7,
    { width: 1.85, length: 4.34 },
  );
  expect(result!.m).toBeGreaterThan(8.34);
  expect(result!.way?.length).toBeGreaterThan(0);
});

test('the officer rounds the same corner rather than cutting across it', () => {
  const follow = followSteps(at);
  for (let i = 1; i <= 16; i++) follow({ ...at, z: -i * 0.125 });
  for (let i = 1; i <= 4; i++) follow({ x: i * 0.125, z: -2, yaw: -Math.PI / 2 });
  const guard = follow({ x: 0.5, z: -2, yaw: -Math.PI / 2 });
  expect(guard.x).toBeCloseTo(0);
  expect(guard.z).toBeCloseTo(-1.73);
});

test('mirroring swaps opposite joints and moves the hips to the other side without touching the model', () => {
  const mix = createClipMix();
  mix.turns.forEach((_, i) => {
    mix.turns[i] = (i + 1) / 100;
  });
  mix.pelvis[0] = 1.34;
  const before = mix.turns.slice();
  mirrorMix(mix);
  expect(mix.pelvis[0]).toBeCloseTo(-1.34);
  expect(mix.turns[BONE.foot_l * 4]).toBe(before[BONE.foot_r * 4]);
  expect(mix.turns[BONE.hand_r * 4 + 1]).toBe(-before[BONE.hand_l * 4 + 1]!);
  expect(mix.turns[BONE.head * 4 + 2]).toBe(-before[BONE.head * 4 + 2]!);
  mirrorMix(mix);
  expect(mix.turns).toEqual(before);
});

test('the right rear leaf uses an existing row and leaves driver door swing and silhouette intact', () => {
  const rows = createCarRows(),
    section = rows.sections.doors;
  for (const model of ['police-duster', 'police-corolla']) {
    for (const door of [doorOf(model)!, patrolDoor(model)!]) {
      for (const swing of [-1, 1]) {
        const index = pushRow(rows, section, new Float32Array(CAR_FLOATS), 0, null, [0, 0, 0], {
          model: 3,
          driver: true,
          note: 1,
          sx: 1,
          sy: 1,
          sz: 1,
          door,
          swing,
        });
        const start = (section.first + index) * ROW_FLOATS;
        expect(rows.data[start + CAR_TEXEL.who * 4 + 3]).toBe(swing);
        expect(rows.data[start + CAR_TEXEL.door * 4 + 2]).toBeCloseTo(
          door.rearRight ? -door.sill : door.sill,
        );
      }
    }
  }
  expect(patrolDoor('jetta')).toBeNull();
});
