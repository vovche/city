import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import {
  advanceTrain,
  createCrossingDynamics,
  parseCrossingManifest,
  projectOnRoute,
  sampleRoute,
  startMotion,
  TRAIN_LENGTH,
  trainNeedsCrossing,
  type TrainMotion,
} from '../../src/drive/crossing-dynamics';
import { chooseTrainRoutes, sharedIntervals } from '../../src/drive/rail-routes';

const scenes: Scene[] = [];
const engines: NullEngine[] = [];
afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
});

function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

function crossing(id: string, x: number, z: number) {
  return {
    id,
    name: `crossing ${id}`,
    centre: [x, z],
    road: [0, 1],
    rail: [1, 0],
    halfLength: 1.5,
    halfWidth: 4,
    barriers: [
      { x: x + 5, z: z - 6, y: 11.15, angle: -Math.PI / 2, length: 5, side: -1 },
      { x: x - 5, z: z + 6, y: 11.15, angle: Math.PI / 2, length: 5, side: 1 },
    ],
    signals: [{ x: x + 8, z: z - 9, y: 13.03, angle: Math.PI, side: -1 }],
  };
}

/**
 * A west trunk (0→1000) that splits at a smooth switch into an east main line (to 3000, 0) and
 * a branch (to 3000, 300). One crossing on each of the three legs; no single shuttle passes all.
 * A wye-like siding (sharp turn) carries no crossing and must not be used.
 */
function manifest(): unknown {
  return {
    format: 'bell-okhtyrka-crossings',
    version: 1,
    lamp: { lateral: 0.24, forward: 0.125, radius: 0.115 },
    crossings: [
      crossing('trunk', 500, 0.5),
      crossing('main', 2500, 0.5),
      crossing('branch', 2500, 300.5),
    ],
    rails: [
      {
        id: 'main',
        points: [
          [1000, 10, 0],
          [2000, 10, 0],
          [3000, 10, 0],
        ],
      },
      {
        id: 'trunk',
        points: [
          [0, 10, 0],
          [500, 10, 0],
          [1000, 10, 0],
        ],
      },
      {
        id: 'branch',
        points: [
          [1000, 10, 0],
          [1500, 10, 100],
          [2000, 10, 250],
          [2500, 10, 300],
          [3000, 10, 300],
        ],
      },
      {
        id: 'siding',
        points: [
          [1000, 10, 0],
          [1100, 10, -200],
        ],
      },
    ],
  };
}

function routes() {
  const parsed = parseCrossingManifest(manifest())!;
  return chooseTrainRoutes(
    parsed.rails,
    parsed.crossings.map(c => c.centre),
  );
}

describe('crossing manifest', () => {
  test('rejects other formats and keeps the records', () => {
    expect(parseCrossingManifest({ format: 'x', version: 1, crossings: [], rails: [] })).toBeNull();
    expect(parseCrossingManifest(null)).toBeNull();
    const parsed = parseCrossingManifest(manifest())!;
    expect(parsed.crossings.map(c => c.id)).toEqual(['trunk', 'main', 'branch']);
    expect(parsed.crossings[0]!.barriers).toHaveLength(2);
    expect(parsed.rails).toHaveLength(4);
  });
});

describe('train routes', () => {
  test('two smooth shuttles cover every crossing and share only the trunk', () => {
    const [a, b, extra] = routes();
    expect(extra).toBeUndefined();
    const covered = (x: number, z: number) =>
      [a!, b!].filter(route => projectOnRoute(route, x, z) !== null).length;
    expect(covered(500, 0.5)).toBe(2);
    expect(covered(2500, 0.5)).toBe(1);
    expect(covered(2500, 300.5)).toBe(1);
    // Never the sharp siding.
    expect(projectOnRoute(a!, 1100, -200, 5)).toBeNull();
    expect(projectOnRoute(b!, 1100, -200, 5)).toBeNull();
    const shared = sharedIntervals(a!, [b!]);
    expect(shared).toHaveLength(1);
    expect(shared[0]![0]).toBeCloseTo(0, 6);
    expect(shared[0]![1]).toBeGreaterThan(1010);
    expect(shared[0]![1]).toBeLessThan(1040);
  });

  test('a single route when the cap is one', () => {
    const parsed = parseCrossingManifest(manifest())!;
    expect(
      chooseTrainRoutes(
        parsed.rails,
        parsed.crossings.map(c => c.centre),
        1,
      ),
    ).toHaveLength(1);
  });

  test('samples along the route', () => {
    const [a] = routes();
    const out = [0, 0, 0];
    sampleRoute(a!, 250, out);
    expect(out[0]).toBeCloseTo(250, 6);
    expect(out[1]).toBeCloseTo(10, 6);
  });
});

describe('crossing timing', () => {
  test('closes 250 m before the head and until the tail has passed', () => {
    expect(trainNeedsCrossing(1000, 700, 1, 92)).toBe(false);
    expect(trainNeedsCrossing(1000, 751, 1, 92)).toBe(true);
    expect(trainNeedsCrossing(1000, 1090, 1, 92)).toBe(true);
    expect(trainNeedsCrossing(1000, 1093, 1, 92)).toBe(false);
    expect(trainNeedsCrossing(1000, 1200, -1, 92)).toBe(true);
    expect(trainNeedsCrossing(1000, 900, -1, 92)).toBe(false);
  });

  test('the train shuttles with a pause at each end', () => {
    const motion: TrainMotion = { arc: 1990, direction: 1, pause: 0 };
    advanceTrain(motion, 1, 2000);
    expect(motion).toEqual({ arc: 2000 - TRAIN_LENGTH, direction: -1, pause: 8 });
    advanceTrain(motion, 8, 2000);
    advanceTrain(motion, 1, 2000);
    expect(motion.arc).toBeCloseTo(2000 - TRAIN_LENGTH - 14, 6);
  });

  test('a fresh train starts clear of crossings and shared track, heading for a crossing', () => {
    const motion = startMotion(3000, [500, 2500], [[0, 1000]]);
    const tail = motion.arc - motion.direction * TRAIN_LENGTH;
    for (const c of [500, 2500]) {
      expect(Math.min(Math.abs(c - motion.arc), Math.abs(c - tail))).toBeGreaterThanOrEqual(500);
    }
    expect(Math.min(motion.arc, tail)).toBeGreaterThan(1060);
    expect(motion.direction).toBe(1);
  });
});

describe('crossing dynamics', () => {
  test('arms lower and lamps flash while a train passes, then everything resets', () => {
    const scene = sceneFor();
    const dynamics = createCrossingDynamics(scene, parseCrossingManifest(manifest())!);
    const crossingState = () => dynamics.debug.state().crossings.find(c => c.id === 'branch')!;
    const { train, arc } = dynamics.debug.trainFor('branch')!;
    dynamics.debug.pause(true);
    // Far away: open.
    dynamics.debug.setTrainArc(arc - 600, 1, train);
    dynamics.update(0.1);
    expect(crossingState()).toMatchObject({ closed: false, arm: 0, lit: false });
    // 200 m before the crossing: closing, fully down after 3 s.
    dynamics.debug.setTrainArc(arc - 200, 1, train);
    for (let i = 0; i < 31; i++) dynamics.update(0.1);
    expect(crossingState()).toMatchObject({ closed: true, arm: 1, lit: true });
    const arm = scene.getTransformNodeByName('dynamic/crossing/branch/barrier0/tilt')!;
    expect(arm.rotation.x).toBeCloseTo(Math.PI / 2, 6);
    // Tail past: still closed for 4 s, then up within 3 s more.
    dynamics.debug.setTrainArc(arc + TRAIN_LENGTH + 5, 1, train);
    dynamics.update(3.9);
    expect(crossingState().closed).toBe(true);
    dynamics.update(0.2);
    expect(crossingState().closed).toBe(false);
    for (let i = 0; i < 31; i++) dynamics.update(0.1);
    expect(crossingState()).toMatchObject({ arm: 0, lit: false });
    expect(arm.rotation.x).toBe(0);
    // The debug trigger closes one crossing without a train and leaves the others.
    dynamics.debug.trigger('main', true);
    dynamics.debug.snap();
    const states = dynamics.debug.state().crossings;
    expect(states.find(c => c.id === 'main')).toMatchObject({ closed: true, arm: 1 });
    expect(states.find(c => c.id === 'branch')).toMatchObject({ closed: false, arm: 0 });
    dynamics.dispose();
    expect(scene.getTransformNodeByName('dynamic/crossings')).toBeNull();
  });

  test('two trains start with every arm up and never meet on the shared trunk', () => {
    const scene = sceneFor();
    const dynamics = createCrossingDynamics(scene, parseCrossingManifest(manifest())!);
    dynamics.update(0.1);
    const start = dynamics.debug.state();
    expect(start.trains).toHaveLength(2);
    expect(start.crossings.every(c => !c.closed && c.arm === 0)).toBe(true);
    // Every car of both trains is an instance of two meshes.
    const cars = scene.meshes.filter(m => m.name.startsWith('dynamic/train'));
    expect(cars).toHaveLength(8);
    expect(
      new Set(cars.map(m => (m as { sourceMesh?: { name: string } }).sourceMesh?.name ?? m.name))
        .size,
    ).toBe(2);

    const [a, b] = routes();
    const pa = [0, 0, 0];
    const pb = [0, 0, 0];
    let minGap = Infinity;
    const reversals = [0, 0];
    const last = start.trains.map(t => t.direction);
    const closedSeen = new Set<string>();
    for (let step = 0; step < 12000; step++) {
      dynamics.update(0.5);
      const { trains, crossings } = dynamics.debug.state();
      for (const c of crossings) if (c.closed) closedSeen.add(c.id);
      trains.forEach((t, i) => {
        if (t.direction !== last[i]) reversals[i]!++;
        last[i] = t.direction;
      });
      for (let i = 0; i <= TRAIN_LENGTH; i += 23) {
        sampleRoute(a!, trains[0]!.arc - trains[0]!.direction * i, pa);
        for (let j = 0; j <= TRAIN_LENGTH; j += 23) {
          sampleRoute(b!, trains[1]!.arc - trains[1]!.direction * j, pb);
          minGap = Math.min(minGap, Math.hypot(pa[0]! - pb[0]!, pa[2]! - pb[2]!));
        }
      }
    }
    // Centre lines stay apart by more than a car width (3.1 m) plus clearance.
    expect(minGap).toBeGreaterThan(5);
    // Both keep running end to end (no deadlock) and every crossing closes on its own.
    expect(reversals[0]).toBeGreaterThanOrEqual(4);
    expect(reversals[1]).toBeGreaterThanOrEqual(4);
    expect([...closedSeen].sort()).toEqual(['branch', 'main', 'trunk']);
    dynamics.dispose();
  });
});

/** The test network plus a second smooth branch to the south: four dead ends, one crossing each. */
function fourEnds(): unknown {
  const base = manifest() as { crossings: unknown[]; rails: unknown[] };
  return {
    ...base,
    crossings: [...base.crossings, crossing('south', 2500, -299.5)],
    rails: [
      ...base.rails,
      {
        id: 'south',
        points: [
          [1000, 10, 0],
          [1500, 10, -100],
          [2000, 10, -250],
          [2500, 10, -300],
          [3000, 10, -300],
        ],
      },
    ],
  };
}

describe('three trains', () => {
  test('a third route covers what two shuttles cannot, and every crossing has a train', () => {
    const parsed = parseCrossingManifest(fourEnds())!;
    const centres = parsed.crossings.map(c => c.centre);
    expect(chooseTrainRoutes(parsed.rails, centres, 2)).toHaveLength(2);
    expect(chooseTrainRoutes(parsed.rails, centres, 3)).toHaveLength(3);

    const scene = sceneFor();
    const dynamics = createCrossingDynamics(scene, parsed);
    dynamics.update(0.1);
    const start = dynamics.debug.state();
    expect(start.trains).toHaveLength(3);
    for (const c of start.crossings) {
      expect(c.train).not.toBeNull();
      expect(c.arc).not.toBeNull();
      expect(c.closed).toBe(false);
    }
    // Three trains still draw as two meshes plus instances.
    const cars = scene.meshes.filter(m => m.name.startsWith('dynamic/train'));
    expect(cars).toHaveLength(12);
    const closedSeen = new Set<string>();
    // No train starves: each waits at most for the other two to pass the shared trunk.
    const run = start.trains.map(() => 0);
    const longest = start.trains.map(() => 0);
    for (let step = 0; step < 12000; step++) {
      dynamics.update(0.5);
      const { trains, crossings } = dynamics.debug.state();
      for (const c of crossings) if (c.closed) closedSeen.add(c.id);
      trains.forEach((t, i) => {
        run[i] = t.waiting ? run[i]! + 0.5 : 0;
        longest[i] = Math.max(longest[i]!, run[i]!);
      });
    }
    for (const wait of longest) expect(wait).toBeLessThan(600);
    expect([...closedSeen].sort()).toEqual(['branch', 'main', 'south', 'trunk']);
    dynamics.dispose();
  });
});
