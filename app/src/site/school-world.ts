// The Vysoke school site: bell's exported school-world data is kept in its own local metres and
// transformed onto the Okhtyrka map with the same anchor, yaw and scale as map/generator/school_site.py.
// Pure math and collision queries; no Babylon or DOM, so unit tests drive the production floor/box code.

export const SCHOOL_SITE = {
  x: 10285.498121931114,
  z: 2920.398074563543,
  // 8 cm above the flattened map pad so the school's own yard terrain covers the region tile.
  baseY: 48.14,
  yawDeg: 17.0140671912092,
  scale: 0.78,
  anchorX: -14.05,
  anchorZ: -15.7,
  groundY: -1.5,
} as const;

export const SCHOOL_YAW = (SCHOOL_SITE.yawDeg * Math.PI) / 180;
const COS = Math.cos(SCHOOL_YAW);
const SIN = Math.sin(SCHOOL_YAW);
const SCALE = SCHOOL_SITE.scale;

/** Bell local (x, z) → Okhtyrka world (x, z), matching school_site.school_to_world. */
export function schoolToWorld(lx: number, lz: number): { x: number; z: number } {
  const dx = (lx - SCHOOL_SITE.anchorX) * SCALE;
  const dz = (lz - SCHOOL_SITE.anchorZ) * SCALE;
  return {
    x: SCHOOL_SITE.x + COS * dx - SIN * dz,
    z: SCHOOL_SITE.z + SIN * dx + COS * dz,
  };
}

/** Okhtyrka world (x, z) → bell local (x, z). */
export function worldToSchool(wx: number, wz: number): { x: number; z: number } {
  const dx = wx - SCHOOL_SITE.x;
  const dz = wz - SCHOOL_SITE.z;
  return {
    x: (COS * dx + SIN * dz) / SCALE + SCHOOL_SITE.anchorX,
    z: (-SIN * dx + COS * dz) / SCALE + SCHOOL_SITE.anchorZ,
  };
}

export const schoolYToWorld = (ly: number): number =>
  SCHOOL_SITE.baseY + (ly - SCHOOL_SITE.groundY) * SCALE;
export const worldYToSchool = (wy: number): number =>
  SCHOOL_SITE.groundY + (wy - SCHOOL_SITE.baseY) / SCALE;

/** Converts a world-space delta (x, z) into the bell local frame and scale. */
export function worldDeltaToSchool(dx: number, dz: number): { x: number; z: number } {
  return {
    x: (COS * dx + SIN * dz) / SCALE,
    z: (-SIN * dx + COS * dz) / SCALE,
  };
}

export interface SchoolFloorQuad {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  heights: [number, number, number, number];
}

export interface SchoolBox {
  kind: 'wall' | 'solid' | 'edge' | 'locked-door' | string;
  min: [number, number, number];
  max: [number, number, number];
  tag?: string;
}

export interface SchoolWorldJson {
  format: string;
  version: number;
  bounds: { min: [number, number, number]; max: [number, number, number] };
  player?: { radius?: number; height?: number; stepHeight?: number };
  spawn: { x: number; y: number; z: number; yaw: number };
  rooms?: unknown[];
  doors?: unknown[];
  colliders: { floors: SchoolFloorQuad[]; boxes: SchoolBox[] };
}

export interface SchoolWorld {
  readonly data: SchoolWorldJson;
  readonly bounds: { x0: number; x1: number; z0: number; z1: number };
  readonly spawn: { x: number; z: number; yaw: number };
  floorAtLocal(lx: number, lz: number, refLy: number, tolerance?: number): number | null;
  floorAtWorld(x: number, z: number, refY: number): number | null;
  blockedLocal(
    lx: number,
    ly: number,
    lz: number,
    radiusLocal: number,
    heightLocal: number,
    skipEdges?: boolean,
  ): boolean;
  blockedWorld(x: number, y: number, z: number, radius: number, height: number): boolean;
  containsWorld(x: number, z: number): boolean;
  inBoundsLocal(lx: number, lz: number): boolean;
  nearBoundaryLocal(lx: number, lz: number, marginLocal: number): boolean;
  nearBoundaryWorld(x: number, z: number, marginWorld: number): boolean;
  worldToLocal(x: number, z: number): { x: number; z: number };
  localToWorld(lx: number, lz: number): { x: number; z: number };
}

const CELL = 4;
const key = (ix: number, iz: number): string => `${ix},${iz}`;
const FLOOR_TOLERANCE_LOCAL = 0.62;
/** Wall boxes this thin are ceiling planes (bell-world export): bell's body ignores them. */
const CEILING_PLANE_M = 0.025;

function floorHeight(floor: SchoolFloorQuad, lx: number, lz: number): number {
  const u = (lx - floor.x0) / (floor.x1 - floor.x0);
  const v = (lz - floor.z0) / (floor.z1 - floor.z0);
  const [a, b, c, d] = floor.heights;
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

export function createSchoolWorld(raw: unknown): SchoolWorld {
  const data = raw as SchoolWorldJson;
  if (!data || data.format !== 'bell-world' || data.version !== 1)
    throw new Error('School world: expected bell-world v1');
  if (
    !data.colliders ||
    !Array.isArray(data.colliders.floors) ||
    !Array.isArray(data.colliders.boxes) ||
    !data.spawn
  )
    throw new Error('School world: floors or boxes missing');

  const bounds = {
    x0: Math.min(data.bounds.min[0], data.bounds.max[0]),
    x1: Math.max(data.bounds.min[0], data.bounds.max[0]),
    z0: Math.min(data.bounds.min[2], data.bounds.max[2]),
    z1: Math.max(data.bounds.min[2], data.bounds.max[2]),
  };
  const floorGrid = new Map<string, SchoolFloorQuad[]>();
  for (const floor of data.colliders.floors) {
    if (floor.x1 <= floor.x0 || floor.z1 <= floor.z0 || floor.heights.length !== 4) continue;
    for (let ix = Math.floor(floor.x0 / CELL); ix <= Math.floor(floor.x1 / CELL); ix++)
      for (let iz = Math.floor(floor.z0 / CELL); iz <= Math.floor(floor.z1 / CELL); iz++) {
        const k = key(ix, iz);
        const bucket = floorGrid.get(k);
        if (bucket) bucket.push(floor);
        else floorGrid.set(k, [floor]);
      }
  }
  const boxGrid = new Map<string, SchoolBox[]>();
  for (const box of data.colliders.boxes) {
    if (box.min[0] >= box.max[0] || box.min[1] >= box.max[1] || box.min[2] >= box.max[2]) continue;
    if (box.kind === 'wall' && box.max[1] - box.min[1] <= CEILING_PLANE_M) continue;
    for (let ix = Math.floor(box.min[0] / CELL); ix <= Math.floor(box.max[0] / CELL); ix++)
      for (let iz = Math.floor(box.min[2] / CELL); iz <= Math.floor(box.max[2] / CELL); iz++) {
        const k = key(ix, iz);
        const bucket = boxGrid.get(k);
        if (bucket) bucket.push(box);
        else boxGrid.set(k, [box]);
      }
  }

  const inBoundsLocal = (lx: number, lz: number): boolean =>
    lx >= bounds.x0 && lx <= bounds.x1 && lz >= bounds.z0 && lz <= bounds.z1;
  const nearBoundaryLocal = (lx: number, lz: number, marginLocal: number): boolean =>
    lx < bounds.x0 + marginLocal ||
    lx > bounds.x1 - marginLocal ||
    lz < bounds.z0 + marginLocal ||
    lz > bounds.z1 - marginLocal;

  const floorAtLocal: SchoolWorld['floorAtLocal'] = (
    lx,
    lz,
    refLy,
    tolerance = FLOOR_TOLERANCE_LOCAL,
  ) => {
    const bucket = floorGrid.get(key(Math.floor(lx / CELL), Math.floor(lz / CELL)));
    if (!bucket) return null;
    let best: number | null = null;
    let bestGap = tolerance;
    for (const floor of bucket) {
      if (lx < floor.x0 || lx > floor.x1 || lz < floor.z0 || lz > floor.z1) continue;
      const y = floorHeight(floor, lx, lz);
      const gap = Math.abs(y - refLy);
      if (gap <= bestGap) {
        bestGap = gap;
        best = y;
      }
    }
    return best;
  };

  const floorAtWorld = (x: number, z: number, refY: number): number | null => {
    const local = worldToSchool(x, z);
    const ly = floorAtLocal(local.x, local.z, worldYToSchool(refY));
    return ly === null ? null : schoolYToWorld(ly);
  };

  const blockedLocal: SchoolWorld['blockedLocal'] = (
    lx,
    ly,
    lz,
    radiusLocal,
    heightLocal,
    skipEdges = false,
  ) => {
    const seen = new Set<SchoolBox>();
    const minIx = Math.floor((lx - radiusLocal) / CELL);
    const maxIx = Math.floor((lx + radiusLocal) / CELL);
    const minIz = Math.floor((lz - radiusLocal) / CELL);
    const maxIz = Math.floor((lz + radiusLocal) / CELL);
    for (let ix = minIx; ix <= maxIx; ix++)
      for (let iz = minIz; iz <= maxIz; iz++)
        for (const box of boxGrid.get(key(ix, iz)) ?? []) {
          if (seen.has(box)) continue;
          seen.add(box);
          if (skipEdges && box.kind === 'edge') continue;
          if (ly >= box.max[1] - 0.001 || ly + heightLocal <= box.min[1] + 0.001) continue;
          const dx = Math.max(box.min[0] - lx, 0, lx - box.max[0]);
          const dz = Math.max(box.min[2] - lz, 0, lz - box.max[2]);
          if (dx * dx + dz * dz <= radiusLocal * radiusLocal) return true;
        }
    return false;
  };

  const spawnWorld = schoolToWorld(data.spawn.x, data.spawn.z);
  return {
    data,
    bounds,
    spawn: { x: spawnWorld.x, z: spawnWorld.z, yaw: data.spawn.yaw - SCHOOL_YAW },
    floorAtLocal,
    floorAtWorld,
    blockedLocal,
    blockedWorld(x, y, z, radius, height) {
      const local = worldToSchool(x, z);
      return blockedLocal(local.x, worldYToSchool(y), local.z, radius / SCALE, height / SCALE);
    },
    containsWorld(x, z) {
      const local = worldToSchool(x, z);
      return inBoundsLocal(local.x, local.z);
    },
    inBoundsLocal,
    nearBoundaryLocal,
    nearBoundaryWorld(x, z, marginWorld) {
      const local = worldToSchool(x, z);
      return nearBoundaryLocal(local.x, local.z, marginWorld / SCALE);
    },
    worldToLocal: worldToSchool,
    localToWorld: schoolToWorld,
  };
}
