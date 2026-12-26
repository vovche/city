// The body of a police officer among the passers-by: police/ says where to, this moves them. Pure.
import type { ClipName } from './avatars/people-clips';
import type { CityCollision } from '../drive/city-collision';
import { nearestLane } from './pedestrian-guests';
import { samplePathAt, type SidewalkNetwork } from './pedestrian-network';
import type { SimPed } from './pedestrian-sim';

const RADIUS_M = 0.3;
const PATROL_MPS = 1.3;
const TURN_PER_S = 9;
/** Faster than this is a run. */
const RUN_FROM_MPS = 2.5;
const REJOIN_M = 0.8;
/** Less than this share of the wanted way for so long means a wall is in the way. */
const STUCK_SHARE = 0.35;
const STUCK_S = 0.35;
const DETOUR_S = 1.2;
const DETOUR_RAD = 1.4;
const TRIES_PER_SIDE = 3;
/** Longest single step against the walls, m. */
const HOP_M = 0.25;
const FLINCH_S = 1.2;

export interface Officer {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  /** Holds a pose of a clip; null ends it. */
  act(clip: ClipName | null, atS: number): void;
  /** Lying after a car has touched them. */
  down(): boolean;
  /** Walks the pavement. */
  patrol(dt: number): void;
  /** One step towards a point, round what is in the way. */
  walkTo(x: number, z: number, mps: number, dt: number): void;
  stand(faceX: number, faceZ: number, dt: number): void;
  /** A scene puts them there, walls or not. */
  place(x: number, z: number, yaw: number): void;
  remove(): void;
}

export interface OfficerWorld {
  network: SidewalkNetwork;
  collision: CityCollision;
  groundAt(x: number, z: number): number;
  remove(id: number): void;
  /** Water: an officer stops at the edge. */
  wet?(x: number, z: number): boolean;
}

/** A blow of the player only makes an officer flinch. */
export function flinch(ped: SimPed): void {
  if (ped.deed?.kind !== 'scene') return;
  ped.deed.clip = 'hit_body';
  ped.deed.atS = 0;
}

export function createOfficer(ped: SimPed, world: OfficerWorld): Officer {
  const sample = { x: 0, z: 0, tx: 0, tz: 0 };
  let stuckS = 0;
  let detourS = 0;
  let side = 1;
  let tries = 0;
  let strayed = false;
  let posed = false;

  const turn = (yaw: number, dt: number): void => {
    const by = Math.atan2(Math.sin(yaw - ped.yaw), Math.cos(yaw - ped.yaw));
    ped.yaw += by * Math.min(1, dt * TURN_PER_S);
  };
  /** Ends the flinch when its time is up; true while it lasts. */
  const flinching = (dt: number): boolean => {
    const { deed } = ped;
    if (deed?.clip === 'hit_body') posed = false;
    if (posed || !deed?.clip) return false;
    deed.atS += dt;
    if (deed.atS >= FLINCH_S) deed.clip = null;
    return true;
  };
  const step = (x: number, z: number, mps: number, dt: number): void => {
    const far = Math.hypot(x - ped.x, z - ped.z);
    const reach = Math.min(far, mps * dt);
    ped.walking = reach > 0.001;
    ped.running = mps > RUN_FROM_MPS;
    if (!ped.walking) return;
    let yaw = Math.atan2(ped.x - x, ped.z - z);
    if (detourS > 0) {
      detourS -= dt;
      yaw += side * DETOUR_RAD;
    }
    // In short hops: a fence is thinner than a long step.
    const hops = Math.ceil(reach / HOP_M);
    let to: { x: number; z: number } = ped;
    for (let i = 0; i < hops; i++)
      to = world.collision.collideCircle(
        to.x - (Math.sin(yaw) * reach) / hops,
        to.z - (Math.cos(yaw) * reach) / hops,
        RADIUS_M,
      );
    if (world.wet?.(to.x, to.z) && !world.wet(ped.x, ped.z)) to = { x: ped.x, z: ped.z };
    const gone = Math.hypot(to.x - ped.x, to.z - ped.z);
    stuckS = gone < reach * STUCK_SHARE ? stuckS + dt : 0;
    if (stuckS > STUCK_S) {
      stuckS = 0;
      // Along the same side for a few longer tries: a fence is long, its gap is at one end.
      if (++tries > TRIES_PER_SIDE) {
        tries = 1;
        side = -side;
      }
      detourS = DETOUR_S * tries;
    }
    ped.distanceWalked += gone;
    ped.x = to.x;
    ped.z = to.z;
    ped.y = world.groundAt(to.x, to.z);
    turn(yaw, dt);
  };

  return {
    id: ped.id,
    get x() {
      return ped.x;
    },
    get y() {
      return ped.y;
    },
    get z() {
      return ped.z;
    },
    get yaw() {
      return ped.yaw;
    },
    act(clip, atS) {
      // A flinch is not cut short.
      if (!ped.deed || (!posed && ped.deed.clip === 'hit_body')) return;
      posed = clip !== null;
      ped.deed.clip = clip;
      ped.deed.atS = atS;
    },
    down: () => ped.knock !== null,
    patrol(dt) {
      if (flinching(dt) || ped.knock) return;
      if (strayed) {
        const lane = nearestLane(world.network, ped.x, ped.z);
        if (lane) {
          ped.path = lane.path;
          ped.s = lane.s;
        }
        strayed = false;
      }
      samplePathAt(ped.path, ped.s, sample);
      if (Math.hypot(sample.x - ped.x, sample.z - ped.z) <= REJOIN_M) {
        ped.s += ped.dir * PATROL_MPS * dt;
        if (ped.s >= ped.path.total - 0.2 || ped.s <= 0.2) ped.dir = ped.dir === 1 ? -1 : 1;
        ped.s = Math.max(0.2, Math.min(ped.path.total - 0.2, ped.s));
        samplePathAt(ped.path, ped.s, sample);
      }
      step(sample.x, sample.z, PATROL_MPS, dt);
    },
    walkTo(x, z, mps, dt) {
      strayed = true;
      if (flinching(dt) || ped.knock) return;
      step(x, z, mps, dt);
    },
    stand(faceX, faceZ, dt) {
      strayed = true;
      ped.walking = false;
      if (flinching(dt) || ped.knock) return;
      turn(Math.atan2(ped.x - faceX, ped.z - faceZ), dt);
    },
    place(x, z, yaw) {
      const gone = Math.hypot(x - ped.x, z - ped.z);
      strayed = true;
      ped.walking = gone > 0.005;
      ped.running = false;
      ped.distanceWalked += Math.min(gone, 1);
      ped.x = x;
      ped.z = z;
      ped.y = world.groundAt(x, z);
      ped.yaw = yaw;
    },
    remove: () => world.remove(ped.id),
  };
}
