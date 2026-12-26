// Shared 2D collision and terrain queries for the Okhtyrka city: the driving car, the walker
// and the exit placement search all read the same building OBBs, tight convex parts,
// parked-car rows and terrain grid.
import { iceAt } from '../season/ice';
import { carDimensions, type CarKind } from '../traffic/car-model';
import { createFences, type ThingSource } from './fences';
import { RAIL_BREAK_MPS, railRows } from './rail-colliders';
import { parseBuildingParts, resolveQuad, type ConvexQuad } from './drive-parts';
import { terrainHeight, type TerrainGrid } from './terrain-grid';

export { terrainHeight, type TerrainGrid };

/** Whatever a city collision query needs from drive.json. */
export interface CollisionSurface {
  terrain: TerrainGrid;
  /** Outer 15.6 km region DEM; outside the inner terrain rectangle it replaces `terrain`. */
  regionTerrain?: TerrainGrid;
  buildings: number[][];
  /** Low-detail outer-region building OBBs, appended after the city buildings. */
  regionBuildings?: number[][];
  /** [buildingIndex, x0,z0,x1,z1,x2,z2,x3,z3] tight convex parts; absent in older packages. */
  buildingParts?: number[][];
  /** [x0, z0, x1, z1] yard fences of the villages: solid and too low to matter from the air. */
  regionFences?: number[][];
  /** [cx, cz, tx, tz, length, width] parked cars; absent in older packages. */
  cars?: number[][];
  /** Runs of bridge railing, [x,y,z, …]; their colliders in `buildings` can be broken. */
  railings?: number[][];
  /** [halfWidth, x,z,height, …] bridge decks/ramps; absent in older packages. */
  bridges?: number[][];
  /** Rows like `buildings` that only a car meets: the ends of a footbridge. */
  carStops?: number[][];
}

/** True when the point lies in a tile that is currently drawn in full detail ("near"). */
export type NearProbe = (x: number, z: number) => boolean;

/**
 * Probe over the city tiles: a point is "near" when its tile is loaded in the `near` variant.
 * `variants` is the live map of the world loader, so unloads and far swaps are seen at once.
 * Tiles without published bounds fall back to the nearest tile centre.
 */
export function createNearProbe(
  chunks: readonly {
    id: string;
    centre: readonly [number, number];
    bounds?: readonly [number, number, number, number];
  }[],
  variants: ReadonlyMap<string, string>,
): NearProbe {
  return (x, z) => {
    let best: string | null = null;
    let bestDistance = Infinity;
    for (const chunk of chunks) {
      const b = chunk.bounds;
      if (b) {
        if (x >= b[0] && x < b[2] && z >= b[1] && z < b[3])
          return variants.get(chunk.id) === 'near';
        continue;
      }
      const d = Math.hypot(chunk.centre[0] - x, chunk.centre[1] - z);
      if (d < bestDistance) {
        bestDistance = d;
        best = chunk.id;
      }
    }
    return best !== null && variants.get(best) === 'near';
  };
}

/** Terrain gradient (rise per metre along +x and +z) around a point. */
export function terrainGradient(
  terrain: TerrainGrid,
  x: number,
  z: number,
): { gx: number; gz: number; slope: number } {
  const step = Math.max(1, terrain.cell * 0.1);
  const gx =
    (terrainHeight(terrain, x + step, z) - terrainHeight(terrain, x - step, z)) / (2 * step);
  const gz =
    (terrainHeight(terrain, x, z + step) - terrainHeight(terrain, x, z - step)) / (2 * step);
  return { gx, gz, slope: Math.hypot(gx, gz) };
}

/** Oriented box on the ground plane. */
export interface GroundBox {
  cx: number;
  cz: number;
  ux: number;
  uz: number;
  vx: number;
  vz: number;
  hu: number;
  hv: number;
}

/** Builds an oriented box from a centre, yaw (nose at −z) and half extents. */
export function boxFromPose(
  x: number,
  z: number,
  yaw: number,
  halfLength: number,
  halfWidth: number,
): GroundBox {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  return { cx: x, cz: z, ux: fx, uz: fz, vx: rx, vz: rz, hu: halfLength, hv: halfWidth };
}

/** Distance from a point to a ground box (0 inside), m. */
export function boxDistance(box: GroundBox, x: number, z: number): number {
  const dx = x - box.cx;
  const dz = z - box.cz;
  const lu = dx * box.ux + dz * box.uz;
  const lv = dx * box.vx + dz * box.vz;
  const du = Math.max(Math.abs(lu) - box.hu, 0);
  const dv = Math.max(Math.abs(lv) - box.hv, 0);
  return Math.hypot(du, dv);
}

const CELL = 80;
/** A car through a railing takes what is this far past its own radius, m. */
const RAIL_HOLE_M = 0.6;
/** Two signed 26-bit bucket numbers fit exactly in a double. */
const BUCKET_KEY_STRIDE = 2 ** 26;
const MIN_PARKED_CAR_LENGTH = 2;
const MIN_PARKED_CAR_WIDTH = 1;

/** One `cars` row parsed as a parked car; the yaw makes the nose point along +u (the car's front). */
export interface ParkedCarInfo {
  index: number;
  x: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
  kind: CarKind;
  box: GroundBox;
}

export function kindForParkedLength(length: number, width: number): CarKind {
  // Generator lengths: sedan 4.5, hatch 3.9, van 4.9; widths 1.78 / 1.72 / 1.93.
  const sedan = Math.abs(length - 4.5);
  const hatch = Math.abs(length - 3.9);
  const van = Math.abs(length - 4.9);
  if (hatch <= sedan && hatch <= van) return 'hatchback';
  if (van <= sedan) return 'van';
  void width;
  return 'sedan';
}

export function parseParkedCarRow(row: unknown, index: number): ParkedCarInfo | null {
  if (!Array.isArray(row) || row.length < 6) return null;
  const values = row.slice(0, 6);
  if (!values.every(value => typeof value === 'number' && Number.isFinite(value))) return null;
  const [cx, cz, tx, tz, length, width] = values as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const ul = Math.hypot(tx, tz);
  if (ul < 1e-6 || length < MIN_PARKED_CAR_LENGTH || width < MIN_PARKED_CAR_WIDTH) return null;
  const ux = tx / ul;
  const uz = tz / ul;
  // The generator shifts the cabin back along −u, so the front is +u; the model nose is local −z.
  const yaw = Math.atan2(-ux, -uz);
  const box: GroundBox = { cx, cz, ux, uz, vx: -uz, vz: ux, hu: length / 2, hv: width / 2 };
  return { index, x: cx, z: cz, yaw, length, width, kind: kindForParkedLength(length, width), box };
}

interface IndexedBox extends GroundBox {
  kind: 'box';
  /** building boxes are always solid; parked cars only where the tile is drawn near */
  parked: boolean;
  carIndex: number;
  gated: boolean;
  rail?: boolean;
  /** Stops cars; walkers and bicycles pass. */
  carOnly?: boolean;
  /** Broken through: the way out, a unit vector. */
  broken?: { x: number; z: number } | undefined;
}

/** A piece of bridge railing a car has just gone through. */
export interface RailBreak {
  id: number;
  x: number;
  z: number;
}

interface IndexedQuad {
  kind: 'quad';
  quad: ConvexQuad;
}

type IndexedCollider = IndexedBox | IndexedQuad;

/** `parked`: the row index of a package car; `left`: the id of a car the player got out of. */
export type CarVisitor = (source: 'parked' | 'left', id: number, box: Readonly<GroundBox>) => void;

export interface RuntimeBox {
  id: number;
  box: GroundBox;
}

export interface CityCollision {
  readonly terrain: TerrainGrid;
  /** DEM height at (x, z), m. */
  heightAt(x: number, z: number): number;
  /** Bridge deck height over (x, z), or null off the decks; used for walking across bridges. */
  deckAt(x: number, z: number): number | null;
  /** Walkable surface height: the DEM or the bridge deck above it, m. */
  walkHeight(x: number, z: number): number;
  bounds(): { minX: number; maxX: number; minZ: number; maxZ: number };
  setNearProbe(probe: NearProbe | null): void;
  /**
   * Pushes a circle out of every nearby building and solid car; hit reports a push. With
   * `buildingsOnly` cars do not count: the caller lets them be shoved instead.
   */
  collideCircle(
    x: number,
    z: number,
    radius: number,
    skipRuntimeId?: number,
    buildingsOnly?: boolean,
    /** Bridge railing counts: not for sight and cameras, which look over it. */
    rails?: boolean,
  ): { x: number; z: number; hit: boolean };
  /** The same for a car: a fence with a drawn panel does not stop it, it breaks. */
  collideCar(
    x: number,
    z: number,
    radius: number,
    buildingsOnly?: boolean,
  ): { x: number; z: number; hit: boolean };
  /** True when a fence that still stands is within `radius` of (x, z). */
  fenced(x: number, z: number, radius: number): boolean;
  /** Where the standing breakable things come from. */
  setThings(source: ThingSource | null): void;
  /** A car has broken the thing `key`: whoever walks passes here until it stands again. */
  openGap(key: string, box: GroundBox): void;
  closeGap(key: string): void;
  /**
   * Solid cars without a driver within `reach` of (x, z): package rows and cars left behind.
   * `visit` must not ask the collision itself.
   */
  forEachCar(x: number, z: number, reach: number, visit: CarVisitor): void;
  /** A parked car was shoved: it blocks, and is entered, at its new place from now on. */
  moveParked(index: number, x: number, z: number, yaw: number): void;
  /** True when a circle at (x, z) overlaps no solid building or parked car. */
  isClear(x: number, z: number, radius: number, skipRuntimeId?: number): boolean;
  /** Nearest package parked car whose footprint is within maxDist of (x, z); taken cars are skipped. */
  nearestParkedCar(x: number, z: number, maxDist: number): ParkedCarInfo | null;
  parkedCar(index: number): ParkedCarInfo | null;
  takeParked(index: number): void;
  releaseParked(index: number): void;
  isParkedTaken(index: number): boolean;
  /** A solid thing that is not in drive.json (render/city/things). */
  addSolid(box: GroundBox): void;
  /** A removable non-car solid obstacle (not yielded by `forEachCar`). */
  setSolid(id: number, box: GroundBox): void;
  removeSolid(id: number): void;
  addRuntime(id: number, box: GroundBox): void;
  setRuntime(id: number, box: GroundBox): void;
  removeRuntime(id: number): void;
  runtime(id: number): RuntimeBox | null;
  /** Takes away the railing the circle meets with at least the breaking speed. */
  breakRails(x: number, z: number, radius: number, vx: number, vz: number): RailBreak[];
  mendRail(id: number): void;
  /** True just outside a piece of railing that is broken: no deck carries a car there. */
  beyondBrokenRail(x: number, z: number): boolean;
  buildingCount(): number;
  parkedCount(): number;
  parkedSlotCount(): number;
}

export function createCityCollision(
  surface: CollisionSurface,
  initialProbe: NearProbe | null = null,
): CityCollision {
  const { terrain } = surface;
  const regionTerrain = surface.regionTerrain;
  const innerMaxX = terrain.x0 + terrain.n * terrain.cell;
  const innerMaxZ = terrain.z0 + terrain.n * terrain.cell;
  /** DEM height: the detailed city grid inside its rectangle, the region grid outside it. */
  const heightAt = (x: number, z: number): number => {
    const inside = x >= terrain.x0 && x <= innerMaxX && z >= terrain.z0 && z <= innerMaxZ;
    return terrainHeight(inside || !regionTerrain ? terrain : regionTerrain, x, z);
  };
  let nearProbe: NearProbe | null = initialProbe;
  const colliders: IndexedCollider[] = [];
  const buckets = new Map<number, number[]>();
  const key = (ix: number, iz: number): number => ix * BUCKET_KEY_STRIDE + iz;
  const addBoundsToBuckets = (
    index: number,
    minXWorld: number,
    minZWorld: number,
    maxXWorld: number,
    maxZWorld: number,
  ): void => {
    const minX = Math.floor(minXWorld / CELL);
    const maxX = Math.floor(maxXWorld / CELL);
    const minZ = Math.floor(minZWorld / CELL);
    const maxZ = Math.floor(maxZWorld / CELL);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const bucket = buckets.get(key(ix, iz));
        if (bucket) bucket.push(index);
        else buckets.set(key(ix, iz), [index]);
      }
    }
  };
  const addToBuckets = (index: number, box: GroundBox, pad: number): void => {
    const ex = Math.abs(box.ux) * box.hu + Math.abs(box.vx) * box.hv + pad;
    const ez = Math.abs(box.uz) * box.hu + Math.abs(box.vz) * box.hv + pad;
    addBoundsToBuckets(index, box.cx - ex, box.cz - ez, box.cx + ex, box.cz + ez);
  };
  const MAX_RADIUS = 3;
  const cellFrom = { minX: 0, minZ: 0, maxX: 0, maxZ: 0 };
  const cellTo = { minX: 0, minZ: 0, maxX: 0, maxZ: 0 };
  const writeCells = (box: GroundBox, out: typeof cellFrom): void => {
    const ex = Math.abs(box.ux) * box.hu + Math.abs(box.vx) * box.hv + MAX_RADIUS;
    const ez = Math.abs(box.uz) * box.hu + Math.abs(box.vz) * box.hv + MAX_RADIUS;
    out.minX = Math.floor((box.cx - ex) / CELL);
    out.maxX = Math.floor((box.cx + ex) / CELL);
    out.minZ = Math.floor((box.cz - ez) / CELL);
    out.maxZ = Math.floor((box.cz + ez) / CELL);
  };
  /** Moves a collider to the buckets of `box`; it still has its old place. */
  const changeBuckets = (index: number, old: GroundBox, box: GroundBox): void => {
    writeCells(old, cellFrom);
    writeCells(box, cellTo);
    const { minX, minZ, maxX, maxZ } = cellFrom;
    if (
      minX === cellTo.minX &&
      minZ === cellTo.minZ &&
      maxX === cellTo.maxX &&
      maxZ === cellTo.maxZ
    )
      return;
    for (let ix = minX; ix <= maxX; ix++)
      for (let iz = minZ; iz <= maxZ; iz++) {
        const bucket = buckets.get(key(ix, iz));
        const at = bucket ? bucket.indexOf(index) : -1;
        if (at >= 0) bucket!.splice(at, 1);
      }
    addToBuckets(index, box, MAX_RADIUS);
  };
  const buildingParts = parseBuildingParts(surface.buildingParts);
  let buildingCount = 0;
  const buildingRows = surface.regionBuildings
    ? [...surface.buildings, ...surface.regionBuildings]
    : surface.buildings;
  const rails = railRows(buildingRows, surface.railings ?? []);
  const brokenRails = new Set<number>();
  for (let rowIndex = 0; rowIndex < buildingRows.length; rowIndex++) {
    const row = buildingRows[rowIndex]!;
    const parts = buildingParts.get(rowIndex);
    if (parts && parts.length > 0) {
      for (const quad of parts) {
        const index = colliders.push({ kind: 'quad', quad }) - 1;
        addBoundsToBuckets(
          index,
          quad.minX - MAX_RADIUS,
          quad.minZ - MAX_RADIUS,
          quad.maxX + MAX_RADIUS,
          quad.maxZ + MAX_RADIUS,
        );
      }
      buildingCount++;
      continue;
    }
    if (row.length < 10) continue;
    const [ax, az, bx, bz, cx, cz, dx, dz] = row as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    let ux = bx - ax;
    let uz = bz - az;
    const ul = Math.hypot(ux, uz);
    let vx = dx - ax;
    let vz = dz - az;
    const vl = Math.hypot(vx, vz);
    const rail = rails.has(rowIndex);
    // Railing is thinner than any wall.
    if (ul < (rail ? 0.05 : 0.5) || vl < (rail ? 0.05 : 0.5)) continue;
    ux /= ul;
    uz /= ul;
    vx /= vl;
    vz /= vl;
    const box: IndexedBox = {
      kind: 'box',
      cx: (ax + bx + cx + dx) / 4,
      cz: (az + bz + cz + dz) / 4,
      ux,
      uz,
      vx,
      vz,
      hu: ul / 2,
      hv: vl / 2,
      parked: false,
      carIndex: -1,
      gated: false,
    };
    if (rail) box.rail = true;
    const index = colliders.push(box) - 1;
    addToBuckets(index, box, MAX_RADIUS);
    buildingCount++;
  }
  for (const row of surface.carStops ?? []) {
    const [ax, az, bx, bz, , , dx, dz] = row as [
      number,
      number,
      number,
      number,
      0,
      0,
      number,
      number,
    ];
    const ul = Math.hypot(bx - ax, bz - az);
    const vl = Math.hypot(dx - ax, dz - az);
    const box: IndexedBox = {
      kind: 'box',
      cx: (bx + dx) / 2,
      cz: (bz + dz) / 2,
      ux: (bx - ax) / ul,
      uz: (bz - az) / ul,
      vx: (dx - ax) / vl,
      vz: (dz - az) / vl,
      hu: ul / 2,
      hv: vl / 2,
      parked: false,
      carIndex: -1,
      gated: false,
      carOnly: true,
    };
    addToBuckets(colliders.push(box) - 1, box, MAX_RADIUS);
  }
  const fences = createFences((surface.regionFences ?? []) as number[][]);
  /** Row of a parked car → its place in `colliders`. */
  const parkedColliders = new Map<number, number>();
  const parkedCars: (ParkedCarInfo | null)[] = Array.isArray(surface.cars)
    ? surface.cars.map((row, index) => parseParkedCarRow(row, index))
    : [];
  const taken = new Set<number>();
  for (let i = 0; i < parkedCars.length; i++) {
    const info = parkedCars[i]!;
    if (!info) continue;
    const box: IndexedBox = {
      kind: 'box',
      ...info.box,
      parked: true,
      carIndex: i,
      gated: true,
    };
    const index = colliders.push(box) - 1;
    parkedColliders.set(i, index);
    addToBuckets(index, box, MAX_RADIUS);
  }
  const runtimeBoxes = new Map<number, GroundBox>();
  const solidBoxes = new Map<number, GroundBox>();
  const bridges = (surface.bridges ?? []).map(row => {
    const halfWidth = row[0] as number;
    const nested = row[1] as unknown;
    const flat = Array.isArray(nested) ? (nested as number[]) : row;
    const start = Array.isArray(nested) ? 0 : 1;
    const points: { x: number; z: number; h: number }[] = [];
    for (let i = start; i + 2 < flat.length; i += 3) {
      points.push({ x: flat[i]!, z: flat[i + 1]!, h: flat[i + 2]! });
    }
    return { halfWidth, points };
  });
  const deckAt = (x: number, z: number): number | null => {
    // Ice carries like a deck of a bridge that lies on the water.
    let best: number | null = iceAt(x, z);
    for (const bridge of bridges) {
      for (let i = 1; i < bridge.points.length; i++) {
        const a = bridge.points[i - 1]!;
        const b = bridge.points[i]!;
        const ex = b.x - a.x;
        const ez = b.z - a.z;
        const lengthSq = ex * ex + ez * ez;
        if (lengthSq < 1e-6) continue;
        const t = Math.min(Math.max(((x - a.x) * ex + (z - a.z) * ez) / lengthSq, 0), 1);
        const px = a.x + ex * t;
        const pz = a.z + ez * t;
        if (Math.hypot(x - px, z - pz) > bridge.halfWidth + 0.6) continue;
        const h = a.h + (b.h - a.h) * t;
        if (best === null || h > best) best = h;
      }
    }
    return best;
  };
  const walkHeight = (x: number, z: number): number => {
    const ground = heightAt(x, z);
    const deck = deckAt(x, z);
    return deck !== null && deck > ground ? deck : ground;
  };

  /** Indices of `colliders` around a point; one that spans buckets comes up once per bucket. */
  const nearby = (x: number, z: number, result: number[]): number[] => {
    result.length = 0;
    const ix = Math.floor(x / CELL);
    const iz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = buckets.get(key(ix + dx, iz + dz));
        if (bucket) for (const index of bucket) result.push(index);
      }
    }
    return result;
  };

  const seenCars = new Set<number>();
  const boxNear = (box: GroundBox, x: number, z: number, reach: number): boolean =>
    Math.abs(box.cx - x) <= reach + box.hu && Math.abs(box.cz - z) <= reach + box.hu;

  const pushed = { x: 0, z: 0 };
  /** Writes the pushed-out centre to `pushed`; false when the circle does not touch the box. */
  const resolveBox = (x: number, z: number, radius: number, b: GroundBox): boolean => {
    const dx = x - b.cx;
    const dz = z - b.cz;
    const lu = dx * b.ux + dz * b.uz;
    const lv = dx * b.vx + dz * b.vz;
    const cu = Math.min(Math.max(lu, -b.hu), b.hu);
    const cv = Math.min(Math.max(lv, -b.hv), b.hv);
    const px = b.cx + b.ux * cu + b.vx * cv;
    const pz = b.cz + b.uz * cu + b.vz * cv;
    const ex = x - px;
    const ez = z - pz;
    const distance = Math.hypot(ex, ez);
    if (distance >= radius) return false;
    if (distance > 1e-5) {
      pushed.x = px + (ex / distance) * radius;
      pushed.z = pz + (ez / distance) * radius;
      return true;
    }
    // The centre is inside: leave through the nearest face.
    const pu = b.hu - Math.abs(lu);
    const pv = b.hv - Math.abs(lv);
    if (pu < pv) {
      const side = lu >= 0 ? 1 : -1;
      pushed.x = b.cx + b.ux * side * (b.hu + radius) + b.vx * lv;
      pushed.z = b.cz + b.uz * side * (b.hu + radius) + b.vz * lv;
      return true;
    }
    const side = lv >= 0 ? 1 : -1;
    pushed.x = b.cx + b.ux * lu + b.vx * side * (b.hv + radius);
    pushed.z = b.cz + b.uz * lu + b.vz * side * (b.hv + radius);
    return true;
  };

  /** Reused by every query; a query never runs inside another one. */
  const around: number[] = [];
  const collideCircle = (
    startX: number,
    startZ: number,
    radius: number,
    skipRuntimeId?: number,
    buildingsOnly = false,
    withRails = !buildingsOnly,
    car = false,
  ): { x: number; z: number; hit: boolean } => {
    let x = startX;
    let z = startZ;
    let hitAny = false;
    for (let pass = 0; pass < 2; pass++) {
      let hit = false;
      // The list stays the one around the start of the pass, though pushes move the circle.
      for (const index of nearby(x, z, around)) {
        const entry = colliders[index]!;
        if (entry.kind === 'quad') {
          if (resolveQuad(entry.quad, x, z, radius, pushed)) {
            x = pushed.x;
            z = pushed.z;
            hit = true;
          }
          continue;
        }
        if ((entry.rail && (!withRails || entry.broken)) || (buildingsOnly && entry.parked))
          continue;
        if (entry.carOnly && !car) continue;
        // The probe walks over all tiles, so only a car that is touched asks it.
        if (!resolveBox(x, z, radius, entry)) continue;
        if (entry.parked) {
          if (taken.has(entry.carIndex)) continue;
          if (entry.gated && nearProbe && !nearProbe(entry.cx, entry.cz)) continue;
        }
        x = pushed.x;
        z = pushed.z;
        hit = true;
      }
      fences.forEach(x, z, radius, car, !buildingsOnly, box => {
        if (!resolveBox(x, z, radius, box)) return;
        x = pushed.x;
        z = pushed.z;
        hit = true;
      });
      for (const [id, box] of runtimeBoxes) {
        if (buildingsOnly || id === skipRuntimeId) continue;
        if (!resolveBox(x, z, radius, box)) continue;
        x = pushed.x;
        z = pushed.z;
        hit = true;
      }
      for (const box of solidBoxes.values()) {
        if (!resolveBox(x, z, radius, box)) continue;
        x = pushed.x;
        z = pushed.z;
        hit = true;
      }
      if (!hit) break;
      hitAny = true;
    }
    return { x, z, hit: hitAny };
  };

  return {
    terrain,
    heightAt,
    deckAt,
    walkHeight,
    bounds() {
      const grid = regionTerrain ?? terrain;
      const size = grid.n * grid.cell;
      return {
        minX: grid.x0,
        maxX: grid.x0 + size,
        minZ: grid.z0,
        maxZ: grid.z0 + size,
      };
    },
    setNearProbe(probe) {
      nearProbe = probe;
    },
    collideCircle,
    collideCar: (x, z, radius, buildingsOnly = false) =>
      collideCircle(x, z, radius, undefined, buildingsOnly, true, true),
    fenced(x, z, radius) {
      let found = false;
      fences.forEach(x, z, radius, false, true, () => void (found = true));
      return found;
    },
    setThings: fences.setThings,
    openGap: fences.openGap,
    closeGap: fences.closeGap,
    breakRails(x, z, radius, vx, vz) {
      const found: RailBreak[] = [];
      /** Where the car meets the iron first, and the way out. */
      let at: { x: number; z: number; outX: number; outZ: number } | null = null;
      for (const index of nearby(x, z, around)) {
        const entry = colliders[index]!;
        if (entry.kind !== 'box' || !entry.rail || entry.broken) continue;
        // A little wider than the car: break before the push-out stops it.
        if (!resolveBox(x, z, radius + 0.3, entry)) continue;
        const dx = pushed.x - x;
        const dz = pushed.z - z;
        const depth = Math.hypot(dx, dz);
        if (depth < 1e-6 || -(vx * dx + vz * dz) / depth < RAIL_BREAK_MPS) continue;
        const reach = Math.max(0, radius + 0.3 - depth);
        const outX = -dx / depth;
        const outZ = -dz / depth;
        at = { x: x + outX * reach, z: z + outZ * reach, outX, outZ };
        break;
      }
      if (!at) return found;
      // The hole must let the whole car through.
      for (const index of nearby(x, z, around)) {
        const entry = colliders[index]!;
        if (entry.kind !== 'box' || !entry.rail || entry.broken) continue;
        if (!resolveBox(at.x, at.z, radius + RAIL_HOLE_M, entry)) continue;
        entry.broken = { x: at.outX, z: at.outZ };
        brokenRails.add(index);
        found.push({ id: index, x: entry.cx, z: entry.cz });
      }
      return found;
    },
    mendRail(id) {
      const entry = colliders[id];
      if (entry?.kind === 'box') entry.broken = undefined;
      brokenRails.delete(id);
    },
    beyondBrokenRail(x, z) {
      for (const index of brokenRails) {
        const entry = colliders[index] as IndexedBox;
        const dx = x - entry.cx;
        const dz = z - entry.cz;
        const out = dx * entry.broken!.x + dz * entry.broken!.z;
        const along = Math.abs(dx * entry.ux + dz * entry.uz);
        if (out > 0 && out < 3 && along <= entry.hu + 0.5) return true;
      }
      return false;
    },
    isClear(x, z, radius, skipRuntimeId) {
      const result = collideCircle(x, z, radius, skipRuntimeId);
      return !result.hit || Math.hypot(result.x - x, result.z - z) < 1e-6;
    },
    nearestParkedCar(x, z, maxDist) {
      let best: ParkedCarInfo | null = null;
      let bestDistance = maxDist;
      const ix = Math.floor(x / CELL);
      const iz = Math.floor(z / CELL);
      const seen = new Set<number>();
      const reach = Math.ceil((maxDist + 5) / CELL);
      for (let dx = -reach; dx <= reach; dx++) {
        for (let dz = -reach; dz <= reach; dz++) {
          const bucket = buckets.get(key(ix + dx, iz + dz));
          if (!bucket) continue;
          for (const index of bucket) {
            const entry = colliders[index]!;
            if (entry.kind !== 'box' || !entry.parked || seen.has(entry.carIndex)) continue;
            seen.add(entry.carIndex);
            if (taken.has(entry.carIndex)) continue;
            if (entry.gated && nearProbe && !nearProbe(entry.cx, entry.cz)) continue;
            const d = boxDistance(entry, x, z);
            if (d > bestDistance) continue;
            const info = parkedCars[entry.carIndex];
            if (!info) continue;
            bestDistance = d;
            best = info;
          }
        }
      }
      if (bestDistance > maxDist) return null;
      return best;
    },
    forEachCar(x, z, reach, visit) {
      for (const [id, box] of runtimeBoxes) if (boxNear(box, x, z, reach)) visit('left', id, box);
      seenCars.clear();
      for (const index of nearby(x, z, around)) {
        const entry = colliders[index]!;
        if (entry.kind !== 'box' || !entry.parked || !boxNear(entry, x, z, reach)) continue;
        if (seenCars.has(entry.carIndex) || taken.has(entry.carIndex)) continue;
        seenCars.add(entry.carIndex);
        if (nearProbe && !nearProbe(entry.cx, entry.cz)) continue;
        visit('parked', entry.carIndex, entry);
      }
    },
    moveParked(index, x, z, yaw) {
      const info = parkedCars[index];
      const place = parkedColliders.get(index);
      if (!info || place === undefined) return;
      info.x = x;
      info.z = z;
      info.yaw = yaw;
      info.box = boxFromPose(x, z, yaw, info.length / 2, info.width / 2);
      const collider = colliders[place] as IndexedBox;
      changeBuckets(place, collider, info.box);
      Object.assign(collider, info.box);
    },
    parkedCar: index => parkedCars[index] ?? null,
    takeParked(index) {
      taken.add(index);
    },
    releaseParked(index) {
      taken.delete(index);
    },
    isParkedTaken: index => taken.has(index),
    addSolid(box) {
      const solid = { kind: 'box', ...box, parked: false, carIndex: -1, gated: false } as const;
      addToBuckets(colliders.push(solid) - 1, box, MAX_RADIUS);
    },
    setSolid(id, box) {
      solidBoxes.set(id, box);
    },
    removeSolid(id) {
      solidBoxes.delete(id);
    },
    addRuntime(id, box) {
      runtimeBoxes.set(id, box);
    },
    setRuntime(id, box) {
      runtimeBoxes.set(id, box);
    },
    removeRuntime(id) {
      runtimeBoxes.delete(id);
    },
    runtime: id => {
      const box = runtimeBoxes.get(id);
      return box ? { id, box } : null;
    },
    buildingCount: () => buildingCount,
    parkedCount: () => parkedCars.filter(info => info !== null).length,
    parkedSlotCount: () => parkedCars.length,
  };
}

/** Valid parked rows of a surface in the same index order the collision index uses. */
export function readParkedCars(cars: unknown): (ParkedCarInfo | null)[] {
  return Array.isArray(cars) ? cars.map((row, index) => parseParkedCarRow(row, index)) : [];
}

/** Convenience: half extents of a driven car kind for collision and exit placement. */
export function carHalfExtents(
  kind: CarKind,
  model?: string,
): { halfLength: number; halfWidth: number } {
  const size = carDimensions(kind, model);
  return { halfLength: size.length / 2, halfWidth: size.width / 2 };
}
