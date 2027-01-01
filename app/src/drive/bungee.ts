// The bungee jump off the Strimka Lan bridge of Kamianets: where the platform stands, how the cord
// stretches and how the jumper hangs on it. Pure, so unit tests jump too.

export interface Spot {
  x: number;
  y: number;
  z: number;
}

/** The axis of the bridge at the platform, by the Smotrych, and the unit ways along and out. */
const AXIS = { x: 273, z: 1871.1 };
const ALONG = { x: -0.5783, z: 0.8158 };
const OUT = { x: -0.8158, z: -0.5783 };

/** A place of the platform: along the bridge, out from its axis and up from the pavement, m. */
export function rigAt(along: number, out: number, up: number, pavementY: number): Spot {
  return {
    x: AXIS.x + ALONG.x * along + OUT.x * out,
    y: pavementY + up,
    z: AXIS.z + ALONG.z * along + OUT.z * out,
  };
}

/** The same place read back: `[along, out]`. */
export function rigOf(x: number, z: number): [number, number] {
  const dx = x - AXIS.x;
  const dz = z - AXIS.z;
  return [dx * ALONG.x + dz * ALONG.z, dx * OUT.x + dz * OUT.z];
}

export const yawOut = Math.atan2(-OUT.x, -OUT.z);

/** The floor of the platform is over the railing, m from the pavement. */
export const FLOOR_M = 1.2;
/** The steps and the landing on the pavement: along and out from the axis, m. */
export const STAIRS = { from: -2.6, top: -1, end: 0.2, inner: 8.75, outer: 9.5 } as const;
export const PLATFORM = { from: -1, to: 1.8, inner: 9.5, outer: 12.2 } as const;
/** The end of the arm that holds the cord, aside from the eyes of who stands at the edge: [along, out, up]. */
export const TIP = [0.5, 13.7, 4.4] as const;
/** Where the jumper stands before the jump: [along, out]. */
export const EDGE = [-0.2, 12] as const;
/** The way from the foot of the steps to the edge: [along, out, up]. */
export const WAY_UP: readonly (readonly [number, number, number])[] = [
  [-3, 9.1, 0],
  [STAIRS.from, 9.1, 0],
  [STAIRS.top, 9.1, FLOOR_M],
  [EDGE[0], 9.3, FLOOR_M],
  [EDGE[0], EDGE[1], FLOOR_M],
];

const G = 9.81;
/** The fingers of the jumper pass the ground or the water at this height, m. */
export const SPARE_M = 2.5;
/** From the ankles to the fingers of somebody who hangs head down, m. */
const HANGING_M = 2.1;
/** Share of the whole way down that the cord is long while it is slack. */
const SLACK_SHARE = 0.5;
const DAMPING = 0.07;
const DRAG_PER_S = 0.035;
/** More across than down: a cord and a swing of these lengths would feed each other for minutes. */
const SWAY_DRAG_PER_S = 0.14;
/** The leap off the edge, m/s. */
const LEAP_OUT = 2;
const LEAP_UP = 1.6;
/** What swinging the body gives, m/s². */
const SWAY = 1.3;
/** Nearer to the axis than this the jumper would meet the platform or the girders, m. */
export const CLEAR_OUT_M = 12.9;
/** The girders and the platform end this far under the pavement, m. */
const UNDER_BRIDGE_M = 7;
const STEP_S = 1 / 240;

export interface Cord {
  tip: Spot;
  /** Length while slack, m. */
  rest: number;
  /** Pull per metre of stretch and kilogram of the jumper, 1/s². */
  pull: number;
}

/** The cord for this bridge: so long that the lowest point stays `SPARE_M` over `surfaceY`. */
export function cordFor(tip: Spot, standsY: number, surfaceY: number): Cord {
  const lowest = surfaceY + SPARE_M + HANGING_M;
  const reach = tip.y - lowest;
  const rest = reach * SLACK_SHARE;
  const fall = standsY - lowest + (LEAP_UP ** 2 + LEAP_OUT ** 2) / (2 * G);
  return { tip, rest, pull: (2 * G * fall) / (reach - rest) ** 2 };
}

/** The ankles of the jumper. */
export interface Jumper extends Spot {
  vx: number;
  vy: number;
  vz: number;
  timeS: number;
  lowestY: number;
  fastest: number;
  /** How often the cord has thrown the jumper back up. */
  bounces: number;
}

export function leap(from: Spot): Jumper {
  return {
    ...from,
    vx: OUT.x * LEAP_OUT,
    vy: LEAP_UP,
    vz: OUT.z * LEAP_OUT,
    timeS: 0,
    lowestY: from.y,
    fastest: 0,
    bounces: 0,
  };
}

export const stretchOf = (j: Spot, { tip, rest }: Cord): number =>
  Math.hypot(j.x - tip.x, j.y - tip.y, j.z - tip.z) - rest;

/** Advances the jumper; `push` is the horizontal way the player swings to, at most 1 long. */
export function stepJumper(
  j: Jumper,
  cord: Cord,
  push: { x: number; z: number },
  dt: number,
): void {
  const { tip, rest, pull } = cord;
  const steps = Math.max(1, Math.ceil(dt / STEP_S));
  const h = dt / steps;
  const damping = 2 * DAMPING * Math.sqrt(pull);
  for (let i = 0; i < steps; i++) {
    const wasDown = j.vy < 0;
    let ax = -SWAY_DRAG_PER_S * j.vx;
    let ay = -G - DRAG_PER_S * j.vy;
    let az = -SWAY_DRAG_PER_S * j.vz;
    const dx = tip.x - j.x;
    const dy = tip.y - j.y;
    const dz = tip.z - j.z;
    const long = Math.hypot(dx, dy, dz);
    if (long > rest) {
      const away = -(j.vx * dx + j.vy * dy + j.vz * dz) / long;
      const force = Math.max(0, pull * (long - rest) + damping * away) / long;
      // Only a cord under load gives something to swing on.
      ax += force * dx + push.x * SWAY;
      ay += force * dy;
      az += force * dz + push.z * SWAY;
    }
    j.vx += ax * h;
    j.vy += ay * h;
    j.vz += az * h;
    j.x += j.vx * h;
    j.y += j.vy * h;
    j.z += j.vz * h;
    if (j.y > tip.y - UNDER_BRIDGE_M - TIP[2]) keepClear(j);
    j.lowestY = Math.min(j.lowestY, j.y);
    j.fastest = Math.max(j.fastest, Math.hypot(j.vx, j.vy, j.vz));
    if (wasDown && j.vy >= 0) j.bounces++;
  }
  j.timeS += dt;
}

/** High up the jumper stays outside the bridge, whatever the swing. */
function keepClear(j: Jumper): void {
  const inside = CLEAR_OUT_M - rigOf(j.x, j.z)[1];
  const speed = j.vx * OUT.x + j.vz * OUT.z;
  // The leap itself starts on the platform.
  if (inside <= 0 || speed > 0) return;
  j.vx -= speed * OUT.x;
  j.vz -= speed * OUT.z;
}

/** Somebody who walks along a line of places at an even pace; the place after `metres`. */
export function along(
  points: readonly Spot[],
  metres: number,
): Spot & { yaw: number; done: boolean } {
  let left = Math.max(0, metres);
  let yaw = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const flat = Math.hypot(b.x - a.x, b.z - a.z);
    if (flat > 0.01) yaw = Math.atan2(a.x - b.x, a.z - b.z);
    if (left < flat) {
      const t = left / flat;
      const mix = (p: number, q: number) => p + (q - p) * t;
      return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw, done: false };
    }
    left -= flat;
  }
  return { ...points.at(-1)!, yaw, done: true };
}

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** The body of the jumper: unit ways of its head and its face. */
export interface Hanging {
  head: [number, number, number];
  face: [number, number, number];
}

/** How the body hangs: `turned` 0 stands .. 1 head down on the line to the tip, facing `yaw` before the turn. */
export function hangingAt(j: Spot, tip: Spot, turned: number, yaw: number): Hanging {
  const long = Math.hypot(tip.x - j.x, tip.y - j.y, tip.z - j.z) || 1;
  // Upright it stands on its feet, head down it follows the cord.
  const lean = smooth(turned);
  let ux = ((tip.x - j.x) / long) * lean;
  let uy = ((tip.y - j.y) / long) * lean + (1 - lean);
  let uz = ((tip.z - j.z) / long) * lean;
  const u = Math.hypot(ux, uy, uz) || 1;
  ux /= u;
  uy /= u;
  uz /= u;
  let fx = -Math.sin(yaw);
  let fz = -Math.cos(yaw);
  const dot = fx * ux + fz * uz;
  fx -= dot * ux;
  fz -= dot * uz;
  let fy = -dot * uy;
  const f = Math.hypot(fx, fy, fz) || 1;
  fx /= f;
  fy /= f;
  fz /= f;
  const c = Math.cos(lean * Math.PI);
  const s = Math.sin(lean * Math.PI);
  return {
    head: [ux * c + fx * s, uy * c + fy * s, uz * c + fz * s],
    face: [fx * c - ux * s, fy * c - uy * s, fz * c - uz * s],
  };
}

/** Points of the cord between its ends: a loop while slack, a line under load. */
export function cordLine(from: Spot, to: Spot, rest: number, points: number): Spot[] {
  const long = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const sag = long < rest ? Math.sqrt(rest * rest - long * long) / 2 : 0;
  return Array.from({ length: points }, (_, i) => {
    const t = i / (points - 1);
    return {
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t - 4 * t * (1 - t) * sag,
      z: from.z + (to.z - from.z) * t,
    };
  });
}
