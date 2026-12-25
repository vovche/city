// The plan of the Pokrovsky cathedral interior, in its own metres: `u` runs east along the long
// axis (to the altar), `v` south, origin at the centre of the OSM footprint. Proportions follow
// the measured plan and the 1961 cross-section (sources in docs/cathedral.md).

/** Centre of the footprint in drive.json and the unit vector of `u` in the world. */
export const CENTRE = { x: 236.31, z: 1309.7 };
const HEADING = Math.atan2(0.1961, 0.9806);
const AXIS = { x: Math.cos(HEADING), z: Math.sin(HEADING) };

export interface Point {
  u: number;
  v: number;
}
export interface Rect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}
export interface Circle extends Point {
  r: number;
}

export const toWorld = (u: number, v: number): { x: number; z: number } => ({
  x: CENTRE.x + u * AXIS.x - v * AXIS.z,
  z: CENTRE.z + u * AXIS.z + v * AXIS.x,
});
export const toLocal = (x: number, z: number): Point => ({
  u: (x - CENTRE.x) * AXIS.x + (z - CENTRE.z) * AXIS.z,
  v: -(x - CENTRE.x) * AXIS.z + (z - CENTRE.z) * AXIS.x,
});
/** World yaw of a walker that looks along the local direction. */
export const yawOf = (du: number, dv: number): number =>
  Math.atan2(-(du * AXIS.x - dv * AXIS.z), -(du * AXIS.z + dv * AXIS.x));
/** Rotation of a node whose x/z are `u`/`v`. */
export const NODE_YAW = -Math.atan2(AXIS.z, AXIS.x);

// Nave: an elongated octagon around the central square and its four piers.
export const NAVE_U = 11.8;
export const NAVE_V = 11.6;
/** Half of the central square under the dome. */
export const BAY = 3.8;
/** Outer face of the four piers. */
export const PIER = 7.5;
/** The corners are cut from (±PIER, ±NAVE_V) to (±NAVE_U, ±PIER). */
export const insideNave = (u: number, v: number): boolean => {
  const au = Math.abs(u);
  const av = Math.abs(v);
  if (au > NAVE_U || av > NAVE_V) return false;
  return (
    au <= PIER || av <= PIER || (au - PIER) / (NAVE_U - PIER) <= (NAVE_V - av) / (NAVE_V - PIER)
  );
};

export const NARTHEX: Rect = { u0: -22, u1: -14, v0: -4.1, v1: 4.1 };
/** The three openings from the narthex into the nave. */
export const OPENINGS: readonly { v: number; half: number; height: number }[] = [
  { v: 0, half: 1.25, height: 4.6 },
  { v: -3, half: 0.75, height: 3.4 },
  { v: 3, half: 0.75, height: 3.4 },
];
export const DOOR_HALF = 1.2;
export const DOOR_HEIGHT = 3.6;
/** West entrance passage through the deep niche, and the side doors through the thick walls. */
export const PASSAGES: readonly Rect[] = [
  { u0: -26.8, u1: -22, v0: -DOOR_HALF, v1: DOOR_HALF },
  { u0: -DOOR_HALF, u1: DOOR_HALF, v0: -14.4, v1: -NAVE_V },
  { u0: -DOOR_HALF, u1: DOOR_HALF, v0: NAVE_V, v1: 14.4 },
];

export const ICONOSTASIS_U = 10.5;
export const ICONOSTASIS_HALF = 5.7;
/** The altar rail; nobody walks past it. */
export const RAIL_U = 8.9;
export const RAIL_HALF = 6.4;

export const PIERS: readonly Rect[] = [-1, 1].flatMap(su =>
  [-1, 1].map(sv => ({
    u0: Math.min(su * BAY, su * PIER),
    u1: Math.max(su * BAY, su * PIER),
    v0: Math.min(sv * BAY, sv * PIER),
    v1: Math.max(sv * BAY, sv * PIER),
  })),
);
const SANCTUARY: Rect = { u0: RAIL_U, u1: NAVE_U, v0: -RAIL_HALF, v1: RAIL_HALF };

/** Furniture that stands on the floor. */
export const STANDS: readonly Circle[] = [
  { u: 6.6, v: -2.2, r: 0.3 },
  { u: 6.6, v: 2.2, r: 0.3 },
  { u: 7.9, v: -3.2, r: 0.3 },
  { u: 7.9, v: 3.2, r: 0.3 },
  { u: 5.9, v: 0, r: 0.45 },
  { u: 7.4, v: 0, r: 0.6 },
  { u: -1.8, v: -9.9, r: 0.45 },
  { u: 3.2, v: 9.9, r: 0.45 },
  { u: 9.9, v: -9.2, r: 0.55 },
  { u: -20.9, v: -3.2, r: 0.3 },
  { u: -15, v: 1.9, r: 0.25 },
  { u: -15, v: -1.9, r: 0.25 },
];
/** The candle counter in the south-west corner of the nave. */
export const COUNTER: Rect = { u0: -9.6, u1: -7.8, v0: 7.8, v1: 8.6 };

const within = (r: Rect, u: number, v: number): boolean =>
  u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1;

const WALL_GAP: readonly Rect[] = OPENINGS.map(o => ({
  u0: NARTHEX.u1 - 0.5,
  u1: -NAVE_U + 0.5,
  v0: o.v - o.half,
  v1: o.v + o.half,
}));
const ROOMS: readonly Rect[] = [NARTHEX, ...WALL_GAP, ...PASSAGES];

/** Free of walls and piers (furniture not counted): what the camera may be in. */
export const inRooms = (u: number, v: number): boolean => {
  // Passages overlap their rooms by a hand so that the seam is not a wall.
  const room = ROOMS.some(
    r => u >= r.u0 - 0.01 && u <= r.u1 + 0.01 && v >= r.v0 - 0.01 && v <= r.v1 + 0.01,
  );
  if (room) return true;
  return insideNave(u, v) && !PIERS.some(p => within(p, u, v));
};

const AROUND = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6;
  return { u: Math.cos(a), v: Math.sin(a) };
});

/** Can a body of this radius stand here. */
export const walkable = (u: number, v: number, radius: number): boolean => {
  const free = (pu: number, pv: number): boolean => inRooms(pu, pv) && !within(SANCTUARY, pu, pv);
  if (!free(u, v) || within(COUNTER, u, v)) return false;
  for (const at of AROUND) {
    const pu = u + at.u * radius;
    const pv = v + at.v * radius;
    if (!free(pu, pv) || within(COUNTER, pu, pv)) return false;
  }
  return !STANDS.some(s => Math.hypot(u - s.u, v - s.v) < s.r + radius);
};

export interface Door {
  id: 'west' | 'north' | 'south';
  /** Outward normal of the facade. */
  out: Point;
  /** Point of the facade, where the street door stands. */
  face: Point;
}

/** Half sizes of the collider of drive.json: the street walker stops there. */
const COLLIDER = { u: 26.85, v: 14.6 };
export const DOORS: readonly Door[] = [
  { id: 'west', out: { u: -1, v: 0 }, face: { u: -26.95, v: 0 } },
  { id: 'north', out: { u: 0, v: -1 }, face: { u: 0, v: -14.32 } },
  { id: 'south', out: { u: 0, v: 1 }, face: { u: 0, v: 14.32 } },
];
const wallAt = (door: Door): number => (door.out.u ? COLLIDER.u : COLLIDER.v);
/** How far along the door normal and how far aside a point is. */
const relative = (door: Door, u: number, v: number): { away: number; aside: number } => ({
  away: u * door.out.u + v * door.out.v,
  aside: u * door.out.v - v * door.out.u,
});

/** The street door the player walks into, if any. */
export const doorFromStreet = (x: number, z: number, yaw: number): Door | null => {
  const { u, v } = toLocal(x, z);
  for (const door of DOORS) {
    const { away, aside } = relative(door, u, v);
    if (away < wallAt(door) - 0.3 || away > wallAt(door) + 1.3 || Math.abs(aside) > 1.5) continue;
    const inward = yawOf(-door.out.u, -door.out.v);
    if (Math.cos(yaw - inward) > 0.5) return door;
  }
  return null;
};

/** Where the player appears inside, looking in. */
export const insideOf = (door: Door): Point & { yaw: number } => {
  const away = door.id === 'west' ? 24.6 : 12.8;
  return { u: door.out.u * away, v: door.out.v * away, yaw: yawOf(-door.out.u, -door.out.v) };
};
/** Where the player appears on the street, looking away from the door. */
export const streetOf = (door: Door): { x: number; z: number; yaw: number } => {
  // Far enough for a camera behind the back to stay out of the wall.
  const away = wallAt(door) + 4.5;
  return { ...toWorld(door.out.u * away, door.out.v * away), yaw: yawOf(door.out.u, door.out.v) };
};
/** The door the walker has stepped out through. */
export const doorOut = (u: number, v: number): Door | null =>
  DOORS.find(door => relative(door, u, v).away > (door.id === 'west' ? 26.1 : 13.8)) ?? null;
