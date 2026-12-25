// What a passer-by does when the player picks a fight or takes their car: they stagger, put up
// their fists, fall on their back and get up, hit back or run away. No blood; a child is never hurt:
// and only grown men and women take part; everybody else just runs off. Pure, no Babylon imports.
import type { ClipName, ClipPlace } from './avatars/people-clips';
import type { PeopleCategory } from './avatars/people-variants';
import type { SimPed } from './pedestrian-sim';
import { personRoll } from './pedestrian-traits';

export type DeedKind =
  'stagger' | 'guard' | 'tumble' | 'chase' | 'strike' | 'scold' | 'cower' | 'scene';

export interface Deed {
  kind: DeedKind;
  /** The clip that shows it; null = walks or stands as usual. */
  clip: ClipName | null;
  atS: number;
  lengthS: number;
  /** Times the usual speed of the clip. */
  speed: number;
  /** Speed a blow pushes them with at first, m/s. */
  pushX: number;
  pushZ: number;
  /** The own blow of a `strike` has been dealt. */
  dealt: boolean;
}

export type StrikeResult = 'dodged' | 'staggered' | 'knocked' | 'missed';

export interface Spot {
  x: number;
  z: number;
}

export interface DeedWorld {
  /** The player on foot; null in a car or away. */
  hero: Spot | null;
  /** Where somebody ends up who wants to step to (x, z): walls stop them. */
  reach(x: number, z: number): Spot;
  groundAt(x: number, z: number): number;
  /** Where a clip has the pelvis of this person, m; null while the clips are not loaded. */
  placeIn(ped: SimPed, clip: ClipName, timeS: number): ClipPlace | null;
  /** They hit the player. */
  onBlow(ped: SimPed): void;
}

/** Lengths of the clips as they are baked, s. */
const LENGTH = { hit_head: 1.1, hit_body: 1.2, tumble: 4.6667, punch: 1.15, jab: 0.7, shake_no: 2 };
const FIGHTERS = new Set<PeopleCategory>(['man', 'woman']);
const HITS_TO_FALL = 3;
const PUSH_MPS = { light: 1.6, heavy: 2.4 };
const PUSH_FADES_PER_S = 7;
/** How long somebody hit waits with raised fists for what comes next, s. */
const GUARD_S = 1.1;
/** How many times somebody who fights back strikes. */
const BLOWS = 3;
const BLOW_REST_S = 0.7;
const BLOW_AT_S = { punch: 0.45, jab: 0.27 };
const REACH_M = 1.15;
const BLOW_REACH_M = 1.7;
/** Faster than a walking player (4 m/s is not enough to shake them off at once), slower than a run. */
const CHASE_MPS = 3.8;
const GIVE_UP_M = 12;
const CHASE_LIMIT_S = 8;
export const FLEE_S = 7;
export const FLEE_MPS = 3.6;
const TURN_PER_S = 9;
const SALT = { scold: 71, blow: 72 };

const start = (kind: DeedKind, clip: ClipName | null, lengthS: number, speed = 1): Deed => ({
  kind, clip, atS: 0, lengthS, speed, pushX: 0, pushZ: 0, dealt: false,
}); // prettier-ignore

const yawTo = (from: Spot, to: Spot): number => Math.atan2(from.x - to.x, from.z - to.z);
const turnTo = (ped: SimPed, yaw: number, dt: number): void => {
  const by = Math.atan2(Math.sin(yaw - ped.yaw), Math.cos(yaw - ped.yaw));
  ped.yaw += by * Math.min(1, dt * TURN_PER_S);
};

export const canFight = (category: PeopleCategory): boolean => FIGHTERS.has(category);

/** Leaves everything and runs along the pavement, away from `from`. */
export function flee(ped: SimPed, from: Spot | null): void {
  ped.deed = null;
  ped.hurryS = FLEE_S;
  const { mood } = ped;
  mood.waitS = 0;
  mood.faceYaw = null;
  mood.follows = false;
  mood.company = 'none';
  if (!from) return;
  const away = (ped.x - from.x) * ped.laneX + (ped.z - from.z) * ped.laneZ;
  ped.dir = away >= 0 ? 1 : -1;
}

/** Jumps with the arms thrown up and runs off. */
export function startle(ped: SimPed, from: Spot): void {
  flee(ped, from);
  ped.mood.hopS = 0;
  ped.mood.hopTo = 0;
}

/** The player hits them from `from`; a `heavy` blow throws anybody down. */
export function takeBlow(
  ped: SimPed,
  category: PeopleCategory,
  from: Spot,
  heavy: boolean,
): StrikeResult {
  const { deed } = ped;
  if (ped.knock || deed?.kind === 'tumble' || deed?.kind === 'scene') return 'missed';
  if (!canFight(category)) {
    if (ped.hurryS > 0) return 'missed';
    startle(ped, from);
    return 'dodged';
  }
  ped.hits++;
  ped.hurryS = 0;
  ped.yaw = yawTo(ped, from);
  const falls = heavy || ped.hits >= HITS_TO_FALL;
  const next = falls
    ? start('tumble', 'tumble', LENGTH.tumble, 1.15)
    : ped.hits % 2 === 1
      ? start('stagger', 'hit_head', LENGTH.hit_head, 1.5)
      : start('stagger', 'hit_body', LENGTH.hit_body, 1.5);
  const far = Math.hypot(ped.x - from.x, ped.z - from.z) || 1;
  const push = heavy ? PUSH_MPS.heavy : PUSH_MPS.light;
  next.pushX = ((ped.x - from.x) / far) * push;
  next.pushZ = ((ped.z - from.z) / far) * push;
  ped.deed = next;
  if (falls) ped.hits = 0;
  return falls ? 'knocked' : 'staggered';
}

/** Squats with the head down until somebody says it is over. */
export const cower = (): Deed => start('cower', 'squat', Infinity);
/** The pose of the squat clip that is held, s. */
const COWER_AT_S = 1.2;
export const guard = (): Deed => start('guard', 'guard', GUARD_S);
export function scold(ped: SimPed): Deed {
  const clip = personRoll(ped.id, SALT.scold) < 0.6 ? 'shake_no' : 'facepalm';
  return start('scold', clip, LENGTH.shake_no);
}
/** A scene moves them; it ends when the scene says so. */
export const scene = (): Deed => start('scene', null, Infinity);

/** What comes after a deed that has run its time. */
function follow(ped: SimPed, done: Deed, world: DeedWorld): void {
  const { hero } = world;
  switch (done.kind) {
    case 'stagger':
      ped.deed = guard();
      return;
    case 'tumble': {
      // The clip has carried the body off the spot: the feet follow it.
      const end = world.placeIn(ped, 'tumble', LENGTH.tumble);
      if (end) moveBy(ped, end);
      ped.blows = 0;
      ped.deed = hero && ped.brave ? start('chase', null, Infinity) : scold(ped);
      return;
    }
    case 'guard':
    case 'strike':
      if (done.kind === 'strike') ped.blows++;
      if (hero && ped.brave && ped.blows < BLOWS) ped.deed = start('chase', null, Infinity);
      else if (ped.blows > 0) ped.deed = scold(ped);
      else flee(ped, hero);
      return;
    default:
      ped.blows = 0;
      ped.hits = 0;
      flee(ped, hero);
  }
}

/** Puts the feet where a clip has left the pelvis. */
export function moveBy(ped: SimPed, { x, z, yaw }: ClipPlace): void {
  // Yaw 0 looks to −z, the body of a clip to +z with the left hand at +x.
  const sin = Math.sin(ped.yaw + Math.PI);
  const cos = Math.cos(ped.yaw + Math.PI);
  ped.x += x * cos + z * sin;
  ped.z += z * cos - x * sin;
  ped.yaw += yaw;
}

function chase(ped: SimPed, dt: number, world: DeedWorld): void {
  const { hero } = world;
  const way = hero ? Math.hypot(hero.x - ped.x, hero.z - ped.z) : Infinity;
  if (!hero || way > GIVE_UP_M || ped.deed!.atS > CHASE_LIMIT_S) {
    ped.deed = scold(ped);
    return;
  }
  turnTo(ped, yawTo(ped, hero), dt);
  ped.walking = way > REACH_M;
  if (!ped.walking) {
    if (ped.deed!.atS < BLOW_REST_S && ped.blows > 0) return;
    const clip = personRoll(ped.id, SALT.blow + ped.blows) < 0.5 ? 'punch' : 'jab';
    ped.deed = start('strike', clip, LENGTH[clip]);
    return;
  }
  const step = Math.min(way - REACH_M * 0.9, CHASE_MPS * dt);
  const to = world.reach(
    ped.x + ((hero.x - ped.x) / way) * step,
    ped.z + ((hero.z - ped.z) / way) * step,
  );
  ped.distanceWalked += Math.hypot(to.x - ped.x, to.z - ped.z);
  ped.x = to.x;
  ped.z = to.z;
}

/** One step of somebody who has a deed; afterwards the lane takes over again. */
export function stepDeed(ped: SimPed, dt: number, world: DeedWorld): void {
  const deed = ped.deed!;
  ped.walking = false;
  if (deed.kind === 'scene') return;
  deed.atS += dt * deed.speed;
  if (deed.kind === 'cower') {
    deed.atS = Math.min(deed.atS, COWER_AT_S);
    ped.y = world.groundAt(ped.x, ped.z);
    return;
  }
  if (deed.pushX !== 0 || deed.pushZ !== 0) {
    const to = world.reach(ped.x + deed.pushX * dt, ped.z + deed.pushZ * dt);
    ped.x = to.x;
    ped.z = to.z;
    const left = Math.max(0, 1 - PUSH_FADES_PER_S * dt);
    deed.pushX *= left;
    deed.pushZ *= left;
  }
  if (deed.kind === 'chase') chase(ped, dt, world);
  else if (world.hero && deed.kind !== 'tumble') turnTo(ped, yawTo(ped, world.hero), dt);
  if (deed.kind === 'strike' && !deed.dealt) {
    const { hero } = world;
    if (hero && deed.atS >= BLOW_AT_S[deed.clip as keyof typeof BLOW_AT_S]) {
      deed.dealt = true;
      if (Math.hypot(hero.x - ped.x, hero.z - ped.z) < BLOW_REACH_M) world.onBlow(ped);
    }
  }
  ped.y = world.groundAt(ped.x, ped.z);
  if (ped.deed === deed && deed.atS >= deed.lengthS) follow(ped, deed, world);
}
