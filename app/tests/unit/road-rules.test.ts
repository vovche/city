import { describe, expect, test } from 'bun:test';
import { createCrossingWalks } from '../../src/render/pedestrian-crossing';
import { buildSidewalkNetwork } from '../../src/render/pedestrian-network';
import type { SimPed } from '../../src/render/pedestrian-sim';
import { createPeopleGrid, type AddPerson } from '../../src/traffic/people-grid';
import { createRoadRules, type RoadRules } from '../../src/traffic/road-rules';
import { mayWalk, SIGNAL_CYCLE_S, signalColor } from '../../src/traffic/signal-phase';
import { LANE_OFFSET_M } from '../../src/traffic/traffic-graph';
import { ROAD_LIFT_M } from '../../src/traffic/traffic-height';
import { createTrafficPath, type TrafficSurface } from '../../src/traffic/traffic-path';

const FRAME_S = 1 / 30;
const terrain = {
  x0: -5000,
  z0: -5000,
  cell: 10000,
  n: 1,
  heights: [
    [0, 0],
    [0, 0],
  ],
};
const roads = [
  [
    'primary',
    [
      [0, 0],
      [800, 0],
    ],
  ],
];
const viewer = { x: 0, z: 0 };

function setup(rules: RoadRules, people: ((add: AddPerson) => void) | null = null) {
  const surface: TrafficSurface = { terrain, roads };
  const path = createTrafficPath(surface, 1);
  path.place(0, 0, 100);
  path.setRules(rules);
  path.setPeople(people);
  const car = path.cars[0]!;
  car.currentSpeed = 12;
  path.update(0, viewer);
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += FRAME_S) path.update(FRAME_S, viewer);
  };
  return { car, run, nose: () => car.x + car.length / 2 };
}

const none = { zebras: [], signals: [] };
const zebraAt160 = { zebras: [[160, 0]], signals: [] };

describe('signal programme', () => {
  test('the two streets are never green together and walkers cross on the other one', () => {
    for (let t = 0; t < SIGNAL_CYCLE_S; t += 0.5) {
      const a = signalColor(t, 0, 0);
      const b = signalColor(t, 0, 1);
      expect(a === 'red' || b === 'red').toBe(true);
      if (mayWalk(t, 0, 0)) expect(a).toBe('red');
      if (mayWalk(t, 0, 1)) expect(b).toBe('red');
    }
  });
});

describe('drivers', () => {
  test('stop for somebody else on foot and go on once they are gone', () => {
    let there = true;
    const { car, run, nose } = setup(
      createRoadRules(roads, () => 0, none),
      add => {
        if (there) add(160, ROAD_LIFT_M, LANE_OFFSET_M, 0);
      },
    );
    run(15);
    expect(car.currentSpeed).toBe(0);
    expect(nose()).toBeLessThan(159.5);
    expect(nose()).toBeGreaterThan(155);
    there = false;
    run(10);
    expect(car.currentSpeed).toBeGreaterThan(5);
  });

  test('somebody on the pavement does not stop them', () => {
    const { car, run } = setup(
      createRoadRules(roads, () => 0, none),
      add => add(160, ROAD_LIFT_M, 10.5, 0),
    );
    run(10);
    expect(car.x).toBeGreaterThan(180);
  });

  test('slow for an empty zebra and stop before an occupied one', () => {
    const empty = setup(createRoadRules(roads, () => 0, zebraAt160));
    while (empty.nose() < 158) empty.run(FRAME_S);
    expect(empty.car.currentSpeed).toBeLessThan(8);
    // Waiting at the far kerb, about to step off.
    const used = setup(
      createRoadRules(roads, () => 0, zebraAt160),
      add => add(160, ROAD_LIFT_M, -10.2, 2.2),
    );
    used.run(20);
    expect(used.car.currentSpeed).toBe(0);
    expect(used.nose()).toBeLessThan(158);
    expect(used.nose()).toBeGreaterThan(152);
  });

  test('a late red or a pedestrian at the kerb still stops the nose before the crossing', () => {
    const lights = createRoadRules(roads, () => 0, { zebras: [], signals: [[200, 0]] }, [
      { x: 197, z: 10, ground: 0, nx: -1, nz: 0 },
    ]);
    const line = lights.gates.find(g => g.kind === 'stop' && g.hx > 0)!;
    let red = false;
    const driver = setup({ ...lights, color: () => (red ? 'red' : 'green') });
    while (driver.nose() < line.x - 4) driver.run(FRAME_S);
    red = true;
    driver.run(2);
    expect(driver.car.currentSpeed).toBe(0);
    expect(driver.nose()).toBeLessThanOrEqual(line.x + 0.1);

    let occupied = false;
    const zebra = setup(
      createRoadRules(roads, () => 0, zebraAt160),
      add => {
        if (occupied) add(160, ROAD_LIFT_M, -10.2, 2.2);
      },
    );
    while (zebra.nose() < 155) zebra.run(FRAME_S);
    occupied = true;
    zebra.run(2);
    expect(zebra.car.currentSpeed).toBe(0);
    expect(zebra.nose()).toBeLessThan(158);
  });

  test('wait at a red light behind the line and leave on green', () => {
    let time = 0;
    const at = { zebras: [], signals: [[200, 0]] };
    const head = { x: 197, z: 10, ground: 0, nx: -1, nz: 0 };
    const rules = createRoadRules(roads, () => time, at, [head]);
    const line = rules.gates.find(g => g.kind === 'stop' && g.hx > 0)!;
    // Axis 0 is red from the middle of the cycle on.
    time = 30 - rules.poles[0]!.offsetS + SIGNAL_CYCLE_S;
    expect(rules.color(line.signal!)).toBe('red');
    const { car, run, nose } = setup(rules);
    run(20);
    expect(car.currentSpeed).toBe(0);
    expect(nose()).toBeLessThanOrEqual(line.x + 0.3);
    expect(nose()).toBeGreaterThan(line.x - 3);
    time += SIGNAL_CYCLE_S - 30;
    run(6);
    expect(car.x).toBeGreaterThan(line.x);
  });
});

describe('the town', () => {
  test('signals stand on two streets with a stop line on every arm', () => {
    const cross = [
      ...roads,
      [
        'residential',
        [
          [200, -100],
          [200, 100],
        ],
      ],
    ];
    const rules = createRoadRules(cross, () => 0, { zebras: [[215, 0]], signals: [[200, 0]] });
    const lines = rules.gates.filter(g => g.kind === 'stop');
    expect(lines.length).toBe(4);
    // The arm with a zebra stops before it.
    expect(lines.find(g => g.hx < 0)!.x).toBeCloseTo(218.5, 1);
  });
});

describe('people on a zebra', () => {
  test('walk to the kerb, over to the other pavement and on', () => {
    const rules = createRoadRules(roads, () => 0, zebraAt160);
    const network = buildSidewalkNetwork({ roads } as never);
    const walks = createCrossingWalks(network, rules, { groundAt: () => 0, turn: () => {} });
    let crossed = 0;
    for (let id = 1; id <= 20; id++) {
      const path = network.paths.find(p => p.zs[0]! > 0)!;
      const ped = {
        id,
        path,
        s: 0,
        x: 160,
        z: path.zs[0]!,
        offX: 0,
        offZ: 0,
        speed: 1.3,
        distanceWalked: 0,
        mood: { company: 'none', waitS: 0 },
      } as unknown as SimPed;
      let seconds = 0;
      while (walks.step(ped, FRAME_S) && seconds < 60) seconds += FRAME_S;
      if (ped.z >= 0) continue;
      crossed++;
      expect(ped.path).not.toBe(path);
      expect(ped.crossing).toBeNull();
    }
    expect(crossed).toBeGreaterThan(5);
  });

  test('the grid finds who is near', () => {
    const grid = createPeopleGrid();
    grid.add(10, 0, 10, 1);
    grid.add(100, 0, 100, 2);
    const margins: number[] = [];
    grid.some(12, 8, 5, p => (margins.push(p.margin), false));
    expect(new Set(margins)).toEqual(new Set([1]));
  });
});
