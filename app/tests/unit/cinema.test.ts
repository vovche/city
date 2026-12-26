import { describe, expect, test } from 'bun:test';
import { BUTTON, type PlayerInput } from '../../src/game/state';
import {
  atSnacks,
  BODY_M,
  DOOR_U,
  floorAt,
  INSIDE,
  mayStand,
  SEATS,
  seatNear,
  SNACKS,
  STREET,
  standOf,
  TAKEN,
  toLocal,
  toWorld,
  yawOf,
} from '../../src/site/cinema/plan';
import { hallVolume, quadMatrix, type Point } from '../../src/site/cinema/projection';
import { createCinemaWalker } from '../../src/site/cinema/walker';

const STEP = 0.2;
/** Every cell of a grid that can be walked to from inside the door. */
function reachable(): Set<string> {
  const key = (u: number, v: number) => `${Math.round(u / STEP)},${Math.round(v / STEP)}`;
  const seen = new Set([key(INSIDE.u, INSIDE.v)]);
  const todo: [number, number][] = [[INSIDE.u, INSIDE.v]];
  while (todo.length) {
    const [u, v] = todo.pop()!;
    for (const [du, dv] of [
      [STEP, 0],
      [-STEP, 0],
      [0, STEP],
      [0, -STEP],
    ] as const) {
      const next = [u + du, v + dv] as const;
      if (next[1] < 0 || seen.has(key(...next))) continue;
      if (!mayStand(u + du / 2, v + dv / 2) || !mayStand(...next)) continue;
      seen.add(key(...next));
      todo.push([...next]);
    }
  }
  return seen;
}

const input = (forward: number, yaw: number, seq = 1): PlayerInput =>
  ({ forward, strafe: 0, yaw, pitch: 0, buttons: BUTTON.JUMP, seq }) as PlayerInput;

describe('cinema plan', () => {
  const cells = reachable();
  const reached = (u: number, v: number) =>
    [-1, 0, 1].some(i =>
      [-1, 0, 1].some(j => cells.has(`${Math.round(u / STEP) + i},${Math.round(v / STEP) + j}`)),
    );

  test('world and plan metres turn into each other', () => {
    const at = toWorld(3, 7);
    const back = toLocal(at.x, at.z);
    expect(back.u).toBeCloseTo(3);
    expect(back.v).toBeCloseTo(7);
  });

  test('every seat, the snack bar and the way out can be walked to', () => {
    for (const seat of SEATS) {
      const stand = standOf(seat);
      expect(mayStand(stand.u, stand.v)).toBe(true);
      expect(reached(stand.u, stand.v)).toBe(true);
    }
    expect(reached((SNACKS.u0 + SNACKS.u1) / 2, SNACKS.v0 - BODY_M - 0.2)).toBe(true);
    expect(mayStand(DOOR_U, -0.1)).toBe(true);
    expect(mayStand(DOOR_U - 4, -0.1)).toBe(false);
  });

  test('taken seats are real and are not offered', () => {
    for (const i of TAKEN) {
      expect(SEATS[i]).toBeDefined();
      const stand = standOf(SEATS[i]!);
      expect(seatNear(stand.u, stand.v)).not.toBe(i);
    }
  });

  test('the hall only goes down towards the screen', () => {
    for (let v = 0; v < 30; v += 0.1) expect(floorAt(v + 0.1)).toBeLessThanOrEqual(floorAt(v));
    expect(floorAt(INSIDE.v)).toBe(0);
    expect(atSnacks(STREET.u, STREET.v)).toBe(false);
  });
});

describe('cinema walker', () => {
  test('sits into the seat in front, stands up again with a step', () => {
    const seats: boolean[] = [];
    const walker = createCinemaWalker(10, on => seats.push(on));
    const stand = standOf(SEATS[0]!);
    walker.place(stand.u, stand.v, stand.yaw);
    expect(walker.toggleSeat()).toBe(true);
    expect(walker.seated()).toBe(true);
    expect(walker.get().y).toBeCloseTo(10 + floorAt(SEATS[0]!.v));
    walker.step(input(1, yawOf(0, 1)), 0.03);
    expect(walker.seated()).toBe(false);
    expect(seats).toEqual([true, false]);
    const at = walker.get();
    expect(mayStand(toLocal(at.x, at.z).u, toLocal(at.x, at.z).v)).toBe(true);
  });

  test('no seat to sit in at the door, no jump, walls hold', () => {
    const walker = createCinemaWalker(0);
    walker.place(2, 2, yawOf(-1, 0));
    expect(walker.toggleSeat()).toBe(false);
    for (let i = 0; i < 300; i++) walker.step(input(1, yawOf(-1, 0), i), 0.03);
    const { x, z, buttons } = walker.get();
    expect(toLocal(x, z).u).toBeGreaterThanOrEqual(BODY_M - 1e-6);
    expect(buttons & BUTTON.JUMP).toBe(0);
  });
});

describe('screen projection', () => {
  const map = (m: number[], x: number, y: number): Point => {
    const w = m[3]! * x + m[7]! * y + m[15]!;
    return [(m[0]! * x + m[4]! * y + m[12]!) / w, (m[1]! * x + m[5]! * y + m[13]!) / w];
  };

  test('the box corners land on the quad', () => {
    const quad = [
      [100, 50],
      [500, 90],
      [470, 300],
      [120, 360],
    ] as const;
    const m = quadMatrix(960, 540, quad)!;
    const corners = [
      [0, 0],
      [960, 0],
      [960, 540],
      [0, 540],
    ] as const;
    corners.forEach(([x, y], i) => {
      const [px, py] = map(m, x, y);
      expect(px).toBeCloseTo(quad[i]![0]);
      expect(py).toBeCloseTo(quad[i]![1]);
    });
  });

  test('a flat quad has no matrix', () => {
    expect(
      quadMatrix(960, 540, [
        [0, 0],
        [1, 1],
        [2, 2],
        [3, 3],
      ]),
    ).toBeNull();
  });

  test('volume follows the setting and the distance', () => {
    expect(hallVolume(0.8, false, 3)).toBe(80);
    expect(hallVolume(0.8, true, 3)).toBe(0);
    expect(hallVolume(1, false, 40)).toBe(55);
  });
});
