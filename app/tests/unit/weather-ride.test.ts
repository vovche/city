import { describe, expect, test } from 'bun:test';
import { createBog, stepBog, SWINGS_NEEDED, type BogInput } from '../../src/drive/bog';
import { spotAt, spotInCell } from '../../src/drive/potholes';
import { buildGroundTile, surfaceTopAt } from '../../src/drive/surface-arrays';
import { surfaceKindOf, SURFACE_KINDS } from '../../src/drive/surface-kind';
import { nearestRoadSpot } from '../../src/drive/tow';
import { isOffroadModel, tractionFor } from '../../src/drive/traction';
import { createVehicleState, stepVehicle } from '../../src/drive/vehicle-dynamics';

const drive = (traction: ReturnType<typeof tractionFor> | undefined, seconds: number) => {
  const car = createVehicleState();
  const input = { throttle: 1, steer: 0, boost: false, handbrake: false };
  for (let i = 0; i < seconds * 120; i++)
    stepVehicle(car, traction ? { ...input, traction } : input, 1 / 120);
  return car.speed;
};

describe('surfaces', () => {
  test('are read from the material names of the map', () => {
    expect(surfaceKindOf('road_major')).toBe('asphalt');
    expect(surfaceKindOf('sidewalk')).toBe('asphalt');
    expect(surfaceKindOf('yard_asphalt')).toBe('asphalt');
    expect(surfaceKindOf('house_path')).toBe('asphalt');
    expect(surfaceKindOf('road_gravel')).toBe('gravel');
    expect(surfaceKindOf('road_dirt')).toBe('dirt');
    expect(surfaceKindOf('ground_grass_1')).toBe('grass');
    expect(surfaceKindOf('ground_field_2')).toBe('field');
    expect(surfaceKindOf('[ground:dirt]/')).toBe('dirt');
  });

  test('the highest triangle names the ground', () => {
    const square = (y: number, material: string) => ({
      positions: [0, y, 0, 10, y, 0, 0, y, 10],
      indices: [0, 1, 2],
      material,
    });
    const tile = buildGroundTile([square(0, 'ground_field_0'), square(0.1, 'road_dirt')])!;
    expect(surfaceTopAt(tile, 2, 2)?.kind).toBe('dirt');
  });

  test('every worse ground and rain make the car slower', () => {
    const order = ['asphalt', 'gravel', 'dirt', 'field'] as const;
    for (const wet of [0, 1]) {
      const speeds = order.map(kind => drive(tractionFor(kind, wet), 20));
      for (let i = 1; i < speeds.length; i++) expect(speeds[i]!).toBeLessThan(speeds[i - 1]!);
    }
    for (const kind of SURFACE_KINDS) {
      expect(tractionFor(kind, 1).grip).toBeLessThan(tractionFor(kind, 0).grip);
      expect(tractionFor(kind, 1).brake).toBeLessThan(tractionFor(kind, 0).brake);
    }
  });

  test('dry asphalt drives as before, off-road vehicles lose less', () => {
    expect(drive(tractionFor('asphalt', 0), 3)).toBeCloseTo(drive(undefined, 3), 9);
    expect(tractionFor('field', 1, true).top).toBeGreaterThan(tractionFor('field', 1).top * 2);
    expect(isOffroadModel('hero/cybertruck')).toBe(true);
    expect(isOffroadModel('hero/sedan')).toBe(false);
  });
});

const ground: BogInput = {
  kind: 'field',
  wet: 0,
  offroad: false,
  hole: false,
  speed: 4,
  throttle: 1,
};
const run = (bog: ReturnType<typeof createBog>, input: BogInput, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) stepBog(bog, input, 1 / 60, () => 0);
};
const rock = (bog: ReturnType<typeof createBog>, swings: number) => {
  const events = [];
  for (let i = 0; i <= swings; i++)
    for (let f = 0; f < 30; f++)
      events.push(stepBog(bog, { ...ground, throttle: i % 2 ? -1 : 1 }, 1 / 60, () => 0));
  return events;
};

describe('getting stuck', () => {
  test('a passenger car bogs down in a field, an off-road one does not', () => {
    const car = createBog();
    run(car, ground, 4);
    expect(car.stuck).toBe('field');
    const tractor = createBog();
    run(tractor, { ...ground, offroad: true }, 60);
    expect(tractor.stuck).toBeNull();
  });

  test('pavement, grass and dirt never bog', () => {
    for (const kind of ['asphalt', 'grass', 'dirt', 'gravel'] as const) {
      const bog = createBog();
      run(bog, { ...ground, kind, wet: 1 }, 60);
      expect(bog.stuck).toBeNull();
    }
  });

  test('a wet pothole holds a slow car only', () => {
    const hole: BogInput = { ...ground, kind: 'dirt', wet: 1, hole: true };
    expect(stepBog(createBog(), hole, 0.01)).toBe('stuck');
    expect(stepBog(createBog(), { ...hole, speed: 15 }, 0.01)).toBe('jolt');
    expect(stepBog(createBog(), { ...hole, wet: 0 }, 0.01)).toBe('jolt');
  });

  test('rocking frees the car and it can drive away', () => {
    const bog = createBog();
    run(bog, ground, 4);
    expect(rock(bog, SWINGS_NEEDED.field)).toContain('freed');
    run(bog, ground, 4);
    expect(bog.stuck).toBeNull();
  });

  test('holding the gas does not', () => {
    const bog = createBog();
    run(bog, ground, 30);
    expect(bog.stuck).toBe('field');
  });
});

describe('potholes and tow', () => {
  test('spots are the same every time and found where they lie', () => {
    const dirt = () => 'dirt' as const;
    let found = 0;
    for (let i = 0; i < 200; i++) {
      const spot = spotInCell(i, 7, dirt);
      if (!spot) continue;
      found++;
      expect(spotAt(spot.x, spot.z, dirt)).toEqual(spot);
    }
    expect(found).toBeGreaterThan(10);
    expect(spotInCell(1, 1, () => 'field')).toBeNull();
  });

  test('the tow sets the car on the nearest street, along it', () => {
    const spot = nearestRoadSpot(
      [
        [
          'residential',
          [
            [0, 0],
            [100, 0],
          ],
        ],
      ],
      30,
      40,
    );
    expect(spot).toEqual({ x: 30, z: 0, yaw: -Math.PI / 2 });
  });
});
