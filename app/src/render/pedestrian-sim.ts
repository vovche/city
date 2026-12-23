// Pure sidewalk pedestrian simulation for Okhtyrka: density by district, spawn
// selection around the viewer, sidewalk path walking, recycling and the small
// stress/perf seam. No Babylon imports; visuals are driven by city-pedestrians.
import type { CityCollision } from '../drive/city-collision';
import { hitsPerson, PERSON_RADIUS, type MovingBody } from '../drive/impact-geometry';
import { hashBodyId } from './avatars/people-bodies';
import { PEOPLE_VARIANTS } from './avatars/people-variants';
import type { NpcLook } from './avatars/people-looks';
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
import { advanceKnockdown, detectKnockdown, type Knockdown } from './pedestrian-impact';
import {
  buildForcedSidewalkPool,
  pickSidewalkSpawn,
  spawnCandidates,
  type SpawnPlacement,
} from './pedestrian-spawn';

const REFRESH_INTERVAL_S = 0.6;
/** Seeds spent by a refresh that finds no place, which keeps later crowds the same. */
const SEEDS_PER_FAILURE = 3;
const RECYCLE_MOVE_M = 24;
const DESPAWN_RADIUS_M = 120;
const BEHIND_RECYCLE_DIST_M = 46;
const TURN_DAMPING = 7;
/** A walker pinned by parked scenery this long crawls out along the sidewalk. */
const CRAWL_AFTER_S = 2;
const CRAWL_SPEED = 0.6;
const CRAWL_SEARCH_STEP_M = 0.5;
const CRAWL_MAX_M = 6;
const COLLISION_EVERY_S = 0.45;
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

export interface SimPed {
  id: number;
  key: number;
  variantId: number;
  look: NpcLook;
  path: SidewalkPath;
  s: number;
  dir: 1 | -1;
  speed: number;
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
}

export interface PedestrianSimInfo {
  density: number;
  target: number;
  forced: number | null;
}

export interface PedestrianSim {
  update(
    dt: number,
    viewerX: number,
    viewerZ: number,
    viewerYaw: number,
    vehicles?: readonly MovingBody[],
    /** Footprint of the stationary player car: nobody walks or stands up into it. */
    stoppedCar?: MovingBody | null,
  ): void;
  values(): IterableIterator<SimPed>;
  get(id: number): SimPed | undefined;
  count(): number;
  info(): PedestrianSimInfo;
  force(count: number | null): void;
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
  surfaceYAt?: (x: number, z: number) => number | null,
): PedestrianSim {
  const network = buildSidewalkNetwork(surface);
  const peds = new Map<number, SimPed>();
  const viewer = { x: 0, z: 0, yaw: 0 };
  const sampleScratch = { x: 0, z: 0, tx: 0, tz: 0 };
  const stepFrom = { x: 0, y: 0, z: 0 };
  const groundAt = (x: number, z: number): number => {
    const surfaceY = surfaceYAt?.(x, z);
    if (surfaceY !== null && surfaceY !== undefined) {
      return surfaceY + PEDESTRIAN_SOLE_LIFT_M;
    }
    return pedestrianGroundY(collision.walkHeight.bind(collision), x, z);
  };
  let nextId = 1;
  let nextSeed = 1;
  let disposed = false;
  let refreshTimer = 0;
  let anchorX = NaN;
  let anchorZ = NaN;
  let density = 0;
  let target = 0;
  let forced: number | null = null;
  let forcedSlot = 0;
  let forcedPool: SpawnPlacement[] | null = null;
  const isValidAt = (x: number, z: number): boolean =>
    isSidewalkPoint(network, x, z, isWalkableGround);

  const pickKey = (pedId: number, attempt: number): number => {
    const total = PEOPLE_VARIANTS.length * 2;
    const used = new Set<number>();
    for (const other of peds.values()) used.add(other.key);
    let key = hashBodyId(`ped-${pedId}-${attempt}`) % total;
    for (let i = 0; i < total && used.has(key); i++) key = (key + 1) % total;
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
  ): SimPed => {
    const id = nextId++;
    const key = pickKey(id, seed);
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
    const ped: SimPed = {
      id,
      key,
      variantId,
      look,
      path,
      s,
      dir,
      speed,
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
    };
    ped.targetYaw = ped.yaw;
    ped.y = groundAt(x, z);
    peds.set(id, ped);
    return ped;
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
    makePed(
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
    return true;
  };

  const clearAll = (): void => {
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
    target = forced ?? targetPedestrianCount(density);
    if (recycle) {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      for (const ped of [...peds.values()]) {
        const dx = ped.x - px;
        const dz = ped.z - pz;
        const dist = Math.hypot(dx, dz);
        const behind = (dx * fx + dz * fz) / (dist || 1) < -0.1;
        if (dist > DESPAWN_RADIUS_M || (behind && dist > BEHIND_RECYCLE_DIST_M)) {
          peds.delete(ped.id);
        }
      }
    }
    while (peds.size > target) {
      let farthest: SimPed | null = null;
      let farDist = -1;
      for (const ped of peds.values()) {
        const dist = Math.hypot(ped.x - px, ped.z - pz);
        if (dist > farDist) {
          farDist = dist;
          farthest = ped;
        }
      }
      if (!farthest) break;
      peds.delete(farthest.id);
    }
    if (peds.size >= target) return;
    const candidates = forced === null ? spawnCandidates(network, px, pz) : [];
    while (peds.size < target) {
      if (spawnPed(nextSeed, forced !== null, candidates)) {
        nextSeed++;
        continue;
      }
      // A refusal holds for every seed: nobody moves and no ground changes within a refresh.
      nextSeed += SEEDS_PER_FAILURE;
      break;
    }
  };

  const updatePed = (ped: SimPed, dt: number): void => {
    const path = ped.path;
    const nextS = ped.s + ped.dir * ped.speed * dt;
    let blockAhead = nextS >= path.total - 0.2 || nextS <= 0.2;
    if (!blockAhead) {
      samplePathAt(path, nextS, sampleScratch);
      if (!isValidAt(sampleScratch.x, sampleScratch.z)) blockAhead = true;
    }
    if (nextS >= path.total - 0.2) {
      ped.s = path.total - 0.2;
      ped.dir = -1;
    } else if (nextS <= 0.2) {
      ped.s = 0.2;
      ped.dir = 1;
    } else if (blockAhead) {
      ped.dir = ped.dir === 1 ? -1 : 1;
    } else {
      ped.s = nextS;
    }
    samplePathAt(path, ped.s, sampleScratch);
    ped.x = sampleScratch.x;
    ped.z = sampleScratch.z;
    ped.distanceWalked += ped.speed * dt;
    ped.targetYaw = Math.atan2(-sampleScratch.tx * ped.dir, -sampleScratch.tz * ped.dir);
    ped.yaw = angleStep(ped.yaw, ped.targetYaw, Math.min(1, dt * TURN_DAMPING));
    ped.y = groundAt(ped.x, ped.z);
    ped.collisionTimer -= dt;
    if (ped.collisionTimer <= 0) {
      ped.collisionTimer = COLLISION_EVERY_S + (ped.id % 5) * 0.05;
      if (!collision.isClear(ped.x, ped.z, 0.35)) {
        ped.dir = ped.dir === 1 ? -1 : 1;
        ped.targetYaw += Math.PI;
      }
    }
  };

  const heightOf = (ped: SimPed): number =>
    PEOPLE_VARIANTS[ped.variantId]!.heightM * PEDESTRIAN_HEIGHT_SCALE;

  /** Walks one step, but turns back rather than entering (or going deeper into) the car. */
  const walkAround = (ped: SimPed, dt: number, car: MovingBody | null): void => {
    const { s, dir, x, y, z, distanceWalked } = ped;
    updatePed(ped, dt);
    if (!car || !hitsPerson(car, ped, ped, undefined, heightOf(ped))) return;
    const from = { x, y, z };
    const inside = hitsPerson(car, from, from, undefined, heightOf(ped));
    const fromCentre = Math.hypot(x - car.to.x, z - car.to.z);
    if (inside && Math.hypot(ped.x - car.to.x, ped.z - car.to.z) >= fromCentre) return;
    Object.assign(ped, { s, x, y, z, distanceWalked });
    ped.dir = dir === 1 ? -1 : 1;
  };

  /** True when the car covers any of the ground the fallen body would rise from. */
  const carPins = (ped: SimPed, feet: { x: number; z: number }, car: MovingBody): boolean => {
    const height = heightOf(ped);
    const y = groundAt(feet.x, feet.z);
    const head = {
      x: feet.x + ped.knock!.dirX * height,
      y,
      z: feet.z + ped.knock!.dirZ * height,
    };
    return hitsPerson(car, { x: feet.x, y, z: feet.z }, head, undefined, height);
  };

  const sceneryPins = (ped: SimPed, feet: { x: number; z: number }): boolean => {
    const height = heightOf(ped);
    return [0, 0.5, 1].some(
      part =>
        !collision.isClear(
          feet.x + ped.knock!.dirX * height * part,
          feet.z + ped.knock!.dirZ * height * part,
          PERSON_RADIUS,
        ),
    );
  };

  /** Nearest path position, within reach, with room to get up; null when there is none. */
  const crawlTarget = (ped: SimPed, car: MovingBody | null): number | null => {
    for (let d = CRAWL_SEARCH_STEP_M; d <= CRAWL_MAX_M; d += CRAWL_SEARCH_STEP_M) {
      for (const s of [ped.s - ped.dir * d, ped.s + ped.dir * d]) {
        if (s < 0.2 || s > ped.path.total - 0.2) continue;
        samplePathAt(ped.path, s, sampleScratch);
        if (!isValidAt(sampleScratch.x, sampleScratch.z)) continue;
        if (car && carPins(ped, sampleScratch, car)) continue;
        if (!sceneryPins(ped, sampleScratch)) return s;
      }
    }
    return null;
  };

  /** Holds a fallen person down while pinned; true while they must not walk. */
  const stayDown = (ped: SimPed, dt: number, car: MovingBody | null): boolean => {
    if (!ped.knock) return advanceKnockdown(ped, dt);
    let pinned = car !== null && carPins(ped, ped, car);
    // Parked scenery never leaves on its own, unlike a car with its driver still inside.
    if (sceneryPins(ped, ped)) {
      const target = crawlTarget(ped, car);
      if (target !== null) {
        pinned = true;
        if ((ped.knock.blockedS ?? 0) >= CRAWL_AFTER_S) {
          const reach = CRAWL_SPEED * dt;
          ped.s += Math.max(-reach, Math.min(reach, target - ped.s));
          samplePathAt(ped.path, ped.s, sampleScratch);
          ped.x = sampleScratch.x;
          ped.z = sampleScratch.z;
          ped.y = groundAt(ped.x, ped.z);
        }
      }
    }
    return advanceKnockdown(ped, dt, pinned);
  };

  return {
    update(dt, viewerX, viewerZ, viewerYaw, vehicles, stoppedCar = null): void {
      if (disposed) return;
      const step = Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0));
      viewer.x = viewerX;
      viewer.z = viewerZ;
      viewer.yaw = viewerYaw;
      refreshTimer -= step;
      const movedFromAnchor =
        !Number.isFinite(anchorX) ||
        Math.hypot(viewerX - anchorX, viewerZ - anchorZ) >= RECYCLE_MOVE_M;
      if (refreshTimer <= 0 || movedFromAnchor) {
        refreshTimer = REFRESH_INTERVAL_S;
        refresh(viewerX, viewerZ, viewerYaw);
      }
      for (const ped of peds.values()) {
        stepFrom.x = ped.x;
        stepFrom.y = ped.y;
        stepFrom.z = ped.z;
        // A paused step changes nothing.
        if (step > 0 && !stayDown(ped, step, stoppedCar)) walkAround(ped, step, stoppedCar);
        // A paused step carries no motion, so it cannot knock anyone down.
        if (step > 0 && vehicles?.length) {
          detectKnockdown(ped, stepFrom, ped, heightOf(ped), vehicles);
        }
      }
    },
    values: () => peds.values(),
    get: id => peds.get(id),
    count: () => peds.size,
    info: () => ({ density, target, forced }),
    force(count: number | null): void {
      if (disposed) return;
      if (count === null) {
        forced = null;
        refreshTimer = 0;
        anchorX = NaN;
        return;
      }
      forced = Math.max(0, Math.min(MAX_PEDESTRIANS + 8, Math.round(count)));
      forcedSlot = 0;
      forcedPool = null;
      clearAll();
      refreshTimer = 0;
      anchorX = NaN;
    },
    dispose(): void {
      disposed = true;
      clearAll();
    },
  };
}
