// The lyceum's interior plan. The layout is invented on purpose (docs/school3.md): only the
// outline, the storeys and the entrance niche follow the outside model. Local metres: `u` east,
// `v` south from the asset's origin; heights from the ground floor.

/** World position of the hero asset `school-3` (map/assets/schools/school-3). */
export const CENTRE = { x: 1290, z: 925 };
export const toWorld = (u: number, v: number): { x: number; z: number } => ({
  x: CENTRE.x + u,
  z: CENTRE.z + v,
});
export const toLocal = (x: number, z: number): { u: number; v: number } => ({
  u: x - CENTRE.x,
  v: z - CENTRE.z,
});

/** Ground floor above the street: the plinth of the outside model. */
export const PLINTH = 0.45;
export const STOREY = 3.3;
export const FLOORS = 3;
export const CEILING = 3.05;
export const ROOF = FLOORS * STOREY;
export const DOOR_HEIGHT = 2.4;
export const WALL = 0.2;

export interface Rect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}
export const rect = (u0: number, u1: number, v0: number, v1: number): Rect => ({ u0, u1, v0, v1 });
export const within = (r: Rect, u: number, v: number): boolean =>
  u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1;

/** Inner face of the rooms: the outer edge of the galleries. */
export const HALL = rect(-17, 11.5, -6.6, 25);
/** The atrium's opening in the floors above. */
export const VOID = rect(-13.5, 8, -3.1, 21.5);
export const ROOM_DEPTH = 7;
/** Everything that is built. */
export const OUTER = rect(
  HALL.u0 - ROOM_DEPTH,
  HALL.u1 + ROOM_DEPTH,
  HALL.v0 - ROOM_DEPTH,
  HALL.v1 + ROOM_DEPTH,
);

/** The side of the atrium a room lies on. */
export type Side = 'north' | 'south' | 'west' | 'east';
export type Kind =
  | 'class'
  | 'primary'
  | 'computers'
  | 'art'
  | 'library'
  | 'canteen'
  | 'hall'
  | 'cloakroom'
  | 'staff';
export type Theme =
  | 'math'
  | 'ukrainian'
  | 'literature'
  | 'history'
  | 'music'
  | 'geography'
  | 'english'
  | 'biology'
  | 'physics'
  | 'chemistry'
  | 'informatics'
  | 'art'
  | 'primary'
  | 'other';

export interface Room {
  id: string;
  name: string;
  kind: Kind;
  theme: Theme;
  floor: number;
  side: Side;
  /** Along the gallery wall: `u` on north and south, `v` on west and east. */
  from: number;
  to: number;
}

type Entry = [Side, number, number, string, Kind, Theme];
const WEST: [number, number][] = [
  [-6.6, 4],
  [4, 14.5],
  [14.5, 25],
];
const west = (i: number, name: string, kind: Kind, theme: Theme): Entry => [
  'west',
  ...WEST[i]!,
  name,
  kind,
  theme,
];
const east = (i: number, name: string, kind: Kind, theme: Theme): Entry => [
  'east',
  ...WEST[i]!,
  name,
  kind,
  theme,
];
const NORTH: [number, number][] = [
  [-11.5, -3],
  [-3, 5.5],
];
const SOUTH: [number, number][] = [
  [-17, -5.5],
  [-5.5, 6],
];
const north = (i: number, name: string, kind: Kind, theme: Theme): Entry => [
  'north',
  ...NORTH[i]!,
  name,
  kind,
  theme,
];
const south = (i: number, name: string, kind: Kind, theme: Theme): Entry => [
  'south',
  ...SOUTH[i]!,
  name,
  kind,
  theme,
];

const LEVELS: readonly Entry[][] = [
  [
    north(0, 'Гардероб', 'cloakroom', 'other'),
    north(1, 'Учительська', 'staff', 'other'),
    west(0, 'Перший клас', 'primary', 'primary'),
    west(1, 'Другий клас', 'primary', 'primary'),
    west(2, 'Третій клас', 'primary', 'primary'),
    east(0, 'Їдальня', 'canteen', 'other'),
    ['east', 4, 25, 'Актова зала', 'hall', 'music'],
    south(0, 'Бібліотека', 'library', 'literature'),
    south(1, 'Четвертий клас', 'primary', 'primary'),
  ],
  [
    north(0, 'Математика', 'class', 'math'),
    north(1, 'Українська мова', 'class', 'ukrainian'),
    west(0, 'Українська література', 'class', 'literature'),
    west(1, 'Історія', 'class', 'history'),
    west(2, 'Музика', 'class', 'music'),
    east(0, 'Географія', 'class', 'geography'),
    east(1, 'Англійська мова', 'class', 'english'),
    east(2, 'Біологія', 'class', 'biology'),
    south(0, 'Фізика', 'class', 'physics'),
    south(1, 'Хімія', 'class', 'chemistry'),
  ],
  [
    north(0, 'Інформатика', 'computers', 'informatics'),
    north(1, 'Мистецтво', 'art', 'art'),
    west(0, 'Алгебра та геометрія', 'class', 'math'),
    west(1, 'Природознавство', 'class', 'biology'),
    west(2, 'Майстерня дизайну', 'art', 'art'),
    east(0, 'Інформатика: робототехніка', 'computers', 'informatics'),
    east(1, 'Зарубіжна література', 'class', 'literature'),
    east(2, 'Мовний клуб', 'class', 'english'),
    south(0, 'Читальна зала', 'library', 'literature'),
    south(1, 'Астрономія', 'class', 'physics'),
  ],
];

export const ROOMS: readonly Room[] = LEVELS.flatMap((entries, floor) =>
  entries.map(([side, from, to, name, kind, theme], i) => ({
    id: `${floor}-${i}`,
    name,
    kind,
    theme,
    floor,
    side,
    from,
    to,
  })),
);

export const roomLength = (room: Room): number => room.to - room.from;
/** Room coordinates: `a` along the gallery wall, `b` from that wall to the window. */
export const inRoom = (room: Room, a: number, b: number): { u: number; v: number } => {
  switch (room.side) {
    case 'north':
      return { u: room.from + a, v: HALL.v0 - b };
    case 'south':
      return { u: room.from + a, v: HALL.v1 + b };
    case 'west':
      return { u: HALL.u0 - b, v: room.from + a };
    case 'east':
      return { u: HALL.u1 + b, v: room.from + a };
  }
};
export const roomRect = (room: Room, a0: number, a1: number, b0: number, b1: number): Rect => {
  const p = inRoom(room, a0, b0);
  const q = inRoom(room, a1, b1);
  return rect(Math.min(p.u, q.u), Math.max(p.u, q.u), Math.min(p.v, q.v), Math.max(p.v, q.v));
};

/** The doorway in the gallery wall, in the room's `a`. */
export const roomDoor = (room: Room): { a0: number; a1: number } => ({
  a0: roomLength(room) - 2.3,
  a1: roomLength(room) - 0.7,
});

/** Stair shafts: `w0` → `w1` across, `d0` = the gallery side, going away from the gallery. */
export interface Stair {
  u0: number;
  u1: number;
  /** v of the opening and the direction the stair runs into the shaft. */
  v: number;
  dir: 1 | -1;
}
export const STAIRS: readonly Stair[] = [
  { u0: -17, u1: -11.5, v: HALL.v0, dir: -1 },
  { u0: 6, u1: 11.5, v: HALL.v1, dir: 1 },
];
export const FLIGHT = { from: 1.4, to: 5.2, end: ROOM_DEPTH };

export const ENTRANCE = {
  /** The niche of the outside model. */
  u: 8.5,
  half: 1.1,
  /** The lobby between the north rooms. */
  lobby: rect(5.5, 11.5, OUTER.v0, HALL.v0),
  passageEnd: OUTER.v0 - 1.8,
};
/** Closed doors of the toilets, on the gallery wall above the lobby. */
export const CLOSED_DOORS = [1, 2].flatMap(floor => [
  { floor, u: 7, v: HALL.v0, label: 'Туалет для дівчат' },
  { floor, u: 10, v: HALL.v0, label: 'Туалет для хлопців' },
]);

export interface Surface extends Rect {
  /** Height at the low and high end; equal for a floor. */
  y0: number;
  y1: number;
  /** For a ramp: `y0` at `vFrom`, `y1` at `vTo`. */
  vFrom?: number;
  vTo?: number;
}
const flat = (r: Rect, y: number): Surface => ({ ...r, y0: y, y1: y });

export const stairRect = (stair: Stair, u0: number, u1: number, d0: number, d1: number): Rect => {
  const a = stair.v + stair.dir * d0;
  const b = stair.v + stair.dir * d1;
  return rect(u0, u1, Math.min(a, b), Math.max(a, b));
};

const gallery = (y: number): Surface[] => [
  flat(rect(HALL.u0, HALL.u1, HALL.v0, VOID.v0), y),
  flat(rect(HALL.u0, HALL.u1, VOID.v1, HALL.v1), y),
  flat(rect(HALL.u0, VOID.u0, VOID.v0, VOID.v1), y),
  flat(rect(VOID.u1, HALL.u1, VOID.v0, VOID.v1), y),
];

function stairSurfaces(stair: Stair): Surface[] {
  const mid = (stair.u0 + stair.u1) / 2;
  const out: Surface[] = [];
  for (let floor = 0; floor < FLOORS; floor++) {
    const y = floor * STOREY;
    // Seams overlap by a hand so that no body falls between two quads.
    out.push(flat(stairRect(stair, stair.u0, stair.u1, -0.1, FLIGHT.from), y));
    if (floor === FLOORS - 1) continue;
    const half = y + STOREY / 2;
    const ramp = (u0: number, u1: number, low: number, high: number, up: boolean): Surface => ({
      ...stairRect(stair, u0, u1, FLIGHT.from, FLIGHT.to),
      y0: low,
      y1: high,
      vFrom: stair.v + stair.dir * (up ? FLIGHT.from : FLIGHT.to),
      vTo: stair.v + stair.dir * (up ? FLIGHT.to : FLIGHT.from),
    });
    out.push(ramp(stair.u0, mid, y, half, true));
    out.push(ramp(mid, stair.u1, half, y + STOREY, false));
    out.push(flat(stairRect(stair, stair.u0, stair.u1, FLIGHT.to, FLIGHT.end), half));
  }
  return out;
}

export const SURFACES: readonly Surface[] = [
  // The ground floor of the atrium is open; above it only the galleries.
  flat(HALL, 0),
  ...gallery(STOREY),
  ...gallery(2 * STOREY),
  ...ROOMS.map(room =>
    flat(roomRect(room, 0, roomLength(room), -0.4, ROOM_DEPTH), room.floor * STOREY),
  ),
  flat(rect(ENTRANCE.lobby.u0, ENTRANCE.lobby.u1, OUTER.v0, HALL.v0 + 0.1), 0),
  flat(
    rect(
      ENTRANCE.u - ENTRANCE.half,
      ENTRANCE.u + ENTRANCE.half,
      ENTRANCE.passageEnd,
      OUTER.v0 + 0.1,
    ),
    0,
  ),
  ...STAIRS.flatMap(stairSurfaces),
];

export const surfaceHeight = (s: Surface, v: number): number =>
  s.vFrom === undefined
    ? s.y0
    : s.y0 + (s.y1 - s.y0) * Math.min(1, Math.max(0, (v - s.vFrom) / (s.vTo! - s.vFrom)));
