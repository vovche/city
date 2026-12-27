import { routeBetween, type Point, type RoadRow } from '../police/route';
import { bearing, deploy, range, type Heading, type Tank } from './armour';
import { bound, wrap } from './flight';

// The wheeled response vehicle, in game metres. The roof mount, axle centres,
// tyre travel, ground samples and the traffic footprint share this envelope.
export const CARRIER = {
  length: 6.28,
  width: 2.54,
  height: 2.42,
  axle: 1.91,
  track: 1.022,
  radius: 0.538,
  mountY: 2.984,
  muzzle: 1.757,
} as const;

export type Carrier = Tank & {
  steer: number;
  lean: number;
  braking: number;
  reverseS: number;
  blockedS: number;
};

const BASE_M = 2 * CARRIER.axle;
const CORNER_MPS2 = 5.6;
const TOP_MPS = 23;
const BRAKE_MPS2 = 8.7;
const PULL_MPS2 = 4.65;
const FOLLOW_M = 14;
const STEER_RAD = 0.553;
const STEER_RAD_S = 1.94;
const REPLAN_S = 2.4;
const REVERSE_S = 1.72;

export function dispatch(
  roads: readonly RoadRow[],
  goal: Heading,
  fits: (p: Heading) => boolean,
  lead: boolean,
): Carrier | null {
  const at = lead ? goal : { ...goal, yaw: goal.yaw + Math.PI };
  const t = deploy(roads, at, fits, { ...CARRIER, join: lead ? 66 : 54 });
  return t ? { ...t, steer: 0, lean: 0, braking: 0, reverseS: 0, blockedS: 0 } : null;
}

/** Follow the road when a building cuts across the direct line. A blocked
 * wheelbase has to roll back to find room, unlike the tracks of the tank. */
export function chase(
  t: Carrier,
  dt: number,
  goal: Point,
  direct: boolean,
  roads: readonly RoadRow[],
  fits: (at: Heading) => boolean,
) {
  t.planInS -= dt;
  t.reverseS = Math.max(0, t.reverseS - dt);
  if (direct) {
    t.path.length = 0;
    t.planInS = 0;
  } else if (t.planInS <= 0) {
    t.path = routeBetween(roads, t, goal) ?? [];
    t.planInS = REPLAN_S;
  }
  while (t.path.length && range(t, t.path[0]!) < 4.8) t.path.shift();
  const toward = t.path[0] ?? goal;
  const angle = wrap(bearing(t, toward) - t.yaw);
  const gap = Math.max(0, range(t, goal) - (direct ? FOLLOW_M : 3.5));
  const moving = gap > 0 && (direct || !!t.path.length);
  const reverse = t.reverseS > 0;
  // Keep the wheels turned through the last part of the reversing leg.
  const backwards = t.speed < -0.2 || (Math.abs(t.speed) < 0.2 && reverse);
  const desiredSteer = moving ? bound(angle * 1.1, STEER_RAD) * (backwards ? -1 : 1) : 0;
  t.steer += bound(desiredSteer - t.steer, STEER_RAD_S * dt);
  const curve = Math.tan(t.steer) / BASE_M;
  const corner = Math.sqrt(CORNER_MPS2 / Math.max(0.001, Math.abs(curve)));
  const stop = Math.min(Math.sqrt(1.64 * BRAKE_MPS2 * gap), gap * 1.75);
  const desired = moving ? (reverse ? -3.8 : Math.min(TOP_MPS, corner, stop)) : 0;
  const decel = Math.abs(desired) < Math.abs(t.speed) || desired * t.speed < 0;
  const delta = bound(desired - t.speed, (decel ? BRAKE_MPS2 : PULL_MPS2) * dt);
  const speed = t.speed + delta;
  const step = speed * dt;
  const turn = step * curve;
  const yaw = t.yaw + turn;
  const heading = t.yaw + 0.5 * turn;
  const x = t.x - Math.sin(heading) * step;
  const z = t.z - Math.cos(heading) * step;
  const spring = 1 - Math.exp(-dt * 6.4);
  t.braking += (-delta / (Math.max(1e-6, dt) * BRAKE_MPS2) - t.braking) * spring;
  t.lean += (bound(-speed * speed * curve * 0.008, 0.062) - t.lean) * spring;
  if (step !== 0 && !fits({ x, z, yaw })) {
    t.speed = t.vx = t.vz = 0;
    t.blockedS += dt;
    if (t.blockedS > 0.55) {
      t.blockedS = 0;
      t.reverseS = reverse ? 0 : REVERSE_S;
    }
    return;
  }
  t.blockedS = 0;
  t.speed = speed;
  t.vx = -Math.sin(yaw) * speed;
  t.vz = -Math.cos(yaw) * speed;
  t.leftM += step - turn * CARRIER.track;
  t.rightM += step + turn * CARRIER.track;
  t.x = x;
  t.z = z;
  t.yaw = yaw;
}
