// Pure sidewalk pedestrian simulation for Okhtyrka: density by district, spawn
// selection around the viewer, sidewalk path walking, recycling and the small
// stress/perf seam. No Babylon imports; visuals are driven by city-pedestrians.
import { pedestrianContext, cancelMovement } from './pedestrian-context';
import type { Body, Plan } from '../drive/context/sit';
import { roomWord } from '../net/room-time';
import { streetWalkers, type StreetWalkers } from './street-walkers';
import { pavementLinks, streetDestinations } from './pedestrian-route';
import { pavementSpacing } from './pedestrian-spacing';
import { townNpc, joinErrand } from './pedestrian-errand';
import { loadOf } from './avatars/body-load';
import type { CityCollision } from '../drive/city-collision';
import { hitsPerson, type MovingBody } from '../drive/impact-geometry';
import { PEOPLE_VARIANTS, type PeopleCategory } from './avatars/people-variants';
import type { NpcLook } from './avatars/people-looks';
import { OVERHEAD_M } from '../traffic/bridge-height';
import { hashBodyId } from './pedestrian-traits';
import {
  buildSidewalkNetwork,
  densityNear,
  isSidewalkPoint,
  MAX_PEDESTRIANS,
  PEDESTRIAN_HEIGHT_SCALE,
  PEDESTRIAN_SOLE_LIFT_M,
  pedestrianGroundY,
  samplePathAt,
  targetPedestrianCount,
  type GroundWalkability,
  type PedestrianSurface,
  type SidewalkCandidate,
  type SidewalkPath,
} from './pedestrian-network';
import {
  crowdAtHour,
  isMinor,
  mayLeaveUnseen,
  minorMayAppear,
  type CrowdHour,
} from './pedestrian-hours';
import {
  CAR_NOTICE_RANGE_M,
  CHAT_M,
  companyOf,
  createMood,
  friendOf,
  interrupt,
  pauseAtEnd,
  startAlone,
  stepMood,
  talkTogether,
  walkTogether,
  type Mood,
} from './pedestrian-behaviour';
import {
  moveBy,
  FLEE_MPS,
  scene,
  startle,
  stepDeed,
  takeBlow,
  type Deed,
  type DeedWorld,
  type Spot,
  type StrikeResult,
} from './pedestrian-deeds';
import { createGuest, driverKey, nearestLane, type Guest } from './pedestrian-guests';
import { standAt, stepKept, talkAcross } from './pedestrian-stands';
import { panicStep } from './pedestrian-panic';
import { createOfficer, flinch, type Officer } from './pedestrian-officers';
import { calm, resist } from './pedestrian-resistance';
import { alarm, layDown } from './pedestrian-casualty';
import { createRecovery } from './pedestrian-recovery';
import {
  besideCar,
  createPedestrianSweeps,
  detectKnockdown,
  type Knockdown,
} from './pedestrian-impact';
import { RUN_OVER_S, runOver } from '../drive/run-over';
import {
  buildForcedSidewalkPool,
  pickSidewalkSpawn,
  spawnCandidates,
  type SpawnPlacement,
} from './pedestrian-spawn';
import type { RoadRules } from '../traffic/road-rules';
import { createCrossingWalks, type CrossingWalk } from './pedestrian-crossing';

const REFRESH_INTERVAL_S = 0.6;
/** Seeds spent by a refresh that finds no place, which keeps later crowds the same. */
const SEEDS_PER_FAILURE = 3;
const RECYCLE_MOVE_M = 24;
const DESPAWN_RADIUS_M = 120;
const BEHIND_RECYCLE_DIST_M = 46;
const TURN_DAMPING = 7;
/** Rows of the crowd renderer less some for dogs. */
const MAX_FORCED = 100;
/** Radius of somebody whom a deed moves off the pavement, m. */
const DEED_RADIUS_M = 0.3;
const COLLISION_EVERY_S = 0.45;
const HELD_S = 1.5;
/** Somebody left behind hurries after their friend, times the usual speed. */
const CATCH_UP = 1.6;
const SPEED_BY_CATEGORY: Record<string, [number, number]> = {
  girl: [1.0, 1.45],
  boy: [1.05, 1.55],
  teenGirl: [1.1, 1.45],
  teenBoy: [1.15, 1.55],
  woman: [1.05, 1.4],
  man: [1.1, 1.5],
  oldWoman: [0.65, 0.9],
  oldMan: [0.65, 0.95],
};

export interface SimPed extends Body {
  movement?: Plan;
  restTried?: boolean;
  id: number;
  key: number;
  variantId: number;
  look: NpcLook;
  path: SidewalkPath;
  s: number;
  dir: 1 | -1;
  speed: number;
  pace?: number;
  running: boolean;
  distanceWalked: number;
  timeOffset: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  targetYaw: number;
  collisionTimer: number;
  knock: Knockdown | null;
  immuneS: number;
  /** Unit tangent of the lane at `s`. */
  laneX: number;
  laneZ: number;
  /** Took a step in the last update. */
  walking: boolean;
  mood: Mood;
  /** What the player has made them do; null = their own way. */
  deed: Deed | null;
  /** Away from the lane after a deed, m; they walk it off. */
  offX: number;
  offZ: number;
  /** Runs away for this long, s. */
  hurryS: number;
  /** Has run and may stand beside the paving. */
  strayed: boolean;
  /** Blows taken in a row, and dealt. */
  hits: number;
  blows: number;
  /** Came out of a car and does not count among the passers-by. */
  npc?: import('./pedestrian-errand').TownNpc;
  guest: boolean;
  /** Belongs to a place that sends them away itself, see pedestrian-stands.ts. */
  kept?: boolean;
  /** Keeps to one spot until disturbed. */
  stands?: boolean;
  /** Stops of a stroll so far, and the distance walked at the next one, m. */
  stops?: { count: number; nextM: number };
  /** Preserve a driver's face and clothes across the handover at the door. */
  driverSeed?: number;
  transitDriver?: boolean;
  /** Uniform and police interactions; only officers under orders wait for commands. */
  officer: boolean;
  /** An officer in the white of an ambulance. */
  medic?: boolean;
  inspector?: boolean;
  soldier?: boolean;
  /** Stands up to the player, see pedestrian-resistance.ts. */
  brave: boolean;
  /** On the way over a zebra. */
  crossing?: CrossingWalk | null;
}

export interface Kept {
  lane: SidewalkPath;
  at: Spot;
  yaw?: number;
  category: PeopleCategory;
  partner?: number;
}

export interface PedestrianSimInfo {
  density: number;
  target: number;
  forced: number | null;
}

export interface PedestrianSim {
  street: StreetWalkers;
  update(
    dt: number,
    viewerX: number,
    viewerZ: number,
    viewerYaw: number,
    vehicles?: readonly MovingBody[],
    /** Footprint of the stationary player car: nobody walks or stands up into it. */
    stoppedCar?: MovingBody | null,
  ): void;
  /** Off the carriageway, optionally requiring a paved walking surface. */
  walkingSpace(x: number, z: number, pavement: boolean): boolean;
  values(): IterableIterator<SimPed>;
  get(id: number): SimPed | undefined;
  count(): number;
  info(): PedestrianSimInfo;
  /** Fewer people late, see pedestrian-hours.ts. Those in view stay until unseen. */
  setHour(hour: CrowdHour): void;
  force(count: number | null): void;
  /** The player on foot, whom fighters look for. */
  setHero(at: Spot | null): void;
  /** The player hits somebody, see pedestrian-deeds.ts. */
  strike(id: number, from: Spot, heavy: boolean): StrikeResult;
  /** A driver at (x, z) for a scene; null where nobody could ever walk away. */
  /** The player says boo. */
  scare(id: number, from: Spot): void;
  addDriver(
    seed: number,
    x: number,
    z: number,
    role?: 'patrol' | 'bus',
    npc?: import('../traffic/npc-trip').TownNpc | undefined,
  ): Guest | null;
  /**
   * Somebody whom a place keeps on a lane of its own: stands at `at`, turned to `yaw` and talking to
   * `partner`, or without a `yaw` strolls along the lane. They stay until `sendAway`.
   */
  keep(who: Kept): number;
  sendAway(id: number): void;
  /** A police officer on the pavement nearest to (x, z). */
  addOfficer(
    seed: number,
    x: number,
    z: number,
    role?: 'medic' | 'inspector' | 'soldier',
  ): Officer | null;
  /** Shooting at `at`: people round it panic; null when it is over. */
  panic(at: Spot | null): void;
  /** Who lies beaten. */
  casualties(): SimPed[];
  /** Moves a casualty on a stretcher, head towards (dirX, dirZ). */
  carry(id: number, x: number, y: number, z: number, dirX: number, dirZ: number): void;
  take(id: number): void;
  /** Everybody who fights the player gives up. */
  calm(): void;
  dispose(): void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function angleStep(from: number, to: number, alpha: number): number {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return from + delta * alpha;
}

export function createPedestrianSim(
  collision: CityCollision,
  surface: PedestrianSurface,
  isWalkableGround?: GroundWalkability,
  surfaceYAt?: (x: number, z: number, limit?: number) => number | null,
  /** People in a dense district; fewer elsewhere. */
  mostPeople: () => number = () => MAX_PEDESTRIANS,
  deeds: Partial<Pick<DeedWorld, 'placeIn' | 'onBlow'>> & {
    roomSeed?: number | undefined;
    following?: (() => boolean) | undefined;
    /** The car driven by the local player knocked somebody down. */
    onKnock?(ped: SimPed): void;
    wet?(x: number, z: number): boolean;
    /** Zebras and lights to cross the streets by; without them nobody crosses. */
    rules?: RoadRules;
  } = {},
): PedestrianSim {
  const network = buildSidewalkNetwork(surface);
  const peds = new Map<number, SimPed>();
  const continuation = pavementLinks(network.paths);
  const destinations = streetDestinations(collision);
  const spacing = pavementSpacing();
  const viewer = { x: 0, z: 0, yaw: 0, speed: 0 };
  const sampleScratch = { x: 0, z: 0, tx: 0, tz: 0 };
  const stepFrom = { x: 0, y: 0, z: 0 };
  const groundAt = (x: number, z: number, from = Infinity): number => {
    const surfaceY = surfaceYAt?.(x, z, from + OVERHEAD_M);
    if (surfaceY !== null && surfaceY !== undefined) {
      return surfaceY + PEDESTRIAN_SOLE_LIFT_M;
    }
    return pedestrianGroundY(collision.walkHeight.bind(collision), x, z);
  };
  const shared = deeds.roomSeed !== undefined;
  let nextId = 1;
  let guestId = 0x40000000;
  let nextSeed = shared ? (roomWord(deeds.roomSeed!, 5) % 1000000) + 1 : 1;
  let disposed = false;
  let refreshTimer = 0;
  let anchorX = NaN;
  let anchorZ = NaN;
  let density = 0;
  let target = 0;
  let forced: number | null = null;
  let hour: CrowdHour = 'day';
  let forcedSlot = 0;
  let forcedPool: SpawnPlacement[] | null = null;
  const isValidAt = (x: number, z: number): boolean =>
    isSidewalkPoint(network, x, z, isWalkableGround);

  const pickKey = (pedId: number, attempt: number, category?: PeopleCategory): number => {
    const minors = minorMayAppear(pedId, hour);
    const wanted = category && !minors && isMinor(category) ? 'woman' : category;
    const ofKind = (key: number): boolean => {
      const own = PEOPLE_VARIANTS[Math.floor(key / 2)]!.category;
      return wanted ? own === wanted : minors || !isMinor(own);
    };
    const fits = (key: number): boolean => !used.has(key) && ofKind(key);
    const total = PEOPLE_VARIANTS.length * 2;
    const used = new Set<number>();
    for (const other of peds.values()) used.add(other.key);
    let key = hashBodyId(`ped-${pedId}-${attempt}`) % total;
    for (let i = 0; i < total && !fits(key); i++) key = (key + 1) % total;
    // Every look of that kind is out already: two alike rather than a child for an officer.
    for (let i = 0; i < total && !ofKind(key); i++) key = (key + 1) % total;
    return key;
  };

  const makePed = (
    seed: number,
    rng: () => number,
    path: SidewalkPath,
    s: number,
    dir: 1 | -1,
    x: number,
    z: number,
    tx: number,
    tz: number,
    forcedPed: boolean,
    category?: PeopleCategory,
    restored?: { id: number; key?: number },
  ): SimPed => {
    const id = restored?.id ?? nextId++;
    const key = restored?.key ?? pickKey(id, seed, category);
    const variantId = Math.floor(key / 2);
    const look: NpcLook = key % 2 === 1 ? 'b' : 'a';
    const variant = PEOPLE_VARIANTS[variantId]!;
    const range = SPEED_BY_CATEGORY[variant.category] ?? [1.0, 1.4];
    const canJog = !forcedPed && !variant.category.startsWith('old');
    const running = canJog && rng() < 0.14;
    const speed = forcedPed
      ? 0.7 + rng() * 0.4
      : running
        ? 2.4 + rng() * 0.8
        : range[0]! + rng() * (range[1]! - range[0]!);
    const npc = townNpc(id, variant.category, running);
    const ped: SimPed = {
      npc,
      id,
      key,
      variantId,
      look,
      path,
      s,
      dir,
      speed: speed * (loadOf(variant)?.pace ?? 1),
      running,
      distanceWalked: rng() * 60,
      timeOffset: rng() * 4,
      x,
      z,
      y: 0,
      yaw: Math.atan2(-tx * dir, -tz * dir),
      targetYaw: 0,
      collisionTimer: 0.2 + (id % 7) * 0.07,
      knock: null,
      immuneS: 0,
      laneX: tx,
      laneZ: tz,
      walking: true,
      mood: { ...createMood(), plan: npc.plan },
      deed: null,
      offX: 0,
      offZ: 0,
      hurryS: 0,
      strayed: false,
      hits: 0,
      blows: 0,
      guest: false,
      officer: false,
      brave: false,
    };
    ped.targetYaw = ped.yaw;
    ped.y = groundAt(x, z);
    peds.set(id, ped);
    return ped;
  };

  /** Brings a friend to somebody who just appeared; they stand on the same checked place. */
  const addCompany = (first: SimPed, seed: number, placement: SpawnPlacement): void => {
    const { path, s, dir, x, z, tx, tz } = placement;
    const laneYaw = Math.atan2(-tx, -tz);
    const company = peds.size < target ? companyOf(first.id, first.running) : 'none';
    if (company === 'none') {
      startAlone(first.id, first.mood, laneYaw, first.running);
      return;
    }
    const talk = company === 'chat';
    const category = friendOf(first.id, PEOPLE_VARIANTS[first.variantId]!.category);
    const friend = makePed(
      seed,
      mulberry32(first.id * 7919),
      path,
      talk && s + CHAT_M < path.total ? s + CHAT_M : s,
      dir,
      x,
      z,
      tx,
      tz,
      true,
      category,
    );
    if (first.mood.plan && friend.mood.plan)
      joinErrand(first.mood.plan, friend.mood.plan, categoryOf(first), categoryOf(friend), talk);
    if (talk) {
      talkTogether(first, friend, laneYaw);
      friend.dir = dir === 1 ? -1 : 1;
    } else {
      walkTogether(first, friend);
      first.speed = friend.speed = Math.min(first.speed, friend.speed);
    }
  };

  /** `candidates` are ignored for forced pedestrians. */
  const spawnPed = (
    seed: number,
    forcedPed: boolean,
    candidates: readonly SidewalkCandidate[],
  ): boolean => {
    const rng = mulberry32(seed * 2654435761);
    const existing = [...peds.values()];
    let placement: SpawnPlacement;
    if (forcedPed) {
      if (!forcedPool) {
        forcedPool = buildForcedSidewalkPool(network, viewer, isWalkableGround);
      }
      let picked: SpawnPlacement | null = null;
      while (forcedSlot < forcedPool.length) {
        const next = forcedPool[forcedSlot++]!;
        if (!collision.isClear(next.x, next.z, 0.3)) continue;
        if (!isValidAt(next.x, next.z)) continue;
        picked = next;
        break;
      }
      if (!picked) return false;
      placement = picked;
    } else {
      const chosen = pickSidewalkSpawn(
        collision,
        network,
        existing,
        viewer.x,
        viewer.z,
        viewer.yaw,
        rng,
        isWalkableGround,
        candidates,
      );
      if (!chosen) return false;
      placement = chosen;
    }
    const first = makePed(
      seed,
      rng,
      placement.path,
      placement.s,
      placement.dir,
      placement.x,
      placement.z,
      placement.tx,
      placement.tz,
      placement.forced,
    );
    addCompany(first, seed, placement);
    return true;
  };

  const removePed = (id: number) => {
    const ped = peds.get(id);
    if (ped?.movement) cancelMovement(ped);
    peds.delete(id);
  };
  const clearAll = (): void => {
    for (const ped of peds.values()) if (ped.movement) cancelMovement(ped);
    peds.clear();
  };

  const refresh = (px: number, pz: number, yaw: number): void => {
    viewer.x = px;
    viewer.z = pz;
    viewer.yaw = yaw;
    const hasAnchor = Number.isFinite(anchorX);
    const recycle = !hasAnchor || Math.hypot(px - anchorX, pz - anchorZ) >= RECYCLE_MOVE_M;
    anchorX = px;
    anchorZ = pz;
    if (recycle && !hasAnchor) {
      forcedPool = null;
      forcedSlot = 0;
    }
    density = densityNear(network, px, pz);
    target = forced ?? crowdAtHour(targetPedestrianCount(density, mostPeople()), hour);
    const unseen = (ped: SimPed): boolean => mayLeaveUnseen(ped.x - px, ped.z - pz, yaw);
    // Children go home at night, once nobody is looking.
    if (hour === 'night' && forced === null) {
      for (const ped of [...peds.values()]) {
        const out = !ped.guest && !ped.knock && isMinor(PEOPLE_VARIANTS[ped.variantId]!.category);
        if (out && unseen(ped)) removePed(ped.id);
      }
    }
    if (recycle) {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      for (const ped of [...peds.values()]) {
        const dx = ped.x - px;
        const dz = ped.z - pz;
        const dist = Math.hypot(dx, dz);
        const behind = (dx * fx + dz * fz) / (dist || 1) < -0.1;
        if (underOrders(ped) || ped.knock?.held || ped.kept) continue;
        if (dist > DESPAWN_RADIUS_M || (behind && dist > BEHIND_RECYCLE_DIST_M)) {
          removePed(ped.id);
        }
      }
    }
    let guests = 0;
    for (const ped of peds.values()) if (ped.guest) guests++;
    while (peds.size - guests > target) {
      let farthest: SimPed | null = null;
      let farDist = -1;
      for (const ped of peds.values()) {
        if (ped.guest || !unseen(ped)) continue;
        const dist = Math.hypot(ped.x - px, ped.z - pz);
        if (dist > farDist) {
          farDist = dist;
          farthest = ped;
        }
      }
      if (!farthest) break;
      removePed(farthest.id);
    }
    if (peds.size - guests >= target) return;
    const candidates = forced === null ? spawnCandidates(network, px, pz) : [];
    while (peds.size - guests < target) {
      if (spawnPed(nextSeed, forced !== null, candidates)) {
        nextSeed++;
        continue;
      }
      // A refusal holds for every seed: nobody moves and no ground changes within a refresh.
      nextSeed += SEEDS_PER_FAILURE;
      break;
    }
  };

  const groundDeeds: DeedWorld = {
    hero: null,
    reach: (x, z) => collision.collideCircle(x, z, DEED_RADIUS_M),
    groundAt,
    placeIn: deeds.placeIn ?? (() => null),
    onBlow: deeds.onBlow ?? (() => {}),
  };

  let shootingAt: Spot | null = null;

  /** The car of the player while it stands. */
  let playerCar: MovingBody | null = null;
  const heldS = new WeakMap<SimPed, number>();
  const rejoin = (ped: SimPed): void => {
    const lane = nearestLane(ped.kept ? { paths: [ped.path] } : network, ped.x, ped.z);
    if (!lane) return;
    ped.path = lane.path;
    ped.s = lane.s;
    ped.mood.follows = false;
    leaveLane(ped);
  };
  const context = pedestrianContext(
    { city: collision, floor: groundAt, wet: deeds.wet ?? (() => false) },
    DEED_RADIUS_M,
    rejoin,
  );
  /** Comes back to the lane from where a deed has left them; `ped` stands at its place there. */
  const walkOff = (ped: SimPed, dt: number): void => {
    const laneX = ped.x;
    const laneZ = ped.z;
    const far = Math.hypot(ped.offX, ped.offZ);
    const reach = ped.walking ? Math.min(far, dt * (ped.hurryS > 0 ? FLEE_MPS : ped.speed)) : 0;
    const left = far > 0 ? 1 - reach / far : 0;
    const wayX = ped.offX * (left - 1) + ped.laneX * ped.dir * 1e-3;
    const wayZ = ped.offZ * (left - 1) + ped.laneZ * ped.dir * 1e-3;
    let to: Spot = collision.collideCircle(
      laneX + ped.offX * left,
      laneZ + ped.offZ * left,
      DEED_RADIUS_M,
    );
    // Held by a fence or a wall for long: they take up the lane on this side of it.
    const short = Math.hypot(to.x - laneX - ped.offX * left, to.z - laneZ - ped.offZ * left);
    const held = short > reach / 2 && reach > 0 ? (heldS.get(ped) ?? 0) + dt : 0;
    heldS.set(ped, held);
    if (held > HELD_S) {
      heldS.delete(ped);
      rejoin(ped);
      return;
    }
    if (playerCar) to = besideCar(playerCar, to, dt);
    ped.offX = left === 0 ? 0 : to.x - laneX;
    ped.offZ = left === 0 ? 0 : to.z - laneZ;
    ped.x = laneX + ped.offX;
    ped.z = laneZ + ped.offZ;
    if (ped.walking) ped.targetYaw = Math.atan2(-wayX, -wayZ);
    ped.yaw = angleStep(ped.yaw, ped.targetYaw, Math.min(1, dt * TURN_DAMPING));
    ped.y = groundAt(ped.x, ped.z, ped.y);
  };

  /** Notes how far from their lane somebody stands whom a deed has moved. */
  const leaveLane = (ped: SimPed): void => {
    samplePathAt(ped.path, ped.s, sampleScratch);
    const { x, z, tx, tz } = sampleScratch;
    ped.offX = ped.x - (x - tz * ped.mood.sideM);
    ped.offZ = ped.z - (z + tx * ped.mood.sideM);
  };

  /** Puts them on their lane, beside its middle by what `mood` says, and turns them. */
  const settle = (ped: SimPed, dt: number): void => {
    samplePathAt(ped.path, ped.s, sampleScratch);
    const { x, z, tx, tz } = sampleScratch;
    ped.laneX = tx;
    ped.laneZ = tz;
    const side = ped.mood.sideM;
    if (
      side !== 0 &&
      (!isSidewalkPoint(network, x - tz * side, z + tx * side, isWalkableGround) ||
        !collision.isClear(x - tz * side, z + tx * side, 0.29))
    ) {
      // A car may startle a walker but must not put them inside a wall or onto the road.
      ped.mood.shiftM = ped.mood.passM = 0;
      ped.mood.sideM = 0;
      ped.mood.hopS = Infinity;
    }
    ped.x = x - tz * ped.mood.sideM;
    ped.z = z + tx * ped.mood.sideM;
    if (ped.offX !== 0 || ped.offZ !== 0) {
      walkOff(ped, dt);
      return;
    }
    const standing = ped.mood.waitS > 0 ? ped.mood.faceYaw : null;
    ped.targetYaw = standing ?? Math.atan2(-tx * ped.dir, -tz * ped.dir);
    ped.yaw = angleStep(ped.yaw, ped.targetYaw, Math.min(1, dt * TURN_DAMPING));
    ped.y = groundAt(ped.x, ped.z, ped.y);
  };

  /** Keeps beside the person they came with. */
  const follow = (ped: SimPed, leader: SimPed, dt: number): void => {
    const reach = leader.speed * CATCH_UP * dt;
    const step = Math.max(-reach, Math.min(reach, leader.s - ped.s));
    ped.s += step;
    ped.dir = leader.dir;
    ped.mood.waitS = leader.mood.waitS;
    ped.walking = Math.abs(step) > 0.05 * reach;
    ped.distanceWalked += Math.abs(step);
    settle(ped, dt);
  };

  /** A fence across the lane: they turn back like at its end, running or not. */
  const fenceAhead = (ped: SimPed, nextS: number): boolean => {
    if (ped.offX !== 0 || ped.offZ !== 0) return false;
    samplePathAt(ped.path, nextS, sampleScratch);
    const { x, z, tx, tz } = sampleScratch;
    const side = ped.mood.sideM;
    // Optional: the tests walk people through a town of walls only.
    const { fenced } = collision;
    return (
      !!fenced?.(x - tz * side, z + tx * side, DEED_RADIUS_M) &&
      !fenced(ped.x, ped.z, DEED_RADIUS_M)
    );
  };

  const updatePed = (ped: SimPed, dt: number): void => {
    const { path, mood } = ped;
    const partner = peds.get(mood.partner);
    if (mood.follows) {
      if (partner && !partner.knock && partner.path === path) {
        follow(ped, partner, dt);
        return;
      }
      if (!partner) mood.follows = false;
    }
    ped.walking = mood.waitS <= 0;
    if (!ped.walking) {
      ped.pace = 0;
      settle(ped, dt);
      return;
    }
    ped.hurryS = Math.max(0, ped.hurryS - dt);
    ped.strayed ||= ped.hurryS > 0;
    const remaining = destinations.distance(ped);
    if (remaining === 0) {
      ped.walking = false;
      ped.pace = 0;
      settle(ped, dt);
      return;
    }
    // Who walks back to the lane looks there and not along it.
    const away = ped.offX !== 0 || ped.offZ !== 0;
    const forward = away
      ? 1
      : -(Math.sin(ped.yaw) * ped.laneX + Math.cos(ped.yaw) * ped.laneZ) * ped.dir;
    const wanted = Math.min(1, Math.max(0, forward * 1.25), Math.sqrt(remaining));
    ped.pace = Math.min(wanted, (ped.pace ?? 1) + dt * 2.5);
    const speed = ped.hurryS > 0 ? FLEE_MPS : ped.speed * ped.pace;
    ped.walking = speed > 0.02;
    const nextS = ped.s + ped.dir * speed * dt;
    const atEnd = ped.dir > 0 ? nextS >= path.total - 0.2 : nextS <= 0.2;
    let blockAhead = atEnd;
    if (!blockAhead) {
      samplePathAt(path, nextS, sampleScratch);
      // Who runs away does not look for the paving, and who has left it so may walk back.
      // The map of the ground is coarse; a lane somebody is kept on has been looked at closely.
      if (!ped.kept && ped.hurryS === 0 && !isValidAt(sampleScratch.x, sampleScratch.z)) {
        samplePathAt(path, ped.s, sampleScratch);
        blockAhead = !ped.strayed || isValidAt(sampleScratch.x, sampleScratch.z);
        if (blockAhead) ped.strayed = false;
      }
    }
    if (!blockAhead && fenceAhead(ped, nextS)) {
      if ((ped.running || ped.hurryS > 0) && !ped.guest && context.cross(ped, speed)) return;
      blockAhead = true;
    }
    if (blockAhead) {
      const link =
        atEnd &&
        !ped.kept &&
        !ped.hurryS &&
        !ped.offX &&
        !ped.offZ &&
        continuation(ped, (x, z) => isValidAt(x, z) && collision.isClear(x, z, DEED_RADIUS_M));
      if (link) {
        ped.path = link.path;
        ped.dir = link.dir;
        ped.s = link.dir === 1 ? 0.2 : link.path.total - 0.2;
        if (partner?.mood.follows && partner.path === path) {
          partner.path = ped.path;
          partner.dir = ped.dir;
          partner.s = ped.s;
        }
      } else {
        if (!ped.hurryS) {
          pauseAtEnd(ped.id, mood);
          mood.faceYaw = ped.yaw;
          ped.walking = false;
          ped.pace = 0;
        }
        ped.dir = ped.dir === 1 ? -1 : 1;
      }
    } else {
      ped.s = nextS;
      ped.distanceWalked += speed * dt;
    }
    settle(ped, dt);
    ped.collisionTimer -= dt;
    if (ped.collisionTimer <= 0) {
      ped.collisionTimer = COLLISION_EVERY_S + (ped.id % 5) * 0.05;
      if (!collision.isClear(ped.x, ped.z, 0.35)) {
        ped.dir = ped.dir === 1 ? -1 : 1;
        ped.targetYaw += Math.PI;
      }
    }
  };

  const crossings =
    deeds.rules &&
    createCrossingWalks(network, deeds.rules, {
      groundAt,
      turn(ped, dt) {
        ped.yaw = angleStep(ped.yaw, ped.targetYaw, Math.min(1, dt * TURN_DAMPING));
      },
    });

  const categoryOf = (ped: SimPed): PeopleCategory => PEOPLE_VARIANTS[ped.variantId]!.category;

  // A uniformed traffic driver is on their own once the entry scene lets go.
  // Scripted officers, including a driver handed over for arrest, wait for orders.
  function underOrders(ped: SimPed): boolean {
    return ped.officer && (ped.driverSeed === undefined || ped.deed?.kind === 'scene');
  }

  const heightOf = (ped: SimPed): number =>
    PEOPLE_VARIANTS[ped.variantId]!.heightM * PEDESTRIAN_HEIGHT_SCALE;

  /** Walks one step, but turns back rather than entering (or going deeper into) the car. */
  const walkAround = (ped: SimPed, dt: number, car: MovingBody | null): void => {
    const { path, s, dir, x, y, z, distanceWalked } = ped;
    updatePed(ped, dt);
    if (!car || !hitsPerson(car, ped, ped, undefined, heightOf(ped))) return;
    const from = { x, y, z };
    const inside = hitsPerson(car, from, from, undefined, heightOf(ped));
    const fromCentre = Math.hypot(x - car.to.x, z - car.to.z);
    if (inside && Math.hypot(ped.x - car.to.x, ped.z - car.to.z) >= fromCentre) return;
    Object.assign(ped, { path, s, x, y, z, distanceWalked });
    ped.dir = dir === 1 ? -1 : 1;
  };

  const prepareSweeps = createPedestrianSweeps(CAR_NOTICE_RANGE_M);
  const stayDown = createRecovery({ collision, groundAt, isValidAt, heightOf });

  /** `stayDown`, and the feet follow the clip once somebody is up again. */
  const standUp = (ped: SimPed, dt: number, car: MovingBody | null): boolean => {
    const knock = ped.knock;
    const down = stayDown(ped, dt, car);
    if (knock && !ped.knock) {
      const hit = runOver(ped.yaw, knock.dirX, knock.dirZ);
      const end = groundDeeds.placeIn(ped, hit.clip, RUN_OVER_S);
      if (end) {
        ped.yaw = hit.yaw;
        moveBy(ped, end);
        if (!underOrders(ped)) leaveLane(ped);
      }
    }
    return down;
  };

  const street = streetWalkers(
    peds,
    network,
    crossings,
    (id, key, path) => {
      nextId = Math.max(nextId, id + 1);
      return makePed(id, mulberry32(id), path, 0, 1, 0, 0, 0, 1, true, undefined, { id, key });
    },
    groundAt,
  );
  return {
    street,
    update(dt, viewerX, viewerZ, viewerYaw, vehicles, stoppedCar = null): void {
      playerCar = stoppedCar;
      const crossingTraffic = stoppedCar ? [...(vehicles ?? []), stoppedCar] : vehicles;
      if (disposed) return;
      const step = Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0));
      if (step > 0) viewer.speed = Math.hypot(viewerX - viewer.x, viewerZ - viewer.z) / step;
      viewer.x = viewerX;
      viewer.z = viewerZ;
      viewer.yaw = viewerYaw;
      refreshTimer -= step;
      const movedFromAnchor =
        !Number.isFinite(anchorX) ||
        Math.hypot(viewerX - anchorX, viewerZ - anchorZ) >= RECYCLE_MOVE_M;
      if ((refreshTimer <= 0 || movedFromAnchor) && !deeds.following?.()) {
        refreshTimer = REFRESH_INTERVAL_S;
        refresh(viewerX, viewerZ, shared ? 0 : viewerYaw);
      }
      context.begin();
      destinations.begin();
      spacing(peds, step, viewerX, viewerZ);
      const sweepsAt =
        step > 0 && peds.size && vehicles?.length ? prepareSweeps(vehicles) : undefined;
      for (const ped of peds.values()) {
        const fromPath = ped.path;
        const fromS = ped.s;
        const fromDistance = ped.distanceWalked;
        const scripted = underOrders(ped);
        if (ped.kept) stepKept(ped, peds.get(ped.mood.partner));
        stepFrom.x = ped.x;
        stepFrom.y = ped.y;
        stepFrom.z = ped.z;
        if (step > 0 && !scripted && !ped.knock) {
          if (panicStep(ped, categoryOf(ped), shootingAt)) leaveLane(ped);
        }
        if (ped.movement && (ped.knock || ped.deed || scripted)) {
          cancelMovement(ped);
          leaveLane(ped);
        }
        // Whatever happens to somebody on a zebra ends the crossing.
        if (ped.crossing && (scripted || ped.knock || ped.deed || ped.hurryS > 0)) {
          ped.crossing = null;
          rejoin(ped);
        }
        // A paused step changes nothing.
        if (step > 0 && scripted) {
          standUp(ped, step, stoppedCar);
        } else if (step > 0 && ped.deed) {
          stepDeed(ped, step, groundDeeds);
          if (!ped.deed) leaveLane(ped);
        } else if (step > 0 && !standUp(ped, step, stoppedCar)) {
          if (
            ped.movement ||
            !(ped.hurryS <= 0 && !ped.kept && crossings?.step(ped, step, crossingTraffic))
          ) {
            stepMood(ped, peds.get(ped.mood.partner), step, viewer, sweepsAt?.(ped.z));
            if (!context.advance(ped, step)) walkAround(ped, step, stoppedCar);
          }
        }
        // A paused step carries no motion, so it cannot knock anyone down.
        if (sweepsAt && (scripted || ped.deed?.kind !== 'scene')) {
          const category = categoryOf(ped);
          const hitter = detectKnockdown(
            ped,
            stepFrom,
            ped,
            heightOf(ped),
            sweepsAt(ped.z),
            category === 'boy' || category === 'girl',
          );
          if (hitter?.localDriver) deeds.onKnock?.(ped);
          if (ped.knock && !scripted) {
            if (ped.movement) cancelMovement(ped);
            interrupt(ped.mood);
            if (ped.deed) leaveLane(ped);
            ped.deed = null;
          }
        }
        if (step <= 0 || ped.knock || ped.deed?.kind === 'scene') continue;
        const contact = collision.collideVehicles?.(ped.x, ped.y, ped.z, DEED_RADIUS_M);
        if (!contact?.hit) continue;
        if (ped.movement) cancelMovement(ped);
        // Regular walkers turn back if their lane runs into a car. Crossing and scripted
        // movement retain their target, but may only advance as far as the body permits.
        const inside = collision.collideVehicles(
          stepFrom.x,
          stepFrom.y,
          stepFrom.z,
          DEED_RADIUS_M,
        ).hit;
        if (!inside && !scripted && !ped.crossing && !ped.deed && !ped.offX && !ped.offZ) {
          Object.assign(ped, stepFrom, { path: fromPath, s: fromS, distanceWalked: fromDistance });
          ped.dir = ped.dir === 1 ? -1 : 1;
          ped.mood.follows = false;
        } else {
          Object.assign(ped, {
            x: contact.x,
            z: contact.z,
            y: groundAt(contact.x, contact.z, ped.y),
          });
          if (!scripted && !ped.crossing && !ped.deed) leaveLane(ped);
        }
      }
    },
    walkingSpace: (x, z, pavement) => (pavement ? isValidAt(x, z) : isSidewalkPoint(network, x, z)),
    values: () => peds.values(),
    get: id => peds.get(id),
    count: () => peds.size,
    info: () => ({ density, target, forced }),
    setHour(next) {
      hour = next;
    },
    force(count: number | null): void {
      if (disposed) return;
      if (count === null) {
        forced = null;
        refreshTimer = 0;
        anchorX = NaN;
        return;
      }
      forced = Math.max(0, Math.min(MAX_FORCED, Math.round(count)));
      forcedSlot = 0;
      forcedPool = null;
      clearAll();
      refreshTimer = 0;
      anchorX = NaN;
    },
    panic(at) {
      shootingAt = at;
    },
    setHero(at) {
      groundDeeds.hero = at;
    },
    strike(id, from, heavy) {
      const ped = peds.get(id);
      if (!ped) return 'missed';
      if (ped.officer) {
        if (ped.knock) return 'missed';
        flinch(ped);
        return 'staggered';
      }
      const friend = ped.mood.company === 'none' ? undefined : peds.get(ped.mood.partner);
      const result = takeBlow(ped, PEOPLE_VARIANTS[ped.variantId]!.category, from, heavy);
      if (result === 'staggered' || result === 'knocked') resist(ped, peds.values(), categoryOf);
      if (result === 'knocked') {
        layDown(ped, from);
        alarm(ped, from, peds.values(), categoryOf);
      }
      if (friend && result !== 'missed' && !friend.knock && !friend.deed) startle(friend, from);
      return result;
    },
    scare(id, from) {
      const ped = peds.get(id);
      if (ped && !ped.officer && !ped.knock && !ped.deed) startle(ped, from);
    },
    addDriver(seed, x, z, role, npc) {
      const lane = nearestLane(network, x, z);
      if (disposed || !lane) return null;
      samplePathAt(lane.path, lane.s, sampleScratch);
      const { tx, tz } = sampleScratch;
      const ped = makePed(
        seed,
        mulberry32(seed),
        lane.path,
        lane.s,
        1,
        x,
        z,
        tx,
        tz,
        true,
        'man',
        shared ? { id: guestId++ } : undefined,
      );
      ped.key = driverKey(seed);
      ped.driverSeed = seed;
      if (npc && !role) {
        ped.npc = npc;
        ped.mood.plan = npc.plan;
        const dest = npc.plan.destination;
        if (dest) ped.dir = (dest.x - x) * tx + (dest.z - z) * tz >= 0 ? 1 : -1;
      }
      ped.transitDriver = role === 'bus';
      ped.variantId = Math.floor(ped.key / 2);
      ped.look = ped.key % 2 === 1 ? 'b' : 'a';
      ped.officer = role === 'patrol';
      const guest = createGuest(ped, groundDeeds.placeIn);
      return {
        ...guest,
        remove: () => void removePed(ped.id),
        leave() {
          guest.release(null, false);
          rejoin(ped);
        },
      };
    },
    keep({ lane, at, yaw, category, partner }) {
      const { path, s } = nearestLane({ paths: [lane] }, at.x, at.z)!;
      samplePathAt(path, s, sampleScratch);
      const { tx, tz } = sampleScratch;
      const id = shared ? guestId++ : nextId++;
      const key = pickKey(id, id, category);
      const rng = mulberry32(id);
      const dir = rng() < 0.5 ? 1 : -1;
      const ped = makePed(id, rng, path, s, dir, at.x, at.z, tx, tz, true, category, { id, key });
      ped.guest = ped.kept = true;
      if (yaw !== undefined) standAt(ped, yaw);
      leaveLane(ped);
      const other = partner === undefined ? undefined : peds.get(partner);
      if (other) talkAcross(ped, other);
      return id;
    },
    sendAway: removePed,
    calm: () => calm(peds.values()),
    casualties: () => [...peds.values()].filter(ped => ped.knock?.held),
    carry(id, x, y, z, dirX, dirZ) {
      const ped = peds.get(id);
      if (!ped?.knock?.held) return;
      Object.assign(ped, { x, y, z });
      Object.assign(ped.knock, { dirX, dirZ });
    },
    take(id) {
      if (peds.get(id)?.knock?.held) peds.delete(id);
    },
    addOfficer(seed, x, z, role) {
      const lane = nearestLane(network, x, z);
      if (disposed || !lane) return null;
      samplePathAt(lane.path, lane.s, sampleScratch);
      const { x: px, z: pz, tx, tz } = sampleScratch;
      const rng = mulberry32(seed);
      const ped = makePed(
        seed,
        rng,
        lane.path,
        lane.s,
        1,
        px,
        pz,
        tx,
        tz,
        true,
        'man',
        shared ? { id: guestId++ } : undefined,
      );
      ped.guest = ped.officer = true;
      ped.medic = role === 'medic';
      ped.inspector = role === 'inspector';
      ped.soldier = role === 'soldier';
      ped.deed = scene();
      return createOfficer(ped, {
        network,
        collision,
        groundAt,
        ...(deeds.wet && { wet: deeds.wet }),
        remove: id => void peds.delete(id),
      });
    },
    dispose(): void {
      disposed = true;
      clearAll();
    },
  };
}
