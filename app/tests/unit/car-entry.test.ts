// Getting into a car: the way round it, the place of the clips and the door.
import { describe, expect, test } from 'bun:test';
import {
  clipOrigin,
  DOOR_OPEN_RAD,
  doorAngle,
  doorSpot,
  SEATED_S,
  toCar,
  toWorld,
  wayRound,
  type CarPoint,
} from '../../src/drive/car-entry';
import { doorOf } from '../../src/traffic/car-doors';

const BOX = { halfLength: 2.1, halfWidth: 0.85 };
const DOOR = doorOf('vaz2107')!;
const everywhere = (): boolean => true;

describe('the way to the door', () => {
  const spot = doorSpot(DOOR, 1);
  /** The closest the way comes to the middle line of the car. */
  const cuts = (from: CarPoint, way: CarPoint[]): boolean => {
    let last = from;
    for (const to of way) {
      for (let t = 0; t <= 1; t += 0.01) {
        const x = last.x + (to.x - last.x) * t;
        const z = last.z + (to.z - last.z) * t;
        if (Math.abs(x) < BOX.halfWidth && Math.abs(z) < BOX.halfLength) return true;
      }
      last = to;
    }
    return false;
  };
  test('is straight on the side of the driver and leads round the nearer end from the other', () => {
    expect(wayRound({ x: -2, z: 1 }, spot, BOX, everywhere)).toEqual([spot]);
    for (const z of [-1.2, 1.2]) {
      const from = { x: 1.4, z };
      const way = wayRound(from, spot, BOX, everywhere)!;
      expect(way.length).toBe(3);
      expect(cuts(from, way)).toBe(false);
    }
    const ahead = wayRound({ x: 1.4, z: -1.8 }, spot, BOX, everywhere)!;
    expect(ahead[0]!.z).toBeLessThan(0);
  });
  test('takes the other end when one is shut, and gives up when both are', () => {
    const from = { x: 1.4, z: -1.8 };
    expect(wayRound(from, spot, BOX, at => at.z > -2.2)![0]!.z).toBeGreaterThan(0);
    expect(wayRound(from, spot, BOX, at => Math.abs(at.z) < 2.2)).toBeNull();
  });
  test('car axes and world axes are each other’s way back', () => {
    const car = { x: 12, z: -7, yaw: 0.8 };
    const back = toCar(car, toWorld(car, { x: -1.3, z: 0.4 }));
    expect(back.x).toBeCloseTo(-1.3, 9);
    expect(back.z).toBeCloseTo(0.4, 9);
    // The nose looks to −z and the driver sits on the left of it.
    expect(toWorld({ x: 0, z: 0, yaw: 0 }, { x: -1, z: -2 })).toEqual({ x: -1, z: -2 });
  });
});

describe('the door', () => {
  test('opens, stays open and is shut before anybody drives', () => {
    for (const clip of ['carjack_player', 'car_enter'] as const) {
      expect(doorAngle(clip, 0)).toBe(0);
      expect(doorAngle(clip, 2)).toBeCloseTo(DOOR_OPEN_RAD, 9);
      expect(doorAngle(clip, SEATED_S[clip])).toBe(0);
    }
  });
  test('a hand of any body reaches the handle', () => {
    for (const scale of [0.8, 1, 1.1]) {
      const origin = clipOrigin(DOOR, scale);
      expect(origin.x - 0.93 * scale).toBeCloseTo(-DOOR.side, 9);
      expect(doorSpot(DOOR, scale).x).toBeLessThan(-DOOR.side);
    }
  });
});
