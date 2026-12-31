// The planetarium in metres: `u` to the right of somebody coming in, `v` inwards from the street
// door. A ring corridor behind the windows and a round hall under the dome. Pure.

/** The town's model (world/map/assets/town/planetarium), a circle of 8.3 m in world axes. */
const CENTRE = { x: 533.53, z: 130.85 };
/** Inwards through the model's double door left of the sign: the middle of its wall 11 of 20. */
const DOOR_TURN = (2 * Math.PI * 11.5) / 20;
const IN = { x: -Math.cos(DOOR_TURN), z: -Math.sin(DOOR_TURN) };
/** To the right of somebody coming in. */
const ALONG = { x: -IN.z, z: IN.x };
/** From the street door to the middle of the building. */
export const MIDDLE_V = 8.2;
export const ORIGIN = { x: CENTRE.x - IN.x * MIDDLE_V, z: CENTRE.z - IN.z * MIDDLE_V };
/** Turns the plan's mesh (x = u, z = -v) into the world. */
export const MESH_YAW = Math.atan2(-ALONG.z, ALONG.x);
/** The model's floor: its door begins this high over the ground. */
export const PLINTH_M = 0.6;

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

/** On a circle round the middle: `turn` 0 points at the street door, growing to the right. */
export const around = (radius: number, turn: number): { u: number; v: number } => ({
  u: radius * Math.sin(turn),
  v: MIDDLE_V - radius * Math.cos(turn),
});
export const fromMiddle = (u: number, v: number): number => Math.hypot(u, v - MIDDLE_V);

export interface Spot {
  u: number;
  v: number;
  yaw: number;
}

export const DOOR_HALF_M = 0.85;
export const HALL_DOOR_HALF_M = 0.9;
export const DOOR_HEIGHT_M = 2.2;
export const STREET: Spot = { u: 0, v: -1.7, yaw: yawOf(0, -1) };
export const INSIDE: Spot = { u: 0, v: 1.1, yaw: yawOf(0, 1) };

export const RING_M = 8;
export const RING_HEIGHT_M = 2.8;
/** The wall between the corridor and the hall. */
export const WALL = { inner: 5.7, outer: 5.9 };
/** The dome is half a ball standing on the hall's wall. */
export const DOME = { radius: 5.6, height: 2.5 };
export const PROJECTOR_M = 0.45;

export interface Seat {
  u: number;
  v: number;
  radius: number;
  turn: number;
}
const SEAT_RINGS = [
  { radius: 2.6, count: 10 },
  { radius: 4.4, count: 18 },
];
/** Half of the way in from the door, kept free of seats. */
const AISLE_HALF_M = 0.78;
export const SEATS: readonly Seat[] = SEAT_RINGS.flatMap(({ radius, count }) =>
  Array.from({ length: count }, (_, i) => {
    const turn = ((i + 0.5) / count) * 2 * Math.PI;
    return { ...around(radius, turn), radius, turn };
  }),
).filter(seat => seat.v > MIDDLE_V || Math.abs(seat.u) > AISLE_HALF_M);

const inwards = (turn: number): number => yawOf(-Math.sin(turn), Math.cos(turn));
export const seatSpot = ({ u, v, turn }: Seat): Spot => ({ u, v, yaw: inwards(turn) });
/** Where one stands up to from a seat: at its foot. */
export const standOf = ({ radius, turn }: Seat): Spot => ({
  ...around(radius - 0.68, turn),
  yaw: inwards(turn),
});

export const BODY_M = 0.26;
const SEAT_HALF_M = 0.4;

export function mayStand(u: number, v: number): boolean {
  const r = fromMiddle(u, v);
  if (r > RING_M - BODY_M) return v > -0.8 && v < 1 && Math.abs(u) < DOOR_HALF_M - BODY_M;
  if (r > WALL.inner - BODY_M && r < WALL.outer + BODY_M)
    return v < MIDDLE_V && Math.abs(u) < HALL_DOOR_HALF_M - BODY_M;
  if (r < PROJECTOR_M + BODY_M) return false;
  return !SEATS.some(seat => Math.hypot(seat.u - u, seat.v - v) < SEAT_HALF_M + BODY_M);
}

const CAMERA_M = 0.15;
/** `height` is over the floor. */
export function cameraMayBe(u: number, v: number, height: number): boolean {
  if (height < 0.2) return false;
  const r = fromMiddle(u, v);
  if (r < WALL.inner - CAMERA_M)
    return Math.hypot(r, Math.max(0, height - DOME.height)) < DOME.radius - CAMERA_M;
  if (r < WALL.outer + CAMERA_M)
    return v < MIDDLE_V && Math.abs(u) < HALL_DOOR_HALF_M - CAMERA_M && height < DOOR_HEIGHT_M;
  return r < RING_M - CAMERA_M && height < RING_HEIGHT_M - CAMERA_M;
}

export const inHall = (u: number, v: number): boolean => fromMiddle(u, v) < WALL.inner;

/** From anywhere in the hall, also from the middle of it. */
const SEAT_REACH_M = 2.2;
/** The nearest seat of the hall, or -1 outside of it. */
export function seatNear(u: number, v: number): number {
  if (!inHall(u, v)) return -1;
  let best = -1;
  let far = SEAT_REACH_M;
  SEATS.forEach((seat, i) => {
    const d = Math.hypot(seat.u - u, seat.v - v);
    if (d < far) [best, far] = [i, d];
  });
  return best;
}
