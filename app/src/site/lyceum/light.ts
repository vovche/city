// Daylight and lamps of the interior, computed once per vertex when the building is made.
import type { Vec } from '../indoor/builder';
import {
  ENTRANCE,
  FLOORS,
  HALL,
  ROOM_DEPTH,
  ROOMS,
  STOREY,
  VOID,
  inRoom,
  roomLength,
  roomRect,
  within,
} from './plan';

interface Lamp {
  at: Vec;
  color: Vec;
  power: number;
}
const DAY: Vec = [0.95, 0.98, 1];
const WARM: Vec = [1, 0.93, 0.8];

/** `r<id>` a room, `h<floor>` the atrium and its galleries, `lobby`. */
export type Zone = string;

const lamps = new Map<Zone, Lamp[]>();
for (const room of ROOMS) {
  const y = room.floor * STOREY;
  const length = roomLength(room);
  const list: Lamp[] = [];
  for (let a = 2; a < length; a += 3.5) {
    const window = inRoom(room, a, ROOM_DEPTH - 0.8);
    list.push({ at: [window.u, y + 2.1, window.v], color: DAY, power: 3.2 });
    const lamp = inRoom(room, a, 2.6);
    list.push({ at: [lamp.u, y + 2.8, lamp.v], color: WARM, power: 2 });
  }
  lamps.set(`r${room.id}`, list);
}
for (let floor = 0; floor < FLOORS; floor++) {
  const y = floor * STOREY;
  const list: Lamp[] = [];
  for (let v = -4; v <= 24; v += 7)
    for (const u of [HALL.u0 + 1.7, HALL.u1 - 1.7])
      list.push({ at: [u, y + 2.8, v], color: WARM, power: 2.4 });
  for (const v of [-1, 9, 19])
    for (const u of [-9, 3]) list.push({ at: [u, 9.6, v], color: DAY, power: 14 });
  lamps.set(`h${floor}`, list);
}
lamps.set('lobby', [
  { at: [ENTRANCE.u, 2.8, -10], color: WARM, power: 4 },
  { at: [ENTRANCE.u, 1.8, ENTRANCE.passageEnd + 0.4], color: DAY, power: 4 },
]);

const RECTS = ROOMS.map(room => ({ room, r: roomRect(room, 0, roomLength(room), 0, ROOM_DEPTH) }));

export function zoneAt(u: number, y: number, v: number): Zone {
  const floor = Math.max(0, Math.min(FLOORS - 1, Math.floor((y + 0.1) / STOREY)));
  if (floor === 0 && within(ENTRANCE.lobby, u, v)) return 'lobby';
  if (floor === 0 && v < ENTRANCE.lobby.v0) return 'lobby';
  const found = RECTS.find(entry => entry.room.floor === floor && within(entry.r, u, v));
  return found ? `r${found.room.id}` : `h${floor}`;
}

export function lightAt(zone: Zone, p: Vec, n: Vec): [number, number, number] {
  const open = within(VOID, p[0], p[2]);
  const base = (zone.startsWith('h') ? (open ? 0.62 : 0.56) : 0.54) + 0.07 * n[1];
  const out: [number, number, number] = [base, base, base];
  for (const lamp of lamps.get(zone) ?? []) {
    const dx = lamp.at[0] - p[0];
    const dy = lamp.at[1] - p[1];
    const dz = lamp.at[2] - p[2];
    const distance = Math.hypot(dx, dy, dz) || 1;
    const facing = Math.max(0, (n[0] * dx + n[1] * dy + n[2] * dz) / distance) * 0.75 + 0.25;
    const strength = (facing * lamp.power) / (lamp.power * 3 + distance * distance);
    for (let i = 0; i < 3; i++) out[i]! += lamp.color[i]! * strength * 0.5;
  }
  // Soft darkening where walls meet the floor.
  const over = p[1] - Math.floor((p[1] + 0.05) / STOREY) * STOREY;
  const shade = over < 0.8 ? 0.86 + 0.14 * Math.max(0, over / 0.8) : 1;
  return [out[0] * shade, out[1] * shade, out[2] * shade];
}
