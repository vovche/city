import { expect, test } from 'bun:test';
import { createArmCollision } from '../../src/drive/drive-arms';
import { createPostArm, RETURN } from '../../src/inspection/arm';
import { newEncounter } from '../../src/inspection/encounter';
import { arrival, createLane, FIRST_COACH, PLAYER, type Arrival } from '../../src/inspection/lane';
import { LANE_M, local, offset, roadside } from '../../src/inspection/roadside';
import { createArmScanner } from '../../src/traffic/traffic-arms';
import { inspectionText } from '../../src/ui/inspection-hud';

const stop = { x: LANE_M, y: 1.94, z: 0, yaw: 0 };
const site = () => {
  const arm = createPostArm(stop);
  const road = arm.alongside(null);
  const lane = createLane(arm);
  const scanner = createArmScanner();
  return {
    arm,
    lane,
    distance: (id: number) => scanner.scan(road, stop.x, 11, 0, -1, id),
    wait(queue: Arrival[], passed = false, seconds = 4) {
      for (let t = 0; t < Math.round(60 * seconds); t++) lane.step(1 / 60, queue, passed);
    },
  };
};
function car(id: number, nose: number, length = 4.5, width = 1.9) {
  const at = { ...stop, ...offset(stop, 0.55, nose - length / 2) };
  return arrival(stop, id, at, length, width)!;
}

test('both sides have staff, patrol parking and separate stop lines even on a reversed street', () => {
  const roads = [
    [
      'secondary',
      [
        [0, 240],
        [0, -240],
      ],
    ],
  ] as const;
  for (const yaw of [0, Math.PI]) {
    const player = { ...stop, yaw };
    const seen: number[] = [];
    const site = roadside(
      roads,
      player,
      true,
      12,
      'gate',
      () => 1.94,
      p => {
        seen.push(local(player, p.stop).ahead);
        return seen.length > 1;
      },
    )!;
    expect(seen).toHaveLength(2);
    expect(seen[1]).toBeGreaterThan(seen[0]!);
    const reverse = site.opposite!;
    expect(local(site.stop, reverse.stop).side).toBeCloseTo(-2 * LANE_M);
    expect(Math.cos(reverse.stop.yaw - site.stop.yaw)).toBeCloseTo(-1);
    expect(local(reverse.stop, reverse.guard).side).toBeGreaterThan(2);
    expect(local(reverse.stop, reverse.patrol!).side).toBeGreaterThan(3);
    expect(roadside(roads, player, true, 12, 'van', () => 1.94)?.opposite).toBeUndefined();
  }
  expect(
    roadside(
      roads,
      stop,
      true,
      12,
      'gate',
      () => 0,
      () => false,
    ),
  ).toBeNull();
});

test('each car stops for its own inspection and the follower sees a red light through the entire lift', () => {
  const { lane, wait, distance } = site();
  const first = car(3, -2.25),
    second = car(5, -10);
  expect(lane.light).toBe('red');
  for (let n = 0; n < 30; n++) lane.step(0.12, [car(3, -5 + n * 0.09)], false);
  expect(lane.permit).toBeNull();
  wait([second, first], false, 1.95);
  expect(lane.queued).toBe(true);
  expect(lane.serving?.id).toBe(3);
  expect(distance(3)).toBeCloseTo(11);
  wait([second, first], false, 0.6);
  expect(lane.light).toBe('amber');
  expect(distance(3)).toBeCloseTo(11);
  wait([second, first], false, 1);
  expect(lane.light).toBe('green');
  expect(distance(3)).toBe(Infinity);
  expect(distance(5)).toBeCloseTo(11);
  wait([second, car(3, 5.55)]);
  expect(lane.permit).toBe(3);
  wait([car(3, 6.1), car(5, -2.25)], false, 1.3);
  expect(lane.light).toBe('red');
  expect(distance(5)).toBeCloseTo(11);
  wait([car(5, -2.25)]);
  expect(lane.permit).toBe(5);
  expect(distance(5)).toBe(Infinity);
});

test('a bus keeps its own clearance until the back of the coach clears the barrier', () => {
  const { arm, lane, distance } = site();
  const coach = (nose: number) => car(FIRST_COACH - 7, nose, 11.2, 2.55);
  expect(local(stop, coach(-3.3).window).ahead).toBeCloseTo(-4.37);
  // A fresh swept body every simulation step, the same service throughout.
  for (let t = 0; t < 240; t++) lane.step(1 / 60, [coach(-3.3)], false);
  expect(arm.clearedCoach).toBe(7);
  expect(distance(7)).toBeCloseTo(11);
  lane.step(0.2, [coach(11.9)], false);
  expect(arm.clearedCoach).toBe(7);
  lane.step(0.2, [coach(13.1)], false);
  expect(arm.clearedCoach).toBeNull();
  expect(lane.light).toBe('amber');
  lane.step(1, [], false);
  expect(arm.closed).toBe(true);
});

test('a missing or reversing lead releases its permit but the arm never drops onto a vehicle', () => {
  const { lane, wait, distance, arm } = site();
  wait([car(9, -2.4)]);
  wait([], false, 0.1);
  expect(lane.permit).toBe(9);
  wait([car(18, 1)], false, 1.4);
  expect(lane.permit).toBeNull();
  expect(distance(18)).toBeCloseTo(11);
  expect(arm.raised).toBe(1);
  wait([], false, 2);
  expect(arm.closed).toBe(true);
  expect(lane.queued).toBe(false);
  wait([car(8, -2.5)]);
  wait([car(8, -9)]);
  expect(arm.closed).toBe(true);
});

test('traffic waits for the character to show documents and for a complete lift', () => {
  const { lane, wait, distance } = site();
  const driver = car(PLAYER, -0.1);
  wait([driver], false, 13);
  expect(lane.light).toBe('red');
  expect(lane.queued).toBe(false);
  wait([driver], true, 0.6);
  expect(lane.light).toBe('amber');
  wait([driver], true, 0.65);
  expect(lane.light).toBe('green');
  expect(distance(0)).toBeCloseTo(11);
  wait([car(PLAYER, 6.8), car(0, -2.25)], true, 5.4);
  expect(lane.permit).toBe(0);
  expect(distance(0)).toBe(Infinity);
  const onFoot = site();
  onFoot.wait([car(PLAYER, -7.95, 0, 0)], true);
  expect(onFoot.lane.light).toBe('green');
});

test('a fully open lane fits a bus beside a closed lane, including on diagonal streets', () => {
  for (const yaw of [0, 0.89, -2.69, Math.PI]) {
    const at = { ...stop, yaw };
    const reverse = { ...offset(at, -2 * LANE_M, 0), yaw: yaw + Math.PI };
    const arm = createPostArm(at);
    const back = createPostArm(reverse, RETURN);
    const obstacles = arm.alongside(back.alongside(null));
    const drive = createArmCollision();
    drive.setObstacles(obstacles);
    for (const [length, width] of [
      [4.7, 1.95],
      [11.2, 2.55],
    ] as const) {
      drive.fit(length, width);
      const crossing = (line: typeof reverse, start: number, end: number) => {
        const a = offset(line, 0, start),
          b = offset(line, 0, end);
        return drive.collide(a.x, a.z, b.x, b.z, line.yaw).stopped;
      };
      arm.move(2, false, null);
      expect(crossing(at, -length / 2 - 0.4, -length / 2 + 0.1)).toBe(true);
      expect(crossing(at, length / 2 + 0.3, length / 2)).toBe(true);
      arm.move(2, true, PLAYER);
      for (let d = -length; d < length; d += 0.3) expect(crossing(at, d, d + 0.3)).toBe(false);
      expect(crossing(reverse, -length / 2 - 0.4, -length / 2 + 0.1)).toBe(true);
    }
  }
});

test('wrong-way, out-of-lane and stacked-road traffic cannot steal a clearance', () => {
  for (const other of [{ yaw: Math.PI }, { x: stop.x - 3.3 }, { y: stop.y + 2.6 }, { z: 28 }])
    expect(arrival(stop, 3, { ...stop, ...other }, 4, 2)).toBeNull();
  const encounter = newEncounter();
  expect(inspectionText(encounter, 'gate', 25, 10, 0, true, 'queue')?.title).toContain('Черга');
  for (const phase of ['cleared', 'enlisted'] as const) {
    encounter.phase = phase;
    expect(inspectionText(encounter, 'gate', 25, 3, 0, true, 'lifting')?.hint).toContain('зелений');
  }
});
