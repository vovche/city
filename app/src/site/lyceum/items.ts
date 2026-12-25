// What stands in the rooms and galleries: one list for the walker (what blocks) and the drawing.
import {
  ENTRANCE,
  FLOORS,
  HALL,
  ROOM_DEPTH,
  ROOMS,
  VOID,
  inRoom,
  rect,
  roomDoor,
  roomLength,
  type Rect,
  type Room,
} from './plan';

export type ItemKind =
  | 'desk'
  | 'computer'
  | 'easel'
  | 'table'
  | 'teacher'
  | 'shelf'
  | 'cupboard'
  | 'rack'
  | 'lockers'
  | 'bench'
  | 'plant'
  | 'tree'
  | 'globe'
  | 'piano'
  | 'sofa'
  | 'counter'
  | 'chairs'
  | 'stage'
  | 'carpet';

export interface Item {
  kind: ItemKind;
  u: number;
  v: number;
  floor: number;
  /** Unit vector the item faces, along an axis. */
  face: readonly [number, number];
  /** Size across the face and along it. */
  w: number;
  d: number;
}

/** Items a body walks over. */
const FLAT: readonly ItemKind[] = ['carpet'];

const direction = (room: Room, da: number, db: number): [number, number] => {
  const o = inRoom(room, 0, 0);
  const p = inRoom(room, da, db);
  return [Math.sign(p.u - o.u), Math.sign(p.v - o.v)];
};

function furnish(room: Room): Item[] {
  const out: Item[] = [];
  const length = roomLength(room);
  const door = roomDoor(room);
  /** `face` in room coordinates: toward +a is the board wall. */
  const put = (kind: ItemKind, a: number, b: number, w: number, d: number, face = [1, 0]) =>
    out.push({
      kind,
      ...inRoom(room, a, b),
      floor: room.floor,
      face: direction(room, face[0]!, face[1]!),
      w,
      d,
    });
  const grid = (kind: ItemKind, w: number, d: number, step: number, last: number) => {
    for (let a = 1.4; a <= last; a += step) for (const b of [1.6, 3.6, 5.6]) put(kind, a, b, w, d);
  };
  const corners = () => {
    put('plant', 0.5, ROOM_DEPTH - 0.5, 0.5, 0.5);
    put('cupboard', 0.4, 0.9, 1.3, 0.45);
  };
  switch (room.kind) {
    case 'class':
    case 'primary':
      grid('desk', 1.2, 0.6, 1.6, length - 3.4);
      put('teacher', length - 1.6, 5.2, 1.5, 0.75, [-1, 0]);
      corners();
      if (room.theme === 'geography') put('globe', length - 0.6, 6.3, 0.6, 0.6);
      if (room.theme === 'music') put('piano', length - 0.6, 3.6, 1.5, 0.7, [-1, 0]);
      if (room.theme === 'biology') put('plant', length - 0.5, 6.3, 0.7, 0.7);
      if (room.kind === 'primary') put('carpet', length - 2, 2.8, 2.4, 1.8);
      break;
    case 'computers':
      grid('computer', 1.2, 0.7, 1.7, length - 3.4);
      put('teacher', length - 1.6, 5.2, 1.5, 0.75, [-1, 0]);
      corners();
      break;
    case 'art':
      grid('easel', 0.8, 0.5, 1.8, length - 3.2);
      put('table', length - 1.2, 4.4, 1.6, 0.8, [-1, 0]);
      corners();
      break;
    case 'library':
      for (let a = 1.6; a <= length - 4.5; a += 1.9) put('shelf', a, 4.6, 3.2, 0.45);
      put('table', length - 2.2, 3.2, 1.8, 1, [1, 0]);
      put('table', length - 2.2, 5.6, 1.8, 1, [1, 0]);
      put('teacher', 1.6, 1.2, 1.5, 0.7, [0, 1]);
      put('plant', length - 0.5, ROOM_DEPTH - 0.5, 0.5, 0.5);
      break;
    case 'canteen':
      for (let a = 1.5; a <= length - 3.2; a += 2.2)
        for (const b of [2, 4.8]) put('table', a, b, 1.7, 0.9);
      put('counter', length - 0.7, 4.3, 3.6, 0.7, [-1, 0]);
      put('plant', 0.5, ROOM_DEPTH - 0.5, 0.5, 0.5);
      break;
    case 'hall':
      for (let a = 2; a <= length - 7; a += 1.4)
        for (const b of [2.1, 5]) put('chairs', a, b, 2.2, 0.55);
      put('stage', length - 3.6, 4.4, 4.8, 2.4, [-1, 0]);
      put('piano', length - 1.6, 5.6, 1.5, 0.7, [-1, 0]);
      put('plant', 0.5, ROOM_DEPTH - 0.5, 0.7, 0.7);
      break;
    case 'cloakroom':
      for (let a = 1.3; a <= length - 3; a += 1.8) put('rack', a, 4.4, 3.4, 0.5);
      put('bench', length - 1.6, 5.8, 1.6, 0.4, [-1, 0]);
      break;
    case 'staff':
      put('table', length / 2 - 0.8, 3.8, 1.4, 3, [1, 0]);
      put('sofa', 0.7, 3.8, 2.4, 0.9, [1, 0]);
      put('cupboard', length - 0.4, 4, 2.4, 0.45, [-1, 0]);
      put('plant', 0.5, ROOM_DEPTH - 0.5, 0.6, 0.6);
      put('plant', length - 0.5, ROOM_DEPTH - 0.5, 0.6, 0.6);
      break;
  }
  // The way in stays clear.
  const way = [inRoom(room, door.a0, 0), inRoom(room, door.a1, 1.4)];
  const clear = rect(
    Math.min(way[0]!.u, way[1]!.u),
    Math.max(way[0]!.u, way[1]!.u),
    Math.min(way[0]!.v, way[1]!.v),
    Math.max(way[0]!.v, way[1]!.v),
  );
  return out.filter(item => FLAT.includes(item.kind) || !overlaps(footprint(item), clear));
}

export const footprint = (item: Item): Rect => {
  const [w, d] = item.face[0] ? [item.d, item.w] : [item.w, item.d];
  return rect(item.u - w / 2, item.u + w / 2, item.v - d / 2, item.v + d / 2);
};
const overlaps = (a: Rect, b: Rect): boolean =>
  a.u0 < b.u1 && a.u1 > b.u0 && a.v0 < b.v1 && a.v1 > b.v0;

function galleries(): Item[] {
  const out: Item[] = [];
  const put = (
    kind: ItemKind,
    floor: number,
    u: number,
    v: number,
    w: number,
    d: number,
    face: [number, number],
  ) => out.push({ kind, floor, u, v, w, d, face });
  // Lockers and benches along the gallery walls, away from every door.
  const blocked = ROOMS.map(room => {
    const door = roomDoor(room);
    return {
      floor: room.floor,
      ...inRoom(room, (door.a0 + door.a1) / 2, 0),
    };
  });
  const free = (floor: number, u: number, v: number): boolean =>
    !blocked.some(b => b.floor === floor && Math.hypot(b.u - u, b.v - v) < 2.2);
  for (let floor = 0; floor < FLOORS; floor++) {
    let i = 0;
    for (let v = -4; v <= 23; v += 3) {
      for (const [u, face] of [
        [HALL.u0 + 0.35, 1],
        [HALL.u1 - 0.35, -1],
      ] as const) {
        if (!free(floor, u, v)) continue;
        put(i++ % 3 === 2 ? 'bench' : 'lockers', floor, u, v, 1.8, 0.45, [face, 0]);
      }
    }
    for (const u of [-8, -2, 3]) {
      if (free(floor, u, HALL.v0 + 0.35)) put('bench', floor, u, HALL.v0 + 0.35, 1.8, 0.45, [0, 1]);
      if (free(floor, u, HALL.v1 - 0.35))
        put('lockers', floor, u, HALL.v1 - 0.35, 1.8, 0.45, [0, -1]);
    }
    if (floor > 0) {
      put('plant', floor, 0, HALL.v0 + 0.5, 0.7, 0.7, [0, 1]);
      put('plant', floor, -10, HALL.v1 - 0.5, 0.7, 0.7, [0, 1]);
    }
  }
  // The atrium.
  const middle = (VOID.u0 + VOID.u1) / 2;
  for (const [u, v] of [
    [-9, 3],
    [3.5, 3],
    [-9, 15],
    [3.5, 15],
  ] as const) {
    put('tree', 0, u, v, 1.1, 1.1, [0, 1]);
    put('bench', 0, u, v + 1.3, 2, 0.45, [0, 1]);
    put('bench', 0, u, v - 1.3, 2, 0.45, [0, -1]);
  }
  put('globe', 0, middle, 9, 1.2, 1.2, [0, 1]);
  put('piano', 0, middle, 19.5, 1.6, 0.7, [0, -1]);
  put('plant', 0, ENTRANCE.lobby.u0 + 0.6, -12.8, 0.7, 0.7, [0, 1]);
  put('bench', 0, ENTRANCE.lobby.u1 - 0.45, -10.5, 1.8, 0.45, [-1, 0]);
  return out;
}

export const ITEMS: readonly Item[] = [...ROOMS.flatMap(furnish), ...galleries()];
