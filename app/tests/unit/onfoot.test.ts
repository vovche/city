import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { BUTTON, type PlayerInput } from '../../src/game/state';
import {
  createCityCollision,
  boxFromPose,
  terrainHeight,
  type CollisionSurface,
} from '../../src/drive/city-collision';
import { SWIM_SINK_M, SWIM_SPEED_MPS } from '../../src/drive/swim';
import { createWaterField } from '../../src/drive/water-field';
import {
  createCityWalker,
  JUMP_WINDUP_S,
  findExitPlacement,
  WALKER_RADIUS_M,
} from '../../src/drive/onfoot';
import { createCarFleet, carFootprintDistance } from '../../src/drive/car-fleet';
import { nearestEnterCandidate, ENTER_DISTANCE_M } from '../../src/drive/city-enter';
import {
  createParkedMask,
  hideParkedCarInMeshes,
  fallbackParkedPaint,
} from '../../src/drive/parked-mask';
import { createTraffic, type Traffic, type TrafficCarInfo } from '../../src/traffic/traffic';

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

/** Flat 400 m square of terrain centred on the origin with optional height callback. */
function flatSurface(extra: Partial<CollisionSurface> = {}): CollisionSurface {
  const n = 4;
  const heights: number[][] = [];
  for (let iz = 0; iz <= n; iz++) heights.push(new Array<number>(n + 1).fill(0));
  return {
    terrain: { x0: -200, z0: -200, cell: 100, n, heights },
    buildings: [],
    ...extra,
  };
}

function input(partial: Partial<PlayerInput> = {}): PlayerInput {
  return {
    seq: 1,
    forward: 0,
    strafe: 0,
    yaw: 0,
    buttons: 0,
    ...partial,
  };
}

function triangle(y: number, minX: number, maxX: number, minZ: number, maxZ: number): number[] {
  return [minX, y, minZ, maxX, y, minZ, minX, y, maxZ];
}

describe('exit placement search', () => {
  const car = { x: 0, z: 0, yaw: 0, halfLength: 2.1, halfWidth: 0.9 };

  test('prefers the driver door on the left and never inside the car', () => {
    const collision = createCityCollision(flatSurface());
    const spot = findExitPlacement(collision, createWaterField(), car);
    expect(spot).not.toBeNull();
    expect(spot!.x).toBeLessThan(-car.halfWidth);
    expect(Math.abs(spot!.z)).toBeLessThan(2);
    expect(Math.hypot(spot!.x, spot!.z)).toBeGreaterThan(car.halfWidth);
    expect(spot!.yaw).toBeCloseTo(car.yaw, 6);
  });

  test('walks round to the passenger side when a building blocks the driver door', () => {
    // Building east of the left side? Left is −x: put a wall box on the whole −x side.
    const building = [-6, -4, -1.19, -4, -1.19, 4, -6, 4, 0, 10];
    const collision = createCityCollision(flatSurface({ buildings: [building] }));
    const spot = findExitPlacement(collision, createWaterField(), car);
    expect(spot).not.toBeNull();
    expect(spot!.x).toBeGreaterThan(car.halfWidth);
    expect(collision.isClear(spot!.x, spot!.z, WALKER_RADIUS_M)).toBe(true);
  });

  test('rejects the river side when the ground there is deep water', () => {
    const water = createWaterField();
    // Water covering everything left of the car at 1.5 m depth (two triangles = full square).
    water.addTile(
      't',
      Float32Array.from([
        -50, 1.5, -50, -0.5, 1.5, -50, -0.5, 1.5, 50, -50, 1.5, -50, -0.5, 1.5, 50, -50, 1.5, 50,
      ]),
    );
    const collision = createCityCollision(flatSurface());
    const spot = findExitPlacement(collision, water, car);
    expect(spot).not.toBeNull();
    expect(spot!.x).toBeGreaterThan(car.halfWidth);
  });

  test('finds the front or rear when both sides are blocked by parked cars', () => {
    const rows = [
      [-2.2, 0, 0, 1, 4.2, 1.8],
      [2.2, 0, 0, 1, 4.2, 1.8],
    ];
    const collision = createCityCollision(flatSurface({ cars: rows }));
    const spot = findExitPlacement(collision, createWaterField(), car, 1);
    expect(spot).not.toBeNull();
    expect(Math.abs(spot!.z)).toBeGreaterThan(car.halfLength);
    expect(collision.isClear(spot!.x, spot!.z, WALKER_RADIUS_M)).toBe(true);
  });

  test('returns null when no spot within reach is walkable', () => {
    const building = [-30, -30, 30, -30, 30, 30, -30, 30, 0, 10];
    const collision = createCityCollision(flatSurface({ buildings: [building] }));
    expect(findExitPlacement(collision, createWaterField(), car)).toBeNull();
  });
});

describe('city walker', () => {
  test('follows the terrain height while walking and jumping', () => {
    const slope = (x: number): number => x * 0.1;
    const surface = flatSurface();
    for (let iz = 0; iz <= surface.terrain.n; iz++) {
      for (let ix = 0; ix <= surface.terrain.n; ix++) {
        surface.terrain.heights[iz]![ix] = slope(surface.terrain.x0 + ix * surface.terrain.cell);
      }
    }
    const collision = createCityCollision(surface);
    const walker = createCityWalker(collision, createWaterField());
    walker.place(-20, 0, -Math.PI / 2); // yaw −π/2 faces +x (uphill)
    expect(walker.groundAt(-20, 0)).toBeCloseTo(terrainHeight(surface.terrain, -20, 0) + 0.12, 5);
    for (let i = 0; i < 30; i++) walker.step(input({ forward: 1, yaw: -Math.PI / 2 }), 1 / 30);
    const after = walker.get();
    expect(after.x).toBeGreaterThan(-20);
    expect(after.y).toBeCloseTo(walker.groundAt(after.x, after.z), 4);
    expect(after.grounded).toBe(true);
    // Somebody who stands gathers first, then rises and lands back on the ground.
    let jumped = walker.step(input({ yaw: -Math.PI / 2, buttons: BUTTON.JUMP }), 1 / 30);
    expect(jumped).toMatchObject({ grounded: true, windup: JUMP_WINDUP_S });
    for (let i = 0; i < 3; i++)
      jumped = walker.step(input({ yaw: -Math.PI / 2, buttons: BUTTON.JUMP }), 1 / 30);
    expect(jumped.y).toBeGreaterThan(walker.groundAt(jumped.x, jumped.z));
    expect(jumped.grounded).toBe(false);
    for (let i = 0; i < 120; i++)
      jumped = walker.step(input({ yaw: -Math.PI / 2, buttons: 0 }), 1 / 30);
    expect(jumped.grounded).toBe(true);
    expect(jumped.y).toBeCloseTo(walker.groundAt(jumped.x, jumped.z), 4);
    // A runner leaps at once.
    const run = { forward: 1, yaw: -Math.PI / 2 };
    walker.step(input(run), 1 / 30);
    expect(walker.step(input({ ...run, buttons: BUTTON.JUMP }), 1 / 30).grounded).toBe(false);
  });

  test('buildings and parked cars block the walker', () => {
    const building = [2, -4, 4, -4, 4, 4, 2, 4, 0, 12];
    const parked = [0, -8, 0, 1, 4.5, 1.78];
    const collision = createCityCollision(flatSurface({ buildings: [building], cars: [parked] }));
    const walker = createCityWalker(collision, createWaterField());
    walker.place(0, 0, 0); // faces −z, the parked car spans z −10.25…−5.75 around x 0
    let state = walker.get();
    for (let i = 0; i < 90; i++) state = walker.step(input({ forward: 1, yaw: 0 }), 1 / 30);
    // Stopped at the car's rear edge (z = −8 + length/2 + radius) instead of passing through.
    expect(state.z).toBeGreaterThan(-5.75 + 0.2);
    expect(state.z).toBeLessThan(-4);
    // Now walk east into the building wall at x = 2 from the open street.
    walker.place(0, 0, -Math.PI / 2);
    for (let i = 0; i < 120; i++)
      state = walker.step(input({ forward: 1, yaw: -Math.PI / 2 }), 1 / 30);
    expect(state.x).toBeLessThan(2);
    expect(state.x).toBeGreaterThan(1);
  });

  test('wades where it is shallow, swims where it is deep and walks out again', () => {
    const water = createWaterField();
    // Surface at y = 0.3 over x > 5 to wade in, at y = 2 over x > 20 to swim in.
    water.addTile('shallow', Float32Array.from(triangle(0.3, 5, 30, -50, 50)));
    water.addTile('deep', Float32Array.from(triangle(2, 20, 60, -50, 50)));
    const collision = createCityCollision(flatSurface());
    const walker = createCityWalker(collision, water);
    walker.place(2, 0, 0);
    let state = walker.get();
    const east = input({ strafe: 1 });
    for (let i = 0; i < 90 && state.x < 12; i++) state = walker.step(east, 1 / 30);
    expect(state.swimming).toBe(false);
    expect(state.y).toBeLessThan(0.2);
    for (let i = 0; i < 300 && state.x < 27; i++) state = walker.step(east, 1 / 30);
    expect(state.swimming).toBe(true);
    expect(state.y).toBeCloseTo(2 - SWIM_SINK_M, 5);
    // No jumping out of deep water, and a slower way than on land.
    const before = state.x;
    state = walker.step(input({ strafe: 1, buttons: BUTTON.JUMP }), 1 / 30);
    expect(state.grounded).toBe(true);
    expect(state.y).toBeCloseTo(2 - SWIM_SINK_M, 5);
    expect(state.x - before).toBeCloseTo(SWIM_SPEED_MPS / 30, 5);
    for (let i = 0; i < 600 && state.x > 2; i++) state = walker.step(input({ strafe: -1 }), 1 / 30);
    expect(state.x).toBeLessThanOrEqual(2);
    expect(state.swimming).toBe(false);
  });

  test('bridge decks carry the walker across water', () => {
    const water = createWaterField();
    water.addTile(
      'river',
      Float32Array.from([-50, 1, -50, 50, 1, -50, 50, 1, 50, -50, 1, -50, 50, 1, 50, -50, 1, 50]),
    );
    const collision = createCityCollision(flatSurface({ bridges: [[4, -10, 0, 15, 10, 0, 15]] }));
    expect(collision.walkHeight(0, 0)).toBeCloseTo(15, 5);
    expect(collision.walkHeight(0, 20)).toBeCloseTo(0, 5);
    const walker = createCityWalker(collision, water);
    walker.place(0, 0, 0);
    const state = walker.step(input({ forward: 1, yaw: 0 }), 1 / 30);
    expect(state.y).toBeCloseTo(15.12, 4);
    const overBed = createCityWalker(collision, water, () => -1);
    overBed.place(0, 0, 0);
    expect(overBed.step(input({ forward: 1 }), 1 / 30).y).toBeCloseTo(15.01, 4);
    // Exiting on the bridge deck next to deep water is allowed (the hero stands on the deck).
    const car = { x: 0, z: 0, yaw: 0, halfLength: 2.1, halfWidth: 0.9 };
    const spot = findExitPlacement(collision, water, car);
    expect(spot).not.toBeNull();
    expect(collision.walkHeight(spot!.x, spot!.z)).toBeCloseTo(15, 5);
  });

  test('steep banks slide the walker downhill and cannot be climbed', () => {
    // 45° slope: height = x over the whole grid.
    const surface = flatSurface();
    for (let iz = 0; iz <= surface.terrain.n; iz++) {
      for (let ix = 0; ix <= surface.terrain.n; ix++) {
        surface.terrain.heights[iz]![ix] = surface.terrain.x0 + ix * surface.terrain.cell;
      }
    }
    const collision = createCityCollision(surface);
    const walker = createCityWalker(collision, createWaterField());
    walker.place(10, 0, -Math.PI / 2); // faces uphill (+x)
    let state = walker.get();
    for (let i = 0; i < 60; i++)
      state = walker.step(input({ forward: 1, yaw: -Math.PI / 2 }), 1 / 30);
    // The uphill push cannot overcome the slide: the walker ends lower than it started.
    expect(state.x).toBeLessThan(10);
    expect(state.y).toBeLessThan(10 + 0.12 + 0.1);
  });
});

describe('water field', () => {
  test('resolves the surface height per tile and forgets unloaded tiles', () => {
    const water = createWaterField();
    water.addTile('a', Float32Array.from(triangle(5, 0, 10, 0, 10)));
    expect(water.surfaceAt(5, 5)).toBeCloseTo(5, 5);
    expect(water.surfaceAt(20, 5)).toBeNull();
    expect(water.triangleCount()).toBe(1);
    water.addTile('b', Float32Array.from(triangle(7, 0, 10, 0, 10)));
    expect(water.surfaceAt(5, 5)).toBeCloseTo(7, 5);
    water.removeTile('b');
    expect(water.surfaceAt(5, 5)).toBeCloseTo(5, 5);
    water.removeTile('a');
    expect(water.surfaceAt(5, 5)).toBeNull();
  });
});

describe('nearest car selection', () => {
  function fakeTraffic(car: TrafficCarInfo | null): Traffic {
    return {
      update() {},
      forEachMovingCar() {},
      setObstacles() {},
      panic() {},
      nearest: () => car,
      take: () => car,
      snapshot: () => (car ? [car] : []),
      count: () => (car ? 1 : 0),
      dispose() {},
    };
  }
  const trafficCar = (x: number, z: number, dist: number): TrafficCarInfo => ({
    index: 7,
    x,
    y: 0,
    z,
    yaw: 0,
    kind: 'van',
    paint: 4,
    dist,
    active: true,
  });

  test('picks the nearest of runtime, package parked and traffic cars within 3 m', () => {
    const collision = createCityCollision(flatSurface({ cars: [[10, 0, 0, 1, 4.5, 1.78]] }));
    const scene = sceneFor();
    const fleet = createCarFleet(scene);
    // Runtime car at (0, 0): point (0, 3) is 3 - 0.89 = 2.11 m away.
    const mesh = fleet.createMesh('sedan', 1);
    fleet.park({ kind: 'sedan', paint: 1, mesh, x: 0, y: 0, z: 0, yaw: 0 });
    const fromRuntime = nearestEnterCandidate({ collision, fleet, traffic: null, x: 0, z: 3 });
    expect(fromRuntime?.source).toBe('runtime');
    expect(fromRuntime?.dist).toBeCloseTo(3 - 4.18 / 2, 5);
    // Near the package parked car at (10, 0), footprint spans z ±0.89: (10, 1.5) → 0.61 m.
    const fromParked = nearestEnterCandidate({
      collision,
      fleet,
      traffic: fakeTraffic(trafficCar(10, 1.5, 2.5)),
      x: 10,
      z: 1.5,
    });
    expect(fromParked?.source).toBe('parked');
    // Traffic car footprint right on the hero wins over a farther parked car.
    const fromTraffic = nearestEnterCandidate({
      collision,
      fleet,
      traffic: fakeTraffic(trafficCar(10, 4, 0)),
      x: 10,
      z: 4,
    });
    expect(fromTraffic?.source).toBe('traffic');
    expect(fromTraffic?.kind).toBe('van');
    // Nothing within 3 m when far away.
    expect(nearestEnterCandidate({ collision, fleet, traffic: null, x: 100, z: 100 })).toBeNull();
    expect(ENTER_DISTANCE_M).toBe(3);
  });

  test('taken package parked cars are no longer offered', () => {
    const collision = createCityCollision(flatSurface({ cars: [[10, 0, 0, 1, 4.5, 1.78]] }));
    const scene = sceneFor();
    const fleet = createCarFleet(scene);
    expect(nearestEnterCandidate({ collision, fleet, traffic: null, x: 10, z: 1.5 })?.source).toBe(
      'parked',
    );
    collision.takeParked(0);
    expect(nearestEnterCandidate({ collision, fleet, traffic: null, x: 10, z: 1.5 })).toBeNull();
  });

  test('uses the traffic layer nearest car with its real footprint distance', () => {
    const scene = sceneFor();
    const terrain = {
      x0: -500,
      z0: -500,
      cell: 1000,
      n: 1,
      heights: [
        [0, 0],
        [0, 0],
      ],
    };
    const traffic = createTraffic(scene, {
      terrain,
      roads: [
        [
          'residential',
          [
            [0, 0],
            [300, 0],
          ],
        ],
      ],
    })!;
    traffic.update(0.01, { x: 100, z: 0 });
    const cars = traffic.snapshot();
    expect(cars.length).toBeGreaterThan(0);
    const car = cars[0]!;
    const hit = traffic.nearest(car.x, car.z, 5);
    expect(hit?.index).toBe(car.index);
    const taken = traffic.take(car.index)!;
    expect(taken.index).toBe(car.index);
    expect(traffic.count()).toBe(cars.length - 1);
    // Another car may overlap the same spot on this one-road fixture, but never the taken one.
    expect(traffic.nearest(car.x, car.z, 5)?.index).not.toBe(car.index);
    expect(carFootprintDistance(car.x, car.z, car, car.kind)).toBe(0);
  });
});

describe('driving → on foot → other car → back to the first car', () => {
  test('state transitions keep the left cars parked with live colliders', () => {
    const scene = sceneFor();
    const surface = flatSurface({
      cars: [[30, 0, 1, 0, 4.5, 1.78]], // package parked saloon along +x at x = 30
    });
    const collision = createCityCollision(surface);
    const water = createWaterField();
    const walker = createCityWalker(collision, water);
    const fleet = createCarFleet(scene);

    // 1. Driving the first (free) car at P1 = (0, 0).
    const p1 = { x: 0, z: 0, yaw: 0 };
    const b1 = { halfLength: 2.09, halfWidth: 0.89 };
    const exit1 = findExitPlacement(collision, water, { ...p1, ...b1 })!;
    expect(exit1).not.toBeNull();
    const firstMesh = fleet.createMesh('sedan', 3);
    const first = fleet.park({
      kind: 'sedan',
      paint: 3,
      mesh: firstMesh,
      x: p1.x,
      y: 0,
      z: p1.z,
      yaw: p1.yaw,
    });
    collision.addRuntime(first.id, boxFromPose(p1.x, p1.z, p1.yaw, b1.halfLength, b1.halfWidth));
    walker.place(exit1.x, exit1.z, exit1.yaw);
    // On foot next to the left car: it is the nearest boardable car and still blocks movement.
    let candidate = nearestEnterCandidate({
      collision,
      fleet,
      traffic: null,
      x: exit1.x,
      z: exit1.z,
    });
    expect(candidate?.source).toBe('runtime');
    expect(candidate?.source === 'runtime' && candidate.id).toBe(first.id);
    expect(collision.collideCircle(p1.x, p1.z, 0.5).hit).toBe(true);

    // 2. Walk to the package parked car at (30, 0); its footprint is z ∈ [−0.89, 0.89].
    walker.place(30, 1.6, Math.PI);
    candidate = nearestEnterCandidate({
      collision,
      fleet,
      traffic: null,
      x: 30,
      z: 1.6,
    });
    expect(candidate?.source).toBe('parked');
    expect(candidate?.source === 'parked' && candidate.index).toBe(0);
    // Board the package car: its static collider is suppressed and its look becomes driven.
    collision.takeParked(0);
    const parkedInfo = collision.parkedCar(0)!;
    const secondMesh = fleet.createMesh(parkedInfo.kind, 2);
    const secondId = 2;
    const secondPose = { x: 30, z: 0, yaw: parkedInfo.yaw };
    // The first car is still parked with a live collider while the second car is driven away.
    expect(fleet.list().some(car => car.id === first.id)).toBe(true);
    expect(collision.collideCircle(p1.x, p1.z, 0.5).hit).toBe(true);
    expect(collision.isClear(30, 0, 0.5)).toBe(true);
    void secondId;
    void secondMesh;

    // 3. Park the second car at P2 = (60, 0) and exit onto the driver door side.
    const p2 = { x: 60, z: 0, yaw: secondPose.yaw };
    const b2 = { halfLength: parkedInfo.length / 2, halfWidth: parkedInfo.width / 2 };
    const exit2 = findExitPlacement(collision, water, { ...p2, ...b2 })!;
    expect(exit2).not.toBeNull();
    const second = fleet.park({
      kind: parkedInfo.kind,
      paint: 2,
      mesh: secondMesh,
      x: p2.x,
      y: 0,
      z: p2.z,
      yaw: p2.yaw,
    });
    collision.addRuntime(second.id, boxFromPose(p2.x, p2.z, p2.yaw, b2.halfLength, b2.halfWidth));
    walker.place(exit2.x, exit2.z, exit2.yaw);
    expect(fleet.list()).toHaveLength(2);
    expect(collision.collideCircle(p2.x, p2.z, 0.5).hit).toBe(true);

    // 4. Walk back to the first car and board it again: the same mesh comes back to the wheel.
    walker.place(exit1.x, exit1.z, exit1.yaw);
    candidate = nearestEnterCandidate({
      collision,
      fleet,
      traffic: null,
      x: exit1.x,
      z: exit1.z,
    });
    expect(candidate?.source).toBe('runtime');
    expect(candidate?.source === 'runtime' && candidate.id).toBe(first.id);
    const taking = fleet.remove(first.id)!;
    collision.removeRuntime(first.id);
    expect(taking.mesh).toBe(firstMesh);
    expect(taking.kind).toBe('sedan');
    expect(taking.paint).toBe(3);
    // The second car stays parked and solid; the first is no longer a parked obstacle.
    expect(fleet.list()).toHaveLength(1);
    expect(fleet.list()[0]!.id).toBe(second.id);
    expect(collision.collideCircle(p2.x, p2.z, 0.5).hit).toBe(true);
    expect(collision.collideCircle(p1.x, p1.z, 0.5).hit).toBe(false);
  });
});

describe('parked car masking in tile meshes', () => {
  function boxMesh(paintName: string, cx: number, cz: number): Mesh {
    const positions: number[] = [];
    const indices: number[] = [];
    const addQuad = (corners: number[][]): void => {
      const base = positions.length / 3;
      for (const corner of corners) positions.push(corner[0]!, corner[1]!, corner[2]!);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    // Length along z (yaw 0: nose at −z), width along x, like the parked-car generator's rows.
    const x0 = cx - 0.9;
    const x1 = cx + 0.9;
    const z0 = cz - 2.2;
    const z1 = cz + 2.2;
    const y0 = 0.1;
    const y1 = 1.2;
    addQuad([
      [x0, y1, z0],
      [x1, y1, z0],
      [x1, y1, z1],
      [x0, y1, z1],
    ]);
    addQuad([
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y1, z0],
      [x0, y1, z0],
    ]);
    addQuad([
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ]);
    const mesh = new Mesh(paintName, sceneFor());
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.applyToMesh(mesh);
    return mesh;
  }

  test('collapses only the target car triangles and reports its paint', () => {
    const scene = sceneFor();
    const red = boxMesh('static/okhtyrka/car_red', 0, 0);
    const white = boxMesh('static/okhtyrka/car_white', 20, 0);
    const car = {
      index: 0,
      x: 0,
      z: 0,
      yaw: 0,
      length: 4.5,
      width: 1.78,
      kind: 'sedan' as const,
      box: boxFromPose(0, 0, 0, 2.25, 0.89),
    };
    const beforeWhite = Array.from(white.getVerticesData(VertexBuffer.PositionKind)!);
    const result = hideParkedCarInMeshes([red, white], car, 0);
    expect(result.paint).toBe(3); // CAR_PAINTS[3] = red
    expect(result.triangles).toBeGreaterThan(0);
    // Red car triangles collapsed: every triangle now has zero area.
    const redPos = red.getVerticesData(VertexBuffer.PositionKind)!;
    const redIdx = red.getIndices()!;
    for (let i = 0; i + 2 < redIdx.length; i += 3) {
      const a = redIdx[i]! * 3;
      const b = redIdx[i + 1]! * 3;
      const c = redIdx[i + 2]! * 3;
      expect(redPos[b]).toBeCloseTo(redPos[a]!, 5);
      expect(redPos[b + 1]).toBeCloseTo(redPos[a + 1]!, 5);
      expect(redPos[b + 2]).toBeCloseTo(redPos[a + 2]!, 5);
      expect(redPos[c]).toBeCloseTo(redPos[a]!, 5);
    }
    // The white car at x = 20 is untouched.
    expect(Array.from(white.getVerticesData(VertexBuffer.PositionKind)!)).toEqual(beforeWhite);
    void scene;

    const mask = createParkedMask({
      tileIdFor: () => 't',
      meshesOf: () => [red, white],
      baseHeight: () => 0,
    });
    expect(mask.count()).toBe(0);
    expect(fallbackParkedPaint(10, 20)).toBeGreaterThanOrEqual(0);
  });

  test('hides a car inside the merged per-tile parked batch and reads its paint', () => {
    const scene = sceneFor();
    const mesh = boxMesh('static/okhtyrka/parked-parts', 0, 0);
    const count = mesh.getTotalVertices();
    mesh.metadata = { parkedParts: [{ part: 'car_green', start: 0, count }] };
    const car = {
      index: 2,
      x: 0,
      z: 0,
      yaw: 0,
      length: 4.5,
      width: 1.78,
      kind: 'sedan' as const,
      box: boxFromPose(0, 0, 0, 2.25, 0.89),
    };
    const result = hideParkedCarInMeshes([mesh], car, 0);
    expect(result.paint).toBe(5); // CAR_PAINTS[5] = green from the part vertex range
    expect(result.triangles).toBeGreaterThan(0);
    const pos = mesh.getVerticesData(VertexBuffer.PositionKind)!;
    const idx = mesh.getIndices()!;
    expect(pos[idx[0]! * 3]).toBeCloseTo(pos[idx[1]! * 3]!, 5);
    expect(pos[idx[0]! * 3 + 1]).toBeCloseTo(pos[idx[1]! * 3 + 1]!, 5);
    expect(pos[idx[0]! * 3 + 2]).toBeCloseTo(pos[idx[1]! * 3 + 2]!, 5);
    void scene;
  });

  test('a mask remembers hidden cars for a later tile reload', () => {
    const scene = sceneFor();
    const car = {
      index: 4,
      x: 0,
      z: 0,
      yaw: 0,
      length: 4.5,
      width: 1.78,
      kind: 'sedan' as const,
      box: boxFromPose(0, 0, 0, 2.25, 0.89),
    };
    let meshes: Mesh[] = [boxMesh('static/okhtyrka/car_blue', 0, 0)];
    const mask = createParkedMask({
      tileIdFor: () => 't',
      meshesOf: () => meshes,
      baseHeight: () => 0,
    });
    const first = mask.hide(4, car);
    expect(first.paint).toBe(4); // blue
    expect(mask.count()).toBe(1);
    // Reload: a fresh mesh from the same GLB; applyTile hides it again.
    meshes = [boxMesh('static/okhtyrka/car_blue', 0, 0)];
    mask.applyTile('t');
    const pos = meshes[0]!.getVerticesData(VertexBuffer.PositionKind)!;
    const idx = meshes[0]!.getIndices()!;
    expect(pos[idx[0]! * 3]).toBeCloseTo(pos[idx[1]! * 3]!, 5);
    expect(mask.collapsedTriangles()).toBeGreaterThan(first.triangles);
    void scene;
  });

  test('hides and detects car_beige (6) and car_brown (7) from a merged parked-parts mesh', () => {
    const scene = sceneFor();
    const beige = boxMesh('static/okhtyrka/parked-parts', 0, 0);
    const beigeCount = beige.getTotalVertices();
    beige.metadata = { parkedParts: [{ part: 'car_beige', start: 0, count: beigeCount }] };
    const beigeCar = {
      index: 10,
      x: 0,
      z: 0,
      yaw: 0,
      length: 4.5,
      width: 1.78,
      kind: 'sedan' as const,
      box: boxFromPose(0, 0, 0, 2.25, 0.89),
    };
    const beigeRes = hideParkedCarInMeshes([beige], beigeCar, 0);
    expect(beigeRes.paint).toBe(6);
    expect(beigeRes.triangles).toBeGreaterThan(0);

    const brown = boxMesh('static/okhtyrka/parked-parts', 15, 0);
    const brownCount = brown.getTotalVertices();
    brown.metadata = { parkedParts: [{ part: 'car_brown', start: 0, count: brownCount }] };
    const brownCar = {
      index: 11,
      x: 15,
      z: 0,
      yaw: 0,
      length: 4.5,
      width: 1.78,
      kind: 'sedan' as const,
      box: boxFromPose(15, 0, 0, 2.25, 0.89),
    };
    const brownRes = hideParkedCarInMeshes([brown], brownCar, 0);
    expect(brownRes.paint).toBe(7);
    expect(brownRes.triangles).toBeGreaterThan(0);
    void scene;
  });
});
