// The lyceum's invented plan, walked by its real walker: a flood fill from the entrance must
// reach every room on every floor, climb both stairs, and leave by the door.
import { describe, expect, test } from 'bun:test';
import {
  INSIDE,
  STREET_WALL,
  doorFromStreet,
  streetPose,
  walkedOut,
} from '../../src/site/lyceum/doors';
import {
  ENTRANCE,
  OUTER,
  ROOMS,
  STOREY,
  VOID,
  inRoom,
  roomDoor,
  roomLength,
  toLocal,
} from '../../src/site/lyceum/plan';
import { standAt } from '../../src/site/lyceum/walkable';
import { createLyceumWalker } from '../../src/site/lyceum/walker';

const CELL = 0.3;
interface Spot {
  u: number;
  v: number;
  y: number;
}

function flood(start: Spot): Spot[] {
  const walker = createLyceumWalker(0);
  const key = (p: Spot): string =>
    `${Math.round(p.u / CELL)},${Math.round(p.v / CELL)},${Math.round(p.y / 0.8)}`;
  const yaws = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const seen = new Set([key(start)]);
  const found = [start];
  for (let at = 0; at < found.length; at++) {
    const from = found[at]!;
    for (const yaw of yaws) {
      walker.place(from.u, from.v, from.y, yaw);
      let state = walker.get();
      for (const dt of [CELL / 8.4, CELL / 8.4, CELL / 8.4])
        state = walker.step({ seq: 1, forward: 1, strafe: 0, yaw, buttons: 0 }, dt);
      const next = { ...toLocal(state.x, state.z), y: state.y };
      if (next.v < ENTRANCE.passageEnd - 1 || seen.has(key(next))) continue;
      seen.add(key(next));
      found.push(next);
    }
  }
  return found;
}

describe('walking the lyceum', () => {
  const found = flood(INSIDE);
  const reached = (u: number, v: number, floor: number): boolean =>
    found.some(p => Math.abs(p.y - floor * STOREY) < 0.3 && Math.hypot(p.u - u, p.v - v) < 0.5);

  test('every room on every floor is reachable, well past its door', () => {
    for (const room of ROOMS) {
      const door = roomDoor(room);
      const spot = inRoom(room, (door.a0 + door.a1) / 2, 1.2);
      expect(reached(spot.u, spot.v, room.floor), `${room.floor + 1}: ${room.name}`).toBe(true);
      // Deep inside the room, by its board or windows.
      const deep = found.filter(p => {
        const far = inRoom(room, roomLength(room) - 0.5, 6.5);
        return (
          Math.abs(p.y - room.floor * STOREY) < 0.3 && Math.hypot(p.u - far.u, p.v - far.v) < 2.5
        );
      });
      expect(deep.length, `deep ${room.floor + 1}: ${room.name}`).toBeGreaterThan(0);
    }
  });

  test('both stairs lead to every floor and the player can leave', () => {
    for (const floor of [0, 1, 2]) {
      expect(reached(-14.5, -7.2, floor), `north stair ${floor}`).toBe(true);
      expect(reached(9, 25.6, floor), `south stair ${floor}`).toBe(true);
    }
    expect(found.some(p => walkedOut(p.u, p.v))).toBe(true);
  });

  test('nobody leaves the plan, walks on air or through a wall', () => {
    for (const p of found) {
      expect(p.u > OUTER.u0 && p.u < OUTER.u1 && p.v < OUTER.v1).toBe(true);
      if (p.y > 1.7)
        expect(
          p.u > VOID.u0 + 0.2 && p.u < VOID.u1 - 0.2 && p.v > VOID.v0 + 0.2 && p.v < VOID.v1 - 0.2,
        ).toBe(false);
      expect(standAt(p.u, p.v, p.y, 0.29)).not.toBeNull();
    }
  });

  test('the street door takes the walker in only when facing it', () => {
    const at = { x: 1298.5, z: 925 + STREET_WALL - 0.3 };
    expect(doorFromStreet(at.x, at.z, Math.PI)).toBe('main');
    expect(doorFromStreet(at.x, at.z, 0)).toBeNull();
    const street = streetPose();
    expect(doorFromStreet(street.x, street.z, Math.PI)).toBeNull();
  });
});
