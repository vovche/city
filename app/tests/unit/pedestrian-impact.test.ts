import { describe, expect, test } from 'bun:test';
import {
  boxFromPose,
  createCityCollision,
  type CityCollision,
} from '../../src/drive/city-collision';
import { hitsPerson, type MovingBody } from '../../src/drive/impact-geometry';
import { rotate } from '../../src/render/avatars/crowd-math';
import { fallAmount, RISE_S } from '../../src/drive/run-over';
import {
  createPedestrianSweeps,
  detectKnockdown,
  IMMUNE_S,
  KNOCKDOWN_S,
} from '../../src/render/pedestrian-impact';
import { CAR_NOTICE_RANGE_M } from '../../src/render/pedestrian-behaviour';
import type { PedestrianSurface } from '../../src/render/pedestrian-network';
import { createPedestrianSim, type SimPed } from '../../src/render/pedestrian-sim';
import { placePedestrian } from '../../src/render/pedestrian-place';

const STEP_S = 1 / 30;
const collision = { walkHeight: () => 0, isClear: () => true } as unknown as CityCollision;
const surface: PedestrianSurface = {
  spawn: { x: 0, z: 0, yaw: 0 },
  terrain: { x0: -500, z0: -500, cell: 10, n: 100, heights: [] },
  buildings: [],
  roads: [
    [
      'residential',
      [
        [0, 0],
        [100, 0],
      ],
    ],
  ] as [string, number[][]][],
  regionRoads: [],
} as unknown as PedestrianSurface;

function spawn(world: CityCollision = collision) {
  const sim = createPedestrianSim(world, surface);
  sim.update(STEP_S, 50, 0, 0);
  const ped = [...sim.values()][0]!;
  return { sim, ped };
}

/** A car sweeping 1 m along +x (or -x) through the pedestrian. */
function carThrough(ped: SimPed, sign: 1 | -1): MovingBody {
  const at = (dx: number) => ({ x: ped.x + dx, y: ped.y, z: ped.z, yaw: Math.PI / 2 });
  return { from: at(-3 * sign), to: at(1 * sign), length: 4, width: 1.8, height: 1.5 };
}

function run(sim: ReturnType<typeof spawn>['sim'], seconds: number, bodies?: MovingBody[]): void {
  for (let t = 0; t < seconds; t += STEP_S) sim.update(STEP_S, 50, 0, 0, bodies);
}

test('an NPC steps outside both a parked runtime car and a live traffic body', () => {
  const world = createCityCollision({
    terrain: {
      x0: -100,
      z0: -100,
      cell: 200,
      n: 1,
      heights: [
        [0, 0],
        [0, 0],
      ],
    },
    buildings: [],
  });
  const { sim, ped } = spawn(world);
  for (const live of [false, true]) {
    const to = { x: ped.x, y: ped.y, z: ped.z, yaw: 0 };
    if (live) world.setWalkingVehicles([{ to, length: 4, width: 2, height: 1.5 }]);
    else world.addRuntime(5, boxFromPose(to.x, to.z, to.yaw, 2, 1));
    run(sim, 0.6);
    expect(Math.abs(ped.x - to.x) >= 1.2 || Math.abs(ped.z - to.z) >= 2.2).toBe(true);
    world.removeRuntime(5);
  }
  sim.dispose();
});

describe('pedestrian knockdown', () => {
  for (const sign of [1, -1] as const) {
    test(`a car moving in direction ${sign} knocks a walker down, they lie still, then walk on`, () => {
      const { sim, ped } = spawn();
      sim.update(STEP_S, 50, 0, 0, [carThrough(ped, sign)]);
      expect(ped.knock).not.toBeNull();
      expect(Math.sign(ped.knock!.dirX)).toBe(sign);
      const { x, z, distanceWalked } = ped;
      run(sim, KNOCKDOWN_S - 0.2);
      expect(ped.knock).not.toBeNull();
      expect([ped.x, ped.z, ped.distanceWalked]).toEqual([x, z, distanceWalked]);
      run(sim, 0.4);
      expect(ped.knock).toBeNull();
      expect(ped.distanceWalked).toBeGreaterThan(distanceWalked);
    });
  }

  test('repeated contact does not restart the fall or stun again during the grace time', () => {
    const { sim, ped } = spawn();
    const body = carThrough(ped, 1);
    sim.update(STEP_S, 50, 0, 0, [body]);
    run(sim, 0.5, [body]);
    expect(ped.knock!.elapsedS).toBeGreaterThan(0.4);
    run(sim, KNOCKDOWN_S - 0.4);
    expect(ped.knock).toBeNull();
    sim.update(STEP_S, 50, 0, 0, [carThrough(ped, 1)]);
    expect(ped.knock).toBeNull();
    run(sim, IMMUNE_S);
    sim.update(STEP_S, 50, 0, 0, [carThrough(ped, 1)]);
    expect(ped.knock).not.toBeNull();
  });

  test('a distant car and a paused step knock nobody down', () => {
    const { sim, ped } = spawn();
    const far = carThrough(ped, 1);
    far.from.z += 20;
    far.to.z += 20;
    sim.update(STEP_S, 50, 0, 0, [far]);
    sim.update(0, 50, 0, 0, [carThrough(ped, 1)]);
    expect([...sim.values()].every(p => p.knock === null)).toBe(true);
  });

  test('forcing a new crowd drops the knockdown state', () => {
    const { sim, ped } = spawn();
    sim.update(STEP_S, 50, 0, 0, [carThrough(ped, 1)]);
    sim.force(5);
    sim.update(STEP_S, 50, 0, 0);
    expect(sim.get(ped.id)).toBeUndefined();
    expect([...sim.values()].every(p => p.knock === null)).toBe(true);
  });
});

/** A car standing across the sidewalk, centred `dx`, `dz` metres from a point. */
function stoppedAt(point: { x: number; y: number; z: number }, dx = 0, dz = 0): MovingBody {
  const pose = { x: point.x + dx, y: point.y, z: point.z + dz, yaw: 0 };
  return { from: pose, to: pose, length: 4, width: 1.8, height: 1.5 };
}

function runStopped(
  sim: ReturnType<typeof spawn>['sim'],
  seconds: number,
  car: MovingBody | null,
  check: () => void = () => {},
): void {
  for (let t = 0; t < seconds; t += STEP_S) {
    sim.update(STEP_S, 50, 0, 0, [], car);
    check();
  }
}

test('sweep rows cover the notice range and drop stale vehicles at the next step', () => {
  const prepare = createPedestrianSweeps(CAR_NOTICE_RANGE_M);
  const car = stoppedAt({ x: 0, y: 0, z: -24 });
  const at = prepare([car]);
  expect(at(-24 - CAR_NOTICE_RANGE_M)).toContain(car);
  expect(at(-24 + CAR_NOTICE_RANGE_M)).toContain(car);
  car.to.z = 240;
  const next = prepare([car]);
  expect(next(-24)).toHaveLength(0);
  expect(next(240)).toContain(car);
  expect(prepare([])(240)).toHaveLength(0);
});

test('a long sweep appears once in source order and keeps police protection', () => {
  const prepare = createPedestrianSweeps(CAR_NOTICE_RANGE_M);
  const person = { x: 0, y: 0, z: -24 };
  const patrol = stoppedAt(person);
  patrol.from = { ...patrol.from, z: -1000 };
  patrol.to = { ...patrol.to, z: 1000 };
  patrol.police = true;
  const other = stoppedAt(person);
  const cars = prepare([patrol, other])(person.z);
  expect(cars).toEqual([patrol, other]);
  const adult = { knock: null, immuneS: 0 };
  expect(detectKnockdown(adult, person, person, 1.75, cars)).toBe(patrol);
  const protectedWalker = { knock: null, immuneS: 0 };
  const policeOnly = prepare([patrol])(person.z);
  expect(detectKnockdown(protectedWalker, person, person, 1.75, policeOnly, true)).toBeUndefined();
  expect(protectedWalker.knock).toBeNull();
});

test('a wide diagonal candidate still respects the original straight-line cutoff', () => {
  const from = { x: 0, y: 0, z: 0 };
  const to = { x: 13, y: 0, z: 4 };
  const car = stoppedAt(from);
  car.to = { ...car.to, x: 3, z: 4 };
  expect(hitsPerson(car, from, to)).toBe(true);
  const adult = { knock: null, immuneS: 0 };
  expect(detectKnockdown(adult, from, to, 1.75, [car])).toBeUndefined();
});

describe('stopped player car', () => {
  test('walkers turn back instead of entering it, without being knocked down', () => {
    const { sim, ped } = spawn();
    const startX = ped.x;
    run(sim, STEP_S);
    const heading = Math.sign(ped.x - startX);
    const car = stoppedAt(ped, heading * 2);
    const startDir = ped.dir;
    runStopped(sim, 6, car, () => {
      expect(ped.knock).toBeNull();
      expect(hitsPerson(car, ped)).toBe(false);
    });
    expect(ped.dir).not.toBe(startDir);
  });

  for (const [name, along] of [
    ['feet', 0],
    ['head and torso', 1.8],
  ] as const) {
    test(`a fallen walker stays down while the car is over their ${name}, then gets up`, () => {
      const { sim, ped } = spawn();
      sim.update(STEP_S, 50, 0, 0, [carThrough(ped, 1)]);
      const car = stoppedAt(ped, along);
      const { x, z, distanceWalked } = ped;
      runStopped(sim, KNOCKDOWN_S + 6, car);
      expect(fallAmount(ped.knock!.elapsedS)).toBe(1);
      expect([ped.x, ped.z]).toEqual([x, z]);
      runStopped(sim, RISE_S + 0.1, null);
      expect(ped.knock).toBeNull();
      expect(ped.distanceWalked).toBeGreaterThan(distanceWalked);
    });
  }

  test('a walker under an abandoned scenery car crawls out along the sidewalk and recovers', () => {
    let abandoned: { x: number; z: number } | null = null;
    const world = {
      walkHeight: () => 0,
      isClear: (x: number, z: number, radius: number) =>
        !abandoned ||
        Math.abs(x - abandoned.x) > 0.9 + radius ||
        Math.abs(z - abandoned.z) > 2 + radius,
    } as unknown as CityCollision;
    const { sim, ped } = spawn(world);
    sim.update(STEP_S, 50, 0, 0, [carThrough(ped, 1)]);
    abandoned = { x: ped.x, z: ped.z };
    const car = stoppedAt(ped);
    const { x } = ped;
    let largestStep = 0;
    let previous = ped.x;
    let recoveredAt: number | null = null;
    runStopped(sim, 15, car, () => {
      largestStep = Math.max(largestStep, Math.abs(ped.x - previous));
      previous = ped.x;
      if (!ped.knock) recoveredAt ??= ped.x;
    });
    expect(ped.knock).toBeNull();
    expect(hitsPerson(car, ped)).toBe(false);
    expect(Math.abs(recoveredAt! - x)).toBeLessThan(8);
    expect(largestStep).toBeLessThan(0.1);
  });
});

describe('fallen pedestrian placement', () => {
  const placed = { root: [0, 0, 0, 1], x: 0, y: 0, z: 0 };
  const feet = { x: 3, y: 2, z: -4 };
  const height = 1.7;
  /** World place of a point of the body: (x, y, z) in its own space, soles at 0. */
  const worldOf = (x: number, y: number, z: number): number[] => {
    const out = [0, 0, 0];
    rotate(placed.root, 0, x, y, z, out, 0);
    return [out[0]! + placed.x, out[1]! + placed.y, out[2]! + placed.z];
  };

  test('lies along the impact direction, resting on the ground, pivoting at the feet', () => {
    for (const yaw of [0, 1.2, -2.5]) {
      placePedestrian(placed, feet, yaw, { elapsedS: 1, dirX: 0.6, dirZ: -0.8 });
      const [footX, footY, footZ] = worldOf(0, 0, 0) as [number, number, number];
      const [headX, headY, headZ] = worldOf(0, height, 0) as [number, number, number];
      expect(headX - footX).toBeCloseTo(0.6 * height, 2);
      expect(headZ - footZ).toBeCloseTo(-0.8 * height, 2);
      expect(headY).toBeCloseTo(footY, 2);
      expect(Math.hypot(footX - feet.x, footZ - feet.z)).toBeLessThan(0.01);
      expect(footY - feet.y).toBeGreaterThan(0.08);
      expect(footY - feet.y).toBeLessThan(0.25);
    }
  });

  test('stands upright again once the knockdown ends, looking along its yaw', () => {
    placePedestrian(placed, feet, 0.5, { elapsedS: 1, dirX: 1, dirZ: 0 });
    placePedestrian(placed, feet, 0.5, null);
    expect(worldOf(0, 0, 0)).toEqual([feet.x, feet.y, feet.z]);
    expect(worldOf(0, height, 0)[1]).toBeCloseTo(feet.y + height, 5);
    const [noseX, , noseZ] = worldOf(0, 0, 1) as [number, number, number];
    expect(noseX - feet.x).toBeCloseTo(-Math.sin(0.5), 5);
    expect(noseZ - feet.z).toBeCloseTo(-Math.cos(0.5), 5);
  });
});
