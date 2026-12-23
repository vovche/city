// Spawn placement helpers for city pedestrians: choose clear sidewalk lanes
// (validated against carriageways and live ground material), or spread forced
// stress pedestrians along valid sidewalk segments inside the forward view.
import type { CityCollision } from '../drive/city-collision';
import {
  isSidewalkPoint,
  samplePathAt,
  sidewalkCandidates,
  type GroundWalkability,
  type SidewalkCandidate,
  type SidewalkNetwork,
  type SidewalkPath,
} from './pedestrian-network';

const SPAWN_MIN_R_M = 10;
const SPAWN_MAX_R_M = 82;
const PREFERRED_SPAWN_DIST_M = 30;
const SPAWN_SEPARATION_M = 6;
const FORCED_STEP_M = 2.4;
const FORCED_MIN_R_M = 5;
const FORCED_MAX_R_M = 78;
const FORCED_SEPARATION_M = 2.0;

export interface SpawnPlacement {
  path: SidewalkPath;
  s: number;
  dir: 1 | -1;
  x: number;
  z: number;
  tx: number;
  tz: number;
  forced: boolean;
}

export interface OccupiedPoint {
  x: number;
  z: number;
}

/** Sidewalk points around the viewer where an unforced pedestrian may appear. */
export function spawnCandidates(
  network: SidewalkNetwork,
  px: number,
  pz: number,
): readonly SidewalkCandidate[] {
  return sidewalkCandidates(network, px, pz, SPAWN_MIN_R_M, SPAWN_MAX_R_M);
}

function chooseSidewalkCandidate(
  collision: CityCollision,
  network: SidewalkNetwork,
  existing: readonly OccupiedPoint[],
  px: number,
  pz: number,
  yaw: number,
  rng: () => number,
  isWalkableGround: GroundWalkability | undefined,
  candidates: readonly SidewalkCandidate[],
): { cand: SidewalkCandidate; dir: 1 | -1; path: SidewalkPath } | null {
  if (candidates.length === 0) return null;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const scored: { cand: SidewalkCandidate; score: number }[] = [];
  for (const cand of candidates) {
    const dx = cand.x - px;
    const dz = cand.z - pz;
    const along = (dx * fx + dz * fz) / (cand.dist || 1);
    const score =
      Math.abs(cand.dist - PREFERRED_SPAWN_DIST_M) +
      (along > 0 ? 0 : 55) +
      (1 - along) * 22 +
      rng() * 16;
    scored.push({ cand, score });
  }
  scored.sort((a, b) => a.score - b.score);
  for (const entry of scored) {
    const cand = entry.cand;
    if (!isSidewalkPoint(network, cand.x, cand.z, isWalkableGround)) continue;
    let tooClose = false;
    for (const ped of existing) {
      if (Math.hypot(ped.x - cand.x, ped.z - cand.z) < SPAWN_SEPARATION_M) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    if (!collision.isClear(cand.x, cand.z, 0.4)) continue;
    const dirPreference: 1 | -1 = rng() < 0.5 ? -1 : 1;
    let dir: 1 | -1 | null = null;
    const attempts: (1 | -1)[] = [dirPreference, dirPreference === 1 ? -1 : 1];
    for (const attempt of attempts) {
      const ax = cand.x + cand.tx * attempt * 1.5;
      const az = cand.z + cand.tz * attempt * 1.5;
      if (isSidewalkPoint(network, ax, az, isWalkableGround) && collision.isClear(ax, az, 0.35)) {
        dir = attempt;
        break;
      }
    }
    if (dir === null) continue;
    return { cand, dir, path: network.paths[cand.pathIndex]! };
  }
  return null;
}

/**
 * Picks a clear valid sidewalk lane point around the viewer (front-biased). `rng` only orders the
 * choice: when every candidate is refused, another `rng` is refused as well. `candidates` are the
 * `spawnCandidates` of (px, pz), for callers that place several people at once.
 */
export function pickSidewalkSpawn(
  collision: CityCollision,
  network: SidewalkNetwork,
  existing: readonly OccupiedPoint[],
  px: number,
  pz: number,
  yaw: number,
  rng: () => number,
  isWalkableGround?: GroundWalkability,
  candidates: readonly SidewalkCandidate[] = spawnCandidates(network, px, pz),
): SpawnPlacement | null {
  const chosen = chooseSidewalkCandidate(
    collision,
    network,
    existing,
    px,
    pz,
    yaw,
    rng,
    isWalkableGround,
    candidates,
  );
  if (!chosen) return null;
  return {
    path: chosen.path,
    s: chosen.cand.s,
    dir: chosen.dir,
    x: chosen.cand.x,
    z: chosen.cand.z,
    tx: chosen.cand.tx,
    tz: chosen.cand.tz,
    forced: false,
  };
}

function forcedPathSegment(
  path: SidewalkPath,
  s: number,
  dir: 1 | -1,
  x: number,
  z: number,
  tx: number,
  tz: number,
): SpawnPlacement {
  return { path, s, dir, x, z, tx, tz, forced: true };
}

/**
 * Builds the deterministic stress pool: sampled valid sidewalk points inside
 * the viewer's forward half-plane, spaced apart so 30 peds do not overlap.
 */
export function buildForcedSidewalkPool(
  network: SidewalkNetwork,
  viewer: { x: number; z: number; yaw: number },
  isWalkableGround?: GroundWalkability,
): SpawnPlacement[] {
  const fx = -Math.sin(viewer.yaw);
  const fz = -Math.cos(viewer.yaw);
  const sampled: {
    path: SidewalkPath;
    s: number;
    x: number;
    z: number;
    tx: number;
    tz: number;
    forward: number;
    lateral: number;
  }[] = [];
  const scratch = { x: 0, z: 0, tx: 0, tz: 0 };
  for (const path of network.paths) {
    if (path.total < 0.5) continue;
    const cx = Math.min(Math.max(viewer.x, path.minX), path.maxX);
    const cz = Math.min(Math.max(viewer.z, path.minZ), path.maxZ);
    const reach = path.total * 0.5 + FORCED_MAX_R_M;
    if (Math.hypot(cx - viewer.x, cz - viewer.z) > reach) continue;
    const first = Math.min(0.2, path.total * 0.5);
    for (let s = first; s <= path.total - first + 1e-6; s += FORCED_STEP_M) {
      samplePathAt(path, s, scratch);
      const dx = scratch.x - viewer.x;
      const dz = scratch.z - viewer.z;
      const dist = Math.hypot(dx, dz);
      if (dist < FORCED_MIN_R_M || dist > FORCED_MAX_R_M) continue;
      const forward = dx * fx + dz * fz;
      if (forward <= 0.5) continue;
      if (!isSidewalkPoint(network, scratch.x, scratch.z, isWalkableGround)) continue;
      const lateral = dx * -fz + dz * fx;
      sampled.push({
        path,
        s,
        x: scratch.x,
        z: scratch.z,
        tx: scratch.tx,
        tz: scratch.tz,
        forward,
        lateral,
      });
    }
  }
  // Diagonal cell order spreads picks across the forward view instead of one edge.
  sampled.sort((a, b) => {
    const ka = Math.floor(a.forward / 7) * 3 + Math.floor((a.lateral + 120) / 7);
    const kb = Math.floor(b.forward / 7) * 3 + Math.floor((b.lateral + 120) / 7);
    return ka - kb || a.forward - b.forward || a.lateral - b.lateral;
  });
  const pool: SpawnPlacement[] = [];
  for (const item of sampled) {
    let tooClose = false;
    for (const chosen of pool) {
      if (Math.hypot(chosen.x - item.x, chosen.z - item.z) < FORCED_SEPARATION_M) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    pool.push(forcedPathSegment(item.path, item.s, 1, item.x, item.z, item.tx, item.tz));
  }
  return pool;
}

/** Next valid forced sidewalk slot (optionally falls back to the old grid seam). */
export function pickForcedSpawn(
  collision: CityCollision,
  existing: readonly OccupiedPoint[],
  viewer: { x: number; z: number; yaw: number },
  startSlot: number,
  network?: SidewalkNetwork,
  isWalkableGround?: GroundWalkability,
): { placement: SpawnPlacement; nextSlot: number } | null {
  if (network) {
    const pool = buildForcedSidewalkPool(network, viewer, isWalkableGround);
    let slot = startSlot;
    while (slot < pool.length) {
      const placement = pool[slot++]!;
      let occupied = false;
      for (const ped of existing) {
        if (Math.hypot(ped.x - placement.x, ped.z - placement.z) < 2.2) {
          occupied = true;
          break;
        }
      }
      if (!occupied && collision.isClear(placement.x, placement.z, 0.3)) {
        return { placement, nextSlot: slot };
      }
    }
    return null;
  }
  const fx = -Math.sin(viewer.yaw);
  const fz = -Math.cos(viewer.yaw);
  const rx = -fz;
  const rz = fx;
  let slot = startSlot;
  for (let attempt = 0; attempt < 80; attempt++) {
    const current = slot++;
    const row = Math.floor(current / 6);
    const col = (current % 6) - 2.5;
    const dist = 9 + row * 5.5;
    const lateral = col * Math.min(3.4, dist * 0.62);
    const x = viewer.x + fx * dist + rx * lateral;
    const z = viewer.z + fz * dist + rz * lateral;
    let occupied = false;
    for (const ped of existing) {
      if (Math.hypot(ped.x - x, ped.z - z) < 2.4) {
        occupied = true;
        break;
      }
    }
    if (occupied || !collision.isClear(x, z, 0.3)) continue;
    const half = 20;
    const path: SidewalkPath = {
      xs: [x - rx * half, x + rx * half],
      zs: [z - rz * half, z + rz * half],
      cum: [0, half * 2],
      total: half * 2,
      kind: 'residential',
      minX: x - half,
      maxX: x + half,
      minZ: z - half,
      maxZ: z + half,
    };
    const dir: 1 | -1 = current % 2 === 0 ? 1 : -1;
    return {
      placement: { path, s: half, dir, x, z, tx: rx, tz: rz, forced: true },
      nextSlot: slot,
    };
  }
  return null;
}
