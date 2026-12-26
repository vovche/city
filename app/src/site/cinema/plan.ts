// The cinema in metres: `u` to the right of somebody coming in, `v` inwards from the glazed front.
// Foyer, a corridor, and the hall that steps down to the screen at the back wall. Pure.

/** The footprint of the town's model (map/assets/civic/knezha-cinema). */
const CENTRE = { x: 286.1814, z: 453.8178 };
/** Inwards, at right angles to the front. */
const IN = { x: -0.990946, z: 0.13426 };
/** To the right of somebody coming in. */
const ALONG = { x: -IN.z, z: IN.x };
export const WIDTH_M = 33.7;
export const DEPTH_M = 31;
export const ORIGIN = {
  x: CENTRE.x - IN.x * (DEPTH_M / 2) - ALONG.x * (WIDTH_M / 2),
  z: CENTRE.z - IN.z * (DEPTH_M / 2) - ALONG.z * (WIDTH_M / 2),
};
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

/** Between two piers of the glazing. */
export const DOOR_U = 18.45;
export const DOOR_HALF_M = 1;
export const STREET = spot(DOOR_U, -1.4, 0, -1);
export const INSIDE = spot(DOOR_U, 1.2, 0, 1);

/** The wall between foyer and corridor, and the one between corridor and hall. */
export const FOYER_V = 7.4;
export const HALL_V = 10.4;
const T = 0.2;
export const FOYER_OPENING = { from: 13.8, to: 20 };
export const HALL_DOORS = [
  { from: 1, to: 2.8 },
  { from: WIDTH_M - 2.8, to: WIDTH_M - 1 },
];
export const FOYER_HEIGHT_M = 3.6;
export const HALL_HEIGHT_M = 7.8;

export const ROWS = 8;
export const ROW_PITCH_M = 1.7;
export const FIRST_ROW_V = 13.6;
export const STEP_DOWN_M = 0.22;
/** A terrace begins this far before the seats that stand on it. */
export const TERRACE_LEAD_M = 0.7;
export const SEAT_PITCH_M = 0.75;
export const SEAT_BLOCKS = [
  { u0: 3.9, u1: 15.15 },
  { u0: 18.55, u1: 29.8 },
];
export const SCREEN = { u: WIDTH_M / 2, v: DEPTH_M - 0.12, width: 12.8, height: 7.2, bottom: 0.25 };

export const rowV = (row: number): number => FIRST_ROW_V + row * ROW_PITCH_M;

/** Height of the floor against the foyer's: the hall goes down a step a row. */
export function floorAt(v: number): number {
  const step = Math.floor((v - (FIRST_ROW_V - TERRACE_LEAD_M)) / ROW_PITCH_M) + 1;
  return step <= 0 ? 0 : -STEP_DOWN_M * Math.min(ROWS, step);
}

export interface Seat {
  u: number;
  v: number;
  row: number;
}
export const SEATS: readonly Seat[] = Array.from({ length: ROWS }, (_, row) =>
  SEAT_BLOCKS.flatMap(({ u0, u1 }) =>
    Array.from({ length: Math.round((u1 - u0) / SEAT_PITCH_M) }, (_, i) => ({
      u: u0 + SEAT_PITCH_M * (i + 0.5),
      v: rowV(row),
      row,
    })),
  ),
).flat();

/** Where one stands up to from a seat: the gap in front of it. */
export const standOf = (seat: Seat): Spot => spot(seat.u, seat.v + 0.62, 0, 1);
export const seatSpot = (seat: Seat): Spot => spot(seat.u, seat.v, 0, 1);

/** Seats the other viewers have taken. */
export const TAKEN: readonly number[] = [
  [1, 6],
  [2, 19],
  [2, 20],
  [4, 11],
  [5, 23],
  [6, 3],
].map(([row, i]) => row! * (SEATS.length / ROWS) + i!);

export interface Rect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}
const rect = (u0: number, u1: number, v0: number, v1: number): Rect => ({ u0, u1, v0, v1 });

const across = (v: number, gaps: readonly { from: number; to: number }[]): Rect[] => {
  let from = 0;
  return [...gaps, { from: WIDTH_M, to: WIDTH_M }].map(gap => {
    const wall = rect(from, gap.from, v - T / 2, v + T / 2);
    from = gap.to;
    return wall;
  });
};

/** Walls up to the ceiling: they stop the camera as well as the walker. */
export const WALLS: readonly Rect[] = [
  rect(-T, DOOR_U - DOOR_HALF_M, -0.25, 0),
  rect(DOOR_U + DOOR_HALF_M, WIDTH_M + T, -0.25, 0),
  rect(-T, 0, 0, DEPTH_M),
  rect(WIDTH_M, WIDTH_M + T, 0, DEPTH_M),
  rect(-T, WIDTH_M + T, DEPTH_M, DEPTH_M + T),
  ...across(FOYER_V, [FOYER_OPENING]),
  ...across(HALL_V, HALL_DOORS),
];

export const TICKETS = rect(6, 10, 4.4, 5.2);
export const SNACKS = rect(23.5, 28.5, 4.4, 5.2);
export const BENCHES: readonly Rect[] = [rect(1.2, 4.2, 2.6, 3.2), rect(29.5, 32.5, 2.6, 3.2)];

export const FURNITURE: readonly Rect[] = [
  TICKETS,
  SNACKS,
  ...BENCHES,
  ...Array.from({ length: ROWS }, (_, row) =>
    SEAT_BLOCKS.map(({ u0, u1 }) => rect(u0, u1, rowV(row) - 0.3, rowV(row) + 0.24)),
  ).flat(),
];

export const BODY_M = 0.26;
const within = (r: Rect, u: number, v: number, m: number): boolean =>
  u > r.u0 - m && u < r.u1 + m && v > r.v0 - m && v < r.v1 + m;

export function mayStand(u: number, v: number): boolean {
  if (v < BODY_M && Math.abs(u - DOOR_U) > DOOR_HALF_M - BODY_M) return false;
  return !WALLS.some(r => within(r, u, v, BODY_M)) && !FURNITURE.some(r => within(r, u, v, BODY_M));
}

export const ceilingAt = (v: number): number => (v > HALL_V ? HALL_HEIGHT_M : FOYER_HEIGHT_M);

/** `height` is over the foyer's floor. */
export const cameraMayBe = (u: number, v: number, height: number): boolean =>
  v > 0.05 &&
  height < ceilingAt(v) - 0.15 &&
  // Among the seats it stays above their backs.
  height > floorAt(v) + (v > FIRST_ROW_V - 1 ? 1.15 : 0.2) &&
  !WALLS.some(r => within(r, u, v, 0.15));

export const inHall = (v: number): boolean => v > HALL_V;

const SEAT_REACH_M = 1.1;
/** The free seat within reach, or -1. */
export function seatNear(u: number, v: number): number {
  let best = -1;
  let far = SEAT_REACH_M;
  SEATS.forEach((seat, i) => {
    // The gap in front of the seat counts; the one behind belongs to this row's back.
    if (TAKEN.includes(i) || v < seat.v) return;
    const d = Math.hypot(seat.u - u, seat.v - v);
    if (d < far) [best, far] = [i, d];
  });
  return best;
}

const atCounter = (counter: Rect, u: number, v: number): boolean =>
  u > counter.u0 - 0.2 && u < counter.u1 + 0.2 && v > counter.v0 - 1.1 && v < counter.v0;
export const atSnacks = (u: number, v: number): boolean => atCounter(SNACKS, u, v);
export const atTickets = (u: number, v: number): boolean => atCounter(TICKETS, u, v);

/** The name of the place for the HUD line. */
export function placeName(u: number, v: number): string {
  if (atSnacks(u, v)) return 'Буфет · G — вибрати їжу';
  if (atTickets(u, v)) return 'Каса: сьогодні вхід вільний';
  if (v > HALL_V) return seatNear(u, v) >= 0 ? 'Зала · G — сісти' : 'Зала кінотеатру';
  return v > FOYER_V ? 'Коридор: двері до зали ліворуч і праворуч' : 'Кінотеатр «Кнєжа»: фойє';
}
