// Passers-by cross the streets on the zebras: from the pavement to the kerb, a wait for the green
// man or for the cars to stop, straight over, and on along the pavement of the other side. Pure.
import type { MovingBody } from '../drive/impact-geometry';
import type { Gate, RoadRules } from '../traffic/road-rules';
import { nearestLane } from './pedestrian-guests';
import { samplePath, type SidewalkNetwork, type SidewalkPath } from './pedestrian-network';
import type { SimPed } from './pedestrian-sim';
import { personRoll } from './pedestrian-traits';

/** Waits this far off the carriageway, m. */
const KERB_M = 1.2;
/** The pavement must pass this close to the kerb for a zebra to be of use, m. */
const JOIN_REACH_M = 10;
/** Somebody walking this close to that place may decide to cross, m. */
const NOTICE_M = 3;
/** Farthest a zebra's centre is from where its pavements join it, m. */
const LOOK_M = 22;
const CROSS_SHARE = 0.6;
const SALT = 200;
const MIN_MPS = 1.25;
/** Drivers count a crosser this far beside the carriageway, m. */
const INTENT_MARGIN_M = 2.2;
/** A car is waited for while it could not stop gently: this braking, m/s², and reaction, s. */
const BRAKE_MPS2 = 3;
const REACTION_S = 1.5;
const CAR_SPARE_M = 4;
/** Gives up after this long at the kerb, s. */
const GIVE_UP_S = 60;
const ARRIVED_M = 0.15;

interface Spot {
  x: number;
  z: number;
}

interface Side {
  kerb: Spot;
  join: Spot;
  path: SidewalkPath;
  s: number;
}

export interface CrossingWalk {
  phase: 'kerb' | 'wait' | 'over' | 'off';
  zebra: Gate;
  near: Side;
  far: Side;
  waitedS: number;
  /** Read by the drivers: how far beside the road this one counts, m. */
  margin: number;
}

function side(network: SidewalkNetwork, zebra: Gate, sign: 1 | -1): Side | null {
  const out = sign * (zebra.half + KERB_M);
  const kerb = { x: zebra.x - zebra.hz * out, z: zebra.z + zebra.hx * out };
  const lane = nearestLane(network, kerb.x, kerb.z);
  if (!lane) return null;
  const [x, z] = samplePath(lane.path, lane.s);
  if (Math.hypot(x - kerb.x, z - kerb.z) > JOIN_REACH_M) return null;
  return { kerb, join: { x, z }, path: lane.path, s: lane.s };
}

/** No car is coming that could not stop before the zebra. */
function roadClear(zebra: Gate, vehicles: readonly MovingBody[], dt: number): boolean {
  for (const { from, to } of vehicles) {
    const vx = (to.x - from.x) / dt;
    const vz = (to.z - from.z) / dt;
    const speed = Math.hypot(vx, vz);
    if (speed < 1) continue;
    const dx = zebra.x - to.x;
    const dz = zebra.z - to.z;
    const along = (dx * vx + dz * vz) / speed;
    const beside = Math.abs(dx * vz - dz * vx) / speed;
    const stops = (speed * speed) / (2 * BRAKE_MPS2) + speed * REACTION_S + CAR_SPARE_M;
    if (along > 0 && along < stops && beside < zebra.half + 2) return false;
  }
  return true;
}

export interface CrossingPorts {
  groundAt(x: number, z: number): number;
  turn(ped: SimPed, dt: number): void;
}

export function createCrossingWalks(
  network: SidewalkNetwork,
  rules: RoadRules,
  ports: CrossingPorts,
) {
  const sides = new Map<Gate, [Side, Side] | null>();
  const seen = new WeakMap<SimPed, Gate>();
  const sidesOf = (zebra: Gate): [Side, Side] | null => {
    let found = sides.get(zebra);
    if (found === undefined) {
      const a = side(network, zebra, 1);
      const b = side(network, zebra, -1);
      sides.set(zebra, (found = a && b ? [a, b] : null));
    }
    return found;
  };

  const consider = (ped: SimPed): void => {
    if (ped.mood.company !== 'none' || ped.mood.waitS > 0 || ped.offX !== 0 || ped.offZ !== 0)
      return;
    rules.forNear(ped.x, ped.z, LOOK_M, zebra => {
      if (ped.crossing || zebra.kind !== 'zebra' || seen.get(ped) === zebra) return;
      const both = sidesOf(zebra);
      if (!both) return;
      for (const i of [0, 1] as const) {
        const near = both[i];
        if (Math.hypot(near.join.x - ped.x, near.join.z - ped.z) > NOTICE_M) continue;
        seen.set(ped, zebra);
        if (personRoll(ped.id, SALT + rules.zebras.indexOf(zebra)) >= CROSS_SHARE) return;
        const far = both[1 - i]!;
        ped.crossing = { phase: 'kerb', zebra, near, far, waitedS: 0, margin: 0 };
        return;
      }
    });
  };

  /** Walks towards `to`; true once there. */
  const walk = (ped: SimPed, to: Spot, dt: number): boolean => {
    const dx = to.x - ped.x;
    const dz = to.z - ped.z;
    const far = Math.hypot(dx, dz);
    const step = Math.min(far, Math.max(ped.speed, MIN_MPS) * dt);
    if (far > ARRIVED_M) {
      ped.x += (dx / far) * step;
      ped.z += (dz / far) * step;
      ped.targetYaw = Math.atan2(-dx, -dz);
      ped.distanceWalked += step;
    }
    ped.walking = true;
    return far - step <= ARRIVED_M;
  };

  return {
    /** True while the crossing moves this person instead of the pavement. */
    step(ped: SimPed, dt: number, vehicles: readonly MovingBody[] = []): boolean {
      if (!ped.crossing) consider(ped);
      const at = ped.crossing;
      if (!at) return false;
      const { zebra } = at;
      const green = !zebra.signal || rules.mayWalk(zebra.signal);
      if (at.phase === 'kerb') {
        if (walk(ped, at.near.kerb, dt)) at.phase = 'wait';
      } else if (at.phase === 'wait') {
        ped.walking = false;
        ped.targetYaw = Math.atan2(at.near.kerb.x - zebra.x, at.near.kerb.z - zebra.z);
        at.waitedS += dt;
        at.margin = green ? INTENT_MARGIN_M : 0;
        if (green && roadClear(zebra, vehicles, dt)) at.phase = 'over';
        else if (at.waitedS > GIVE_UP_S) {
          at.far = at.near;
          at.phase = 'off';
        }
      } else if (at.phase === 'over') {
        at.margin = INTENT_MARGIN_M;
        if (walk(ped, at.far.kerb, dt)) at.phase = 'off';
      } else {
        at.margin = 0;
        if (walk(ped, at.far.join, dt)) {
          ped.path = at.far.path;
          ped.s = at.far.s;
          ped.crossing = null;
          // Not straight back over the same zebra.
          seen.set(ped, zebra);
        }
      }
      ports.turn(ped, dt);
      ped.y = ports.groundAt(ped.x, ped.z);
      return true;
    },
  };
}
