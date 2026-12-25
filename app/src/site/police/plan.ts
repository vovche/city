// The police station in metres: `u` to the right of somebody coming in, `v` inwards from the front
// wall. Lobby with the duty desk, processing room, corridor, four barred cells, guard post. Pure.

export const WIDTH_M = 20;
export const DEPTH_M = 10.6;
export const HEIGHT_M = 3;
/** The front wall of the police building in the town and the place of the plan's (0, 0) on it. */
const FACE = { x: 442.35, z: 1161.42 };
const ALONG = { x: -0.4047, z: 0.9144 };
const ORIGIN_M = 18;
export const ORIGIN = { x: FACE.x + ALONG.x * ORIGIN_M, z: FACE.z + ALONG.z * ORIGIN_M };
/** Inwards, at right angles to the front. */
const IN = { x: ALONG.z, z: -ALONG.x };
/** Turns the plan's mesh (x = u, z = -v) into the world. */
export const MESH_YAW = Math.atan2(-ALONG.z, ALONG.x);

export const toWorld = (u: number, v: number): { x: number; z: number } => ({
  x: ORIGIN.x + ALONG.x * u + IN.x * v,
  z: ORIGIN.z + ALONG.z * u + IN.z * v,
});
export const toLocal = (x: number, z: number): { u: number; v: number } => ({
  u: (x - ORIGIN.x) * ALONG.x + (z - ORIGIN.z) * ALONG.z,
  v: (x - ORIGIN.x) * IN.x + (z - ORIGIN.z) * IN.z,
});
/** The game's yaw of somebody facing along (du, dv) of the plan. */
export const yawOf = (du: number, dv: number): number =>
  Math.atan2(-(ALONG.x * du + IN.x * dv), -(ALONG.z * du + IN.z * dv));

export interface Spot {
  u: number;
  v: number;
  yaw: number;
}
const spot = (u: number, v: number, du: number, dv: number): Spot => ({
  u,
  v,
  yaw: yawOf(du, dv),
});

export const DOOR_U = 10;
export const DOOR_HALF_M = 0.8;
export const STREET = spot(DOOR_U, -1.3, 0, -1);
export const INSIDE = spot(DOOR_U, 0.9, 0, 1);

export const CELL_WIDTH_M = 4;
export const CELLS = 4;
export const BARS_V = 6.8;
/** The door in the bars of a cell, from its left wall. */
export const CELL_DOOR = { from: 2.6, to: 3.6 };
/** The player's cell. */
export const MINE = 1;
const MINE_U = MINE * CELL_WIDTH_M;

export const BENCH_SEAT_M = 0.45;
export const BUNK_TOP_M = 0.5;
/** Furniture of one cell, from its left wall. */
export const CELL_ITEMS = {
  bunk: { u0: 0.1, u1: 0.95, v0: 8.4, v1: 10.5 },
  bench: { u0: 3.5, u1: 3.92, v0: 7.9, v1: 9.6 },
  table: { u0: 1.4, u1: 2.2, v0: 10.0, v1: 10.55 },
  toilet: { u0: 3.25, u1: 3.75, v0: 10.05, v1: 10.55 },
};

/** Where the player of the cell stands, sits and lies. */
export const BENCH_AT = spot(MINE_U + 3.7, 8.7, -1, 0);
export const BENCH_STAND = spot(MINE_U + 2.8, 8.7, -1, 0);
export const BUNK_AT = spot(MINE_U + 0.52, 9.3, 0, -1);
export const BUNK_STAND = spot(MINE_U + 1.45, 9.0, 1, 0);
export const CELL_STAND = spot(MINE_U + 2.2, 8.2, 0, -1);
/** The way of a detention: the desk, the photo, the corridor, the cell. */
export const DESK_STAND = spot(10.8, 2.5, 1, 0);
export const PHOTO_STAND = spot(15.7, 0.5, 0, 1);
export const LEAD_WAY: readonly { u: number; v: number }[] = [
  { u: 15.1, v: 2.6 },
  { u: 15.1, v: 4.4 },
  { u: 15.1, v: 6 },
  { u: MINE_U + 3.1, v: 6.1 },
  { u: MINE_U + 3.1, v: 7.6 },
];

export interface Rect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}
export type DoorId = 'staff' | 'cell';
export interface Door extends Rect {
  id: DoorId;
}

const T = 0.1;
const wall = (u0: number, u1: number, v0: number, v1: number): Rect => ({ u0, u1, v0, v1 });

/** Walls up to the ceiling: they stop the camera as well as the walker. */
export const WALLS: readonly Rect[] = [
  // Front, with the street door.
  wall(-T, DOOR_U - DOOR_HALF_M, -0.25, 0),
  wall(DOOR_U + DOOR_HALF_M, WIDTH_M + T, -0.25, 0),
  wall(-T, 0, 0, DEPTH_M),
  wall(WIDTH_M, WIDTH_M + T, 0, DEPTH_M),
  wall(-T, WIDTH_M + T, DEPTH_M, DEPTH_M + T),
  // Offices nobody enters, left of the lobby.
  wall(4.9, 5, 0, 5),
  wall(0, 4.9, 4.9, 5),
  // Between lobby and processing, with the staff door.
  wall(13.9, 14.1, 0, 3.4),
  wall(13.9, 14.1, 4.6, 5),
  // Lobby and processing from the corridor, with the door of processing.
  wall(5, 14.5, 4.9, 5.1),
  wall(15.7, WIDTH_M, 4.9, 5.1),
  // Between the cells and to the guard post.
  ...Array.from({ length: CELLS }, (_, i) =>
    wall((i + 1) * CELL_WIDTH_M - 0.06, (i + 1) * CELL_WIDTH_M + 0.06, BARS_V, DEPTH_M),
  ),
];

/** The bars of the cells, apart from their doors. */
export const BARS: readonly Rect[] = Array.from({ length: CELLS }, (_, i) => {
  const u = i * CELL_WIDTH_M;
  return [
    wall(u, u + CELL_DOOR.from, BARS_V - 0.04, BARS_V + 0.04),
    wall(u + CELL_DOOR.to, u + CELL_WIDTH_M, BARS_V - 0.04, BARS_V + 0.04),
  ];
}).flat();

export const DOORS: readonly Door[] = [
  { id: 'staff', ...wall(13.95, 14.05, 3.4, 4.6) },
  ...Array.from({ length: CELLS }, (_, i) => ({
    id: 'cell' as const,
    ...wall(
      i * CELL_WIDTH_M + CELL_DOOR.from,
      i * CELL_WIDTH_M + CELL_DOOR.to,
      BARS_V - 0.04,
      BARS_V + 0.04,
    ),
  })),
];

export const FURNITURE: readonly Rect[] = [
  // Duty counter and its ends, the waiting bench.
  wall(11.4, 12, 1.1, 3.9),
  wall(12, 13.9, 1.1, 1.2),
  wall(5, 5.55, 0.9, 3.9),
  // Processing: desk, camera, lockers, table of belongings.
  wall(17.4, 19, 1.1, 1.9),
  wall(15.5, 15.95, 1.9, 2.3),
  wall(19.4, 20, 0.2, 3),
  wall(17, 18.6, 4.2, 4.9),
  // Guard post.
  wall(17.2, 18.8, 8.4, 9.4),
  ...Array.from({ length: CELLS }, (_, i) =>
    Object.values(CELL_ITEMS).map(r =>
      wall(r.u0 + i * CELL_WIDTH_M, r.u1 + i * CELL_WIDTH_M, r.v0, r.v1),
    ),
  ).flat(),
];

const within = (r: Rect, u: number, v: number, m: number): boolean =>
  u > r.u0 - m && u < r.u1 + m && v > r.v0 - m && v < r.v1 + m;

export interface Openings {
  staff: boolean;
  /** The door of the player's cell. */
  cell: boolean;
}

/** Whether a body of this radius may stand there. */
export function mayStand(u: number, v: number, open: Openings, radius = 0.28): boolean {
  if (v < radius && Math.abs(u - DOOR_U) > DOOR_HALF_M - radius) return false;
  const shut = DOORS.filter(door =>
    door.id === 'staff' ? !open.staff : !(open.cell && Math.floor(door.u0 / CELL_WIDTH_M) === MINE),
  );
  return ![WALLS, BARS, FURNITURE, shut].some(list => list.some(r => within(r, u, v, radius)));
}

/** Whether the camera may be there: clear of walls, under the ceiling. */
export const cameraMayBe = (u: number, v: number, height: number, margin = 0.15): boolean =>
  height < HEIGHT_M - 0.12 && v > 0.05 && !WALLS.some(r => within(r, u, v, margin));

/** The name of the place for the HUD line. */
export function placeName(u: number, v: number): string {
  if (v > BARS_V) return u < CELLS * CELL_WIDTH_M ? 'Камера' : 'Пост чергового конвою';
  if (v > 5) return 'Коридор камер';
  return u > 14 ? 'Кімната оформлення' : 'Відділок поліції: черговий';
}
