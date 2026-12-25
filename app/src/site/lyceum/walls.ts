// Where walls stand, floor by floor: one list for the walker and for the drawing.
import {
  DOOR_HEIGHT,
  ENTRANCE,
  FLIGHT,
  FLOORS,
  HALL,
  OUTER,
  ROOM_DEPTH,
  ROOMS,
  STAIRS,
  STOREY,
  WALL,
  rect,
  roomDoor,
  roomLength,
  roomRect,
  type Rect,
} from './plan';

export interface Wall extends Rect {
  y0: number;
  y1: number;
}

const H = WALL / 2;
const line = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number): Wall => ({
  ...rect(u0 - H, u1 + H, v0 - H, v1 + H),
  y0,
  y1,
});

function roomWalls(): Wall[] {
  return ROOMS.flatMap(room => {
    const y0 = room.floor * STOREY;
    const y1 = y0 + STOREY;
    const length = roomLength(room);
    const door = roomDoor(room);
    const along = (a0: number, a1: number, b0: number, b1: number): Wall => {
      const r = roomRect(room, a0, a1, b0, b1);
      return { ...line(r.u0, r.u1, r.v0, r.v1, y0, y1) };
    };
    return [
      along(0, door.a0, 0, 0),
      along(door.a1, length, 0, 0),
      // The lintel over the door.
      { ...along(door.a0, door.a1, 0, 0), y0: y0 + DOOR_HEIGHT },
      along(0, 0, 0, ROOM_DEPTH),
      along(length, length, 0, ROOM_DEPTH),
      along(0, length, ROOM_DEPTH, ROOM_DEPTH),
    ];
  });
}

function stairWalls(): Wall[] {
  const top = FLOORS * STOREY;
  return STAIRS.flatMap(stair => {
    const far = stair.v + stair.dir * FLIGHT.end;
    const [v0, v1] = [Math.min(stair.v, far), Math.max(stair.v, far)];
    const mid = (stair.u0 + stair.u1) / 2;
    const d0 = stair.v + stair.dir * FLIGHT.from;
    const d1 = stair.v + stair.dir * FLIGHT.to;
    return [
      line(stair.u0, stair.u0, v0, v1, 0, top),
      line(stair.u1, stair.u1, v0, v1, 0, top),
      line(stair.u0, stair.u1, far, far, 0, top),
      // Between the two flights.
      line(mid, mid, Math.min(d0, d1), Math.max(d0, d1), 0, top - STOREY / 2),
    ];
  });
}

/** Gallery walls where no room and no stair stands: the toilets, the lobby, the corners. */
function galleryWalls(): Wall[] {
  const out: Wall[] = [];
  const { lobby, u, half, passageEnd } = ENTRANCE;
  for (let floor = 1; floor < FLOORS; floor++)
    out.push(line(lobby.u0, lobby.u1, HALL.v0, HALL.v0, floor * STOREY, (floor + 1) * STOREY));
  // The ground floor lobby: its sides, the entrance wall with a doorway, the porch passage.
  const y1 = STOREY;
  out.push(
    line(lobby.u0, lobby.u0, lobby.v0, lobby.v1, 0, y1),
    line(lobby.u1, lobby.u1, lobby.v0, lobby.v1, 0, y1),
    line(lobby.u0, u - half - H, OUTER.v0, OUTER.v0, 0, y1),
    line(u + half + H, lobby.u1, OUTER.v0, OUTER.v0, 0, y1),
    line(u - half - H, u + half + H, OUTER.v0, OUTER.v0, DOOR_HEIGHT, y1),
    line(u - half - H, u - half - H, passageEnd, OUTER.v0, 0, y1),
    line(u + half + H, u + half + H, passageEnd, OUTER.v0, 0, y1),
  );
  return out;
}

export const WALLS: readonly Wall[] = [...roomWalls(), ...stairWalls(), ...galleryWalls()];
