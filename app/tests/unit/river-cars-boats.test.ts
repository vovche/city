import { describe, expect, test } from 'bun:test';
import { createCityImpacts } from '../../src/app/city-impacts';
import {
  BOAT_DRAUGHT_M,
  STROKE_S,
  stepBoat,
  underHull,
  type BoatState,
} from '../../src/drive/boat-motion';
import {
  beachBoat,
  BOAT_SPACING_M,
  chainLines,
  placeBoats,
  type Point,
} from '../../src/drive/boat-spots';
import boats from '../../src/drive/boats.json';
import {
  CYBERTRUCK_MODEL,
  FLOAT_DRAFT_M,
  rideHeight,
  SINK_DEPTH_M,
  SINK_DROP_M,
  SINK_S,
  sinkPose,
  sinks,
} from '../../src/drive/water-rules';
import { steers } from '../../src/input/steering';

describe('cars in the river', () => {
  test('a car in deep water sinks, in a puddle or on a bridge it does not', () => {
    expect(sinks('hero/sedan', 0, SINK_DEPTH_M + 0.1)).toBe(true);
    expect(sinks(undefined, 0, SINK_DEPTH_M - 0.1)).toBe(false);
    expect(sinks('hero/sedan', 6, 1)).toBe(false);
    expect(sinks('hero/sedan', 0, null)).toBe(false);
  });

  test('the Cybertruck floats and stands on its wheels again at the bank', () => {
    expect(sinks(CYBERTRUCK_MODEL, 0, 5)).toBe(false);
    expect(rideHeight(0, 3)).toBe(3 - FLOAT_DRAFT_M);
    expect(rideHeight(2.9, 3)).toBe(2.9);
    expect(rideHeight(1, null)).toBe(1);
  });

  test('sinking goes down all the way, nose first', () => {
    expect(sinkPose(0)).toEqual({ drop: 0, pitch: 0 });
    expect(sinkPose(SINK_S / 2).pitch).toBeGreaterThan(0);
    expect(sinkPose(SINK_S).drop).toBe(SINK_DROP_M);
  });

  test('drowning is a knockout of its own, with a respawn', () => {
    const shown: string[] = [];
    let placed = 0;
    const impacts = createCityImpacts({
      view: { show: kind => void shown.push(kind), hide: () => undefined },
      respawn: { prepare: () => undefined, ready: () => true, place: () => void placed++ },
      onDown: () => undefined,
      onUp: () => undefined,
    });
    impacts.drown();
    expect(impacts.kind()).toBe('drowned');
    const frame = { dt: 1, active: true, walker: null, car: null, traffic: null, crossings: null };
    for (let i = 0; i < 12; i++) impacts.update(frame);
    expect(placed).toBe(1);
    expect(impacts.kind()).toBeNull();
    expect(shown).toContain('drowned');
  });
});

describe('boats on the river', () => {
  test('river ways are joined whatever their order and direction', () => {
    const chains = chainLines([
      [
        [200, 0],
        [100, 0],
      ],
      [
        [0, 0],
        [100, 0],
      ],
    ]);
    expect(chains).toHaveLength(1);
    expect(chains[0]).toHaveLength(3);
  });

  test('one boat every 2-3 km, the same every time', () => {
    const rivers = new Map<string, Point[][]>([
      [
        'r',
        [
          [
            [0, 0],
            [10_000, 0],
          ],
        ],
      ],
    ]);
    const spots = placeBoats(rivers, 20_000);
    expect(placeBoats(rivers, 20_000)).toEqual(spots);
    expect(spots.length).toBe(4);
    for (let i = 1; i < spots.length; i++)
      expect(spots[i]!.x - spots[i - 1]!.x).toBe(BOAT_SPACING_M);
    expect(BOAT_SPACING_M).toBeGreaterThanOrEqual(2000);
    expect(BOAT_SPACING_M).toBeLessThanOrEqual(3000);
    expect(boats.length).toBeGreaterThan(10);
  });

  /** A river along x, 14 m wide, 1 m deep, between flat banks. */
  const depth = (_x: number, z: number): number => (Math.abs(z) < 7 ? 1 : -0.2);

  test('a boat lies on the waterline with its bow on land', () => {
    const at = beachBoat({ x: 0, z: 0, tx: 1, tz: 0, river: 'r' }, depth, () => true)!;
    expect(Math.abs(at.z)).toBeCloseTo(7, 0);
    expect(depth(at.x - Math.sin(at.yaw) * 2, at.z - Math.cos(at.yaw) * 2)).toBeLessThanOrEqual(0);
    expect(beachBoat({ x: 0, z: 40, tx: 1, tz: 0, river: 'r' }, depth, () => true)).toBeNull();
    expect(beachBoat({ x: 0, z: 0, tx: 1, tz: 0, river: 'r' }, depth, () => false)).toBeNull();
  });

  test('rowing moves the boat, the bank stops it, and it can back away', () => {
    // Bow to +z.
    const boat: BoatState = { x: 0, z: 0, yaw: Math.PI, speed: 0, stroke: 0 };
    const run = (row: number, seconds: number): void => {
      for (let t = 0; t < seconds; t += 1 / 30) stepBoat(boat, row, 0, 1 / 30, depth);
    };
    run(1, STROKE_S);
    expect(boat.z).toBeGreaterThan(1);
    run(1, 30);
    expect(boat.z).toBeLessThan(7);
    expect(underHull(boat.x, boat.z, boat.yaw, depth)).toBeGreaterThan(0);
    const aground = boat.z;
    run(-1, 6);
    expect(boat.z).toBeLessThan(aground - 1);
  });

  const hold = (
    boat: BoatState,
    row: number,
    turn: number,
    seconds: number,
    water: (x: number, z: number) => number,
  ): void => {
    for (let t = 0; t < seconds; t += 1 / 30) stepBoat(boat, row, turn, 1 / 30, water);
  };

  test('a boat on the shallows is not frozen: it turns and slides to the deeper water', () => {
    // Too shallow everywhere near, deeper towards −z.
    const shelf = (_x: number, z: number): number => (z < -4 ? 0.6 : z < 4 ? 0.05 : -0.2);
    for (const [row, turn] of [
      [1, 0],
      [-1, 0],
      [0, 1],
    ] as const) {
      const boat: BoatState = { x: 0, z: 0, yaw: Math.PI / 2, speed: 0, stroke: 0 };
      hold(boat, row, turn, 20, shelf);
      expect(underHull(boat.x, boat.z, boat.yaw, shelf)).toBeGreaterThan(BOAT_DRAUGHT_M);
    }
  });

  test('turning beside a bank pushes the boat off it instead of sticking', () => {
    const boat: BoatState = { x: 0, z: 6.5, yaw: Math.PI / 2, speed: 0, stroke: 0 };
    hold(boat, 0, 1, 8, depth);
    expect(Math.abs(boat.yaw - Math.PI / 2)).toBeGreaterThan(3);
    expect(underHull(boat.x, boat.z, boat.yaw, depth)).toBeGreaterThan(BOAT_DRAUGHT_M);
  });

  test('every seat reads the keys as steering, whatever the camera', () => {
    const none = { driveActive: false, heliActive: false, walker: { riding: () => false } };
    expect(steers(none)).toBe(false);
    expect(steers({ ...none, boating: { aboard: () => true } })).toBe(true);
    expect(steers({ ...none, walker: { riding: () => true } })).toBe(true);
    expect(steers({ ...none, driveActive: true })).toBe(true);
  });
});
