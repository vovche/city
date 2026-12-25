// The HUD line inside: where the player is.
import { ENTRANCE, FLOORS, ROOM_DEPTH, ROOMS, STOREY, roomLength, roomRect, within } from './plan';

const FLOOR_NAMES = ['Перший поверх', 'Другий поверх', 'Третій поверх'];
const RECTS = ROOMS.map(room => ({
  room,
  r: roomRect(room, 0, roomLength(room), 0.2, ROOM_DEPTH),
}));

export function placeName(u: number, v: number, y: number): string {
  if (y < 1 && within(ENTRANCE.lobby, u, v)) return 'Вихід — відчинені двері';
  const floor = Math.min(FLOORS - 1, Math.max(0, Math.round(y / STOREY)));
  const room = RECTS.find(entry => entry.room.floor === floor && within(entry.r, u, v));
  return room ? `${FLOOR_NAMES[floor]} · ${room.room.name}` : FLOOR_NAMES[floor]!;
}
