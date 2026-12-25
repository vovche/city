// What hangs on the walls and ceilings: windows, boards, posters, signs, doors, lamps.
import type { Paint, Pen, Vec } from './draw';
import type { Pictures } from './pictures';
import {
  CEILING,
  CLOSED_DOORS,
  DOOR_HEIGHT,
  ENTRANCE,
  FLOORS,
  HALL,
  ROOM_DEPTH,
  ROOMS,
  STOREY,
  WALL,
  inRoom,
  roomDoor,
  roomLength,
  type Room,
} from './plan';

const OFF = WALL / 2 + 0.012;
const FRAME: Paint = { color: [1, 1, 1] };
const CURTAIN: Paint = { color: [0.97, 0.88, 0.62] };
const LAMP: Paint = { color: [1, 0.98, 0.9], glow: true };
const picture = (region: Paint['region'], glow = false): Paint => ({
  color: [1, 1, 1],
  region,
  glow,
});

const lamp = (pen: Pen, u: number, y: number, v: number): void =>
  pen.level(u - 0.6, u + 0.6, v - 0.15, v + 0.15, y - 0.02, false, LAMP);

function room(pen: Pen, pictures: Pictures, r: Room, n: number): void {
  const y = r.floor * STOREY;
  const length = roomLength(r);
  const normal = (da: number, db: number): Vec => {
    const o = inRoom(r, 0, 0);
    const p = inRoom(r, da, db);
    return [p.u - o.u, 0, p.v - o.v];
  };
  const put = (a: number, b: number, h: number): Vec => {
    const p = inRoom(r, a, b);
    return [p.u, y + h, p.v];
  };
  const inward = normal(0, -1);
  const back = ROOM_DEPTH - OFF;
  for (let a = 1.6; a <= length - 1.2; a += 2.6) {
    pen.panel(put(a, back, 1.75), inward, 1.85, 1.75, FRAME);
    pen.panel(put(a, back - 0.01, 1.75), inward, 1.65, 1.55, picture(pictures.view, true));
    pen.panel(put(a, back - 0.02, 1.75), inward, 0.07, 1.55, FRAME);
    pen.panel(put(a, back - 0.02, 2.05), inward, 1.65, 0.07, FRAME);
    for (const side of [-1.05, 1.05])
      pen.panel(put(a + side, back - 0.03, 1.7), inward, 0.3, 2.1, CURTAIN);
    const sill = inRoom(r, a, back - 0.12);
    pen.box(
      [sill.u - 0.12, y + 0.82, sill.v - 0.12],
      [sill.u + 0.12, y + 0.9, sill.v + 0.12],
      FRAME,
    );
    pen.box(
      [sill.u - 0.08, y + 0.9, sill.v - 0.08],
      [sill.u + 0.08, y + 1.12, sill.v + 0.08],
      { color: [0.3, 0.62, 0.28] },
      true,
    );
  }
  for (const a of [length * 0.25, length * 0.75])
    for (const b of [2, 5]) {
      const p = inRoom(r, a, b);
      lamp(pen, p.u, y + CEILING, p.v);
    }
  const board = ['class', 'primary', 'computers', 'art'].includes(r.kind);
  const front = normal(-1, 0);
  if (board) {
    pen.panel(put(length - OFF, 3.4, 1.65), front, 3.2, 1.5, picture(pictures.board(r.theme)));
    pen.panel(put(length - OFF, 3.4, 2.65), front, 0.4, 0.4, FRAME);
  }
  const behind = normal(1, 0);
  const posters = r.kind === 'cloakroom' ? 1 : 4;
  for (let i = 0; i < posters; i++)
    pen.panel(
      put(OFF, 1.9 + i * 1.3, 1.75),
      behind,
      0.85,
      1.18,
      picture(pictures.posters[(n + i * 5) % 6]!),
    );
  // The doorway: a sign beside it on the gallery side, the leaf swung into the room.
  const door = roomDoor(r);
  pen.panel(
    put((door.a0 + door.a1) / 2, -OFF, DOOR_HEIGHT + 0.3),
    normal(0, -1),
    1.8,
    0.32,
    picture(pictures.sign(r.name)),
  );
  for (const da of [0.05, -0.05])
    pen.panel(
      put(door.a1 + 0.02 + da / 2, 0.85, DOOR_HEIGHT / 2),
      normal(Math.sign(da), 0),
      1.5,
      DOOR_HEIGHT - 0.05,
      picture(pictures.door),
    );
}

function galleries(pen: Pen, pictures: Pictures): void {
  for (let floor = 0; floor < FLOORS; floor++) {
    const y = floor * STOREY;
    for (let v = -4.5; v <= 23; v += 5.5) {
      lamp(pen, HALL.u0 + 1.7, y + CEILING, v);
      lamp(pen, HALL.u1 - 1.7, y + CEILING, v);
    }
    for (let u = -10; u <= 8; u += 6) {
      lamp(pen, u, y + CEILING, HALL.v0 + 1.7);
      lamp(pen, u, y + CEILING, HALL.v1 - 1.7);
    }
  }
  // Posters on the walls between the doorways.
  const doors = ROOMS.map(r => {
    const d = roomDoor(r);
    return { floor: r.floor, ...inRoom(r, (d.a0 + d.a1) / 2, 0) };
  });
  let n = 0;
  for (let floor = 0; floor < FLOORS; floor++)
    for (let v = -3; v <= 23; v += 2.6)
      for (const [u, way] of [
        [HALL.u0 + OFF, 1],
        [HALL.u1 - OFF, -1],
      ] as const) {
        if (doors.some(d => d.floor === floor && Math.hypot(d.u - u, d.v - v) < 1.8)) continue;
        pen.panel(
          [u, floor * STOREY + 2.35, v],
          [way, 0, 0],
          0.65,
          0.9,
          picture(pictures.posters[n++ % 6]!),
        );
      }
  for (const d of CLOSED_DOORS) {
    const y = d.floor * STOREY;
    pen.panel([d.u, y + 1.15, d.v + OFF], [0, 0, 1], 1.1, 2.3, picture(pictures.door));
    pen.panel([d.u, y + 2.65, d.v + OFF], [0, 0, 1], 1.8, 0.32, picture(pictures.sign(d.label)));
  }
}

function entrance(pen: Pen, pictures: Pictures): void {
  const { u, half, passageEnd, lobby } = ENTRANCE;
  // Daylight at the end of the porch passage and the two open leaves.
  pen.panel([u, 1.2, passageEnd], [0, 0, 1], half * 2, 2.5, {
    color: [1, 0.99, 0.95],
    region: pictures.view,
    glow: true,
  });
  for (const side of [-1, 1])
    for (const n of [1, -1])
      pen.panel(
        [u + side * (half - 0.06) + n * 0.01, 1.18, passageEnd + 1],
        [n, 0, 0],
        1.1,
        2.35,
        picture(pictures.door),
      );
  pen.panel([u, 2.7, lobby.v0 + OFF], [0, 0, 1], 1.8, 0.32, picture(pictures.sign('Вихід'), true));
  pen.panel(
    [lobby.u0 + OFF, 2.5, -10],
    [1, 0, 0],
    2.6,
    0.46,
    picture(pictures.sign('Наші досягнення')),
  );
  for (let i = 0; i < 3; i++)
    pen.panel(
      [lobby.u0 + OFF, 1.6, -11 + i],
      [1, 0, 0],
      0.8,
      1.1,
      picture(pictures.posters[(i * 2 + 1) % 6]!),
    );
  lamp(pen, u, CEILING, -10);
}

export function decor(pen: Pen, pictures: Pictures): void {
  ROOMS.forEach((r, i) => room(pen, pictures, r, i));
  galleries(pen, pictures);
  entrance(pen, pictures);
}
