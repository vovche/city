// The ways of those who are not in the play: from the ice through the door to the bench, to the
// penalty box across the ice, to the cabin; and how they sit. Metres of the rink. Pure.
import type { IceMove } from '../../game/hockey';
import { RINK } from '../../game/hockey';
import type { HockeyPost } from '../../game/hockey-rota';
import type { IcePose, Vec } from './ice-pose';
import { BENCH, CABIN, DOOR, PENALTY, sideOf } from './rink-shape';
import { toward, wrap } from './stride';

interface Spot {
  x: number;
  z: number;
}
const ICE_MPS = 5.2;
const WALK_MPS = 2.5;
/** Along the boards behind the door, and the last step of the ice before it. */
const PATH_Z = RINK.halfZ + 0.62;
const BEFORE_M = 0.9;
const AT_M = 0.12;

/** Where somebody of a team ends up; `place` is their number in the team. */
export function postSpot(post: HockeyPost, team: number, place: number): Spot {
  const side = sideOf(team);
  if (post === 'box') return { x: side * PENALTY.x + (place % 2 ? 0.45 : -0.45), z: PENALTY.z };
  if (post === 'cabin') return { x: side * (CABIN.x + 0.3), z: CABIN.z };
  if (post === 'ice') return { x: side * DOOR.bench, z: PATH_Z };
  const step = (2 * BENCH.half - 0.8) / (BENCH.seats - 1);
  return { x: side * (BENCH.x - BENCH.half + 0.4 + place * step), z: BENCH.z };
}

const zone = (z: number): number => (z > RINK.halfZ ? 1 : z < -RINK.halfZ ? -1 : 0);

/** The next corner of the way; there are no walls between it and where one is. */
function corner(at: Spot, to: Spot, team: number): Spot {
  const [here, there] = [zone(at.z), zone(to.z)];
  const side = sideOf(team);
  if (here === there) {
    if (here !== 1 || Math.abs(at.x - to.x) < 0.25) return to;
    return Math.abs(at.z - PATH_Z) > AT_M + 0.05 ? { x: at.x, z: PATH_Z } : { x: to.x, z: PATH_Z };
  }
  const wall = here || there;
  const x = side * (wall > 0 ? DOOR.bench : DOOR.penalty);
  const before = { x, z: wall * (RINK.halfZ - BEFORE_M) };
  const past = { x, z: wall > 0 ? PATH_Z : PENALTY.z };
  if (!here) return Math.hypot(at.x - x, at.z - before.z) < 0.5 || Math.abs(at.x - x) < 0.3 && Math.abs(at.z) > RINK.halfZ - BEFORE_M ? past : before; // prettier-ignore
  if (Math.abs(at.x - x) < 0.25) return before;
  return here > 0 && Math.abs(at.z - PATH_Z) > AT_M + 0.05 ? { x: at.x, z: PATH_Z } : { x, z: past.z }; // prettier-ignore
}

/** Goes on along the way for `dt` seconds; true when there. */
export function goOn(at: IceMove, to: Spot, team: number, dt: number): boolean {
  const next = corner(at, to, team);
  const last = next === to;
  const [dx, dz] = [next.x - at.x, next.z - at.z];
  const far = Math.hypot(dx, dz);
  const arrived = last && far < AT_M;
  const ice = zone(at.z) === 0;
  const speed = arrived ? 0 : ice ? Math.min(ICE_MPS, 1.5 + far * 1.4) : WALK_MPS;
  const step = Math.min(far, speed * dt);
  const k = far > 1e-4 ? 1 / far : 0;
  const ease = toward(dt, 0.15);
  at.vx += (dx * k * speed - at.vx) * ease;
  at.vz += (dz * k * speed - at.vz) * ease;
  at.ax = at.az = 0;
  at.x += dx * k * step;
  at.z += dz * k * step;
  // Whoever has arrived looks at the ice.
  const way = arrived ? (at.z > 0 ? Math.PI : 0) : Math.atan2(dx, dz);
  at.yaw += wrap(way - at.yaw) * toward(dt, 0.16);
  return arrived;
}

const SEAT_Y = 0.6;
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
function pull(a: Vec, x: number, y: number, z: number, k: number): void {
  a[0] = mix(a[0], x, k);
  a[1] = mix(a[1], y, k);
  a[2] = mix(a[2], z, k);
}

/** Blends the pose into sitting on the bench, the stick upright before the knees. `up`: 0 sits, 1
 *  stands and lifts the stick for a goal. */
export function sit(pose: IcePose, k: number, hand: number, seed: number, t: number, up: number) {
  if (k <= 0) return;
  const sway = Math.sin(t * 0.7 + seed * 2.1);
  const look = Math.sin(t * 0.23 + seed * 1.3) * 0.5;
  const wave = Math.sin(t * 6.5 + seed) * up;
  const out = 0.15 + (seed % 3) * 0.03;
  pose.skates.forEach((skate, i) => {
    const side = i ? -1 : 1;
    pull(skate.at, side * out, 0, mix(0.2 + (i === seed % 2 ? 0.07 : 0), 0.05, up), k);
    skate.yaw = mix(skate.yaw, side * 0.16, k);
    for (const turn of ['pitch', 'roll', 'flare'] as const) skate[turn] = mix(skate[turn], 0, k);
  });
  pull(pose.hips, 0, mix(SEAT_Y, 1.02, up), mix(-0.2, -0.02, up), k);
  pull(pose.hipLean, 0, mix(-0.05, 0.08, up), 0, k);
  pull(pose.chestLean, look * 0.25, mix(0.32 + 0.05 * sway, 0.06, up), 0.02 * sway, k);
  pull(pose.headLean, look, mix(0.12, -0.05, up), 0, k);
  // The fists on the shaft, one over the other; the heel stands on the floor.
  const shaft = (high: number): Vec => [
    hand * mix(0.02, 0.24, up),
    high,
    mix(0.3, 0.16, up) - high * 0.06 + 0.06,
  ];
  const lift = up * (0.95 + 0.07 * wave);
  // The hand away from the blade holds the end of the stick.
  const upper = hand > 0 ? 1 : 0;
  pose.hands.forEach((fist, i) => {
    const top = i === upper;
    const at = shaft((top ? 1.0 : 0.78) + lift * (top ? 0.72 : 0.9));
    pull(fist.at, at[0] + (i ? -0.02 : 0.02), at[1], at[2], k);
    if (k > 0.5) fist.grip = [0, 1, -0.06];
    pull(fist.elbow, (i ? -1 : 1) * 0.9, -0.6, -0.35, k);
  });
  const heel = shaft(0);
  pull(pose.stick.heel, heel[0], lift * 0.85 + 0.02, heel[2], k);
  pull(pose.stick.up, 0, 1, -0.06, k);
  pull(pose.stick.toe, hand * 0.5, 0, 1, k);
}
