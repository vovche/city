// Shared 2D collision and terrain queries for the Okhtyrka city: the driving car, the walker
// and the exit placement search all read the same building OBBs, tight convex parts,
// parked-car rows and terrain grid.
import { AT_HOME } from '../app/town';
import { fitHandrail, footbridges, fitsDeck, HANDRAIL_M } from './footbridges';
import { boxContact, createContact } from '../destruction/box-contact';
import { CONTACT_EPS_M, resolveBodyQuad } from './body-contact';
import { PERSON_HEIGHT, type ImpactPose } from './impact-geometry';
import { iceAt } from '../season/ice';
import { OVERHEAD_M, readBridges } from '../traffic/bridge-height';
import { carDimensions, type CarKind } from '../traffic/car-model';
import { indexSupports, type Support } from './context/support';
import { createFences, type FenceSource, type ThingSource } from './fences';
import { RAIL_BREAK_MPS, RAIL_POST_M, railRows } from './rail-colliders';
import { parseBuildingParts, resolveQuad } from './drive-parts';
import {
  bucketKey,
  cellAt,
  overlapsBoxBounds,
  overlapsQuadBounds,
  CELL_M,
  PADDING_M,
  createCollisionGrid,
  type IndexedBox,
} from './collision-grid';
import { terrainHeight, type TerrainGrid } from './terrain-grid';

export { terrainHeight, type TerrainGrid };

/** Whatever a city collision query needs from drive.json. */
export interface CollisionSurface {
  supports?: Support[];
  terrain: TerrainGrid;
  /** Outer 15.6 km region DEM; outside the inner terrain rectangle it replaces `terrain`. */
  regionTerrain?: TerrainGrid;
  /** Four corners, foot, top; an eleventh value of 1 lets who is above or below it pass. */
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

/** A car through a railing takes what is this far past its own radius, m. */
const RAIL_HOLE_M = 0.6;
/** Hit railing a little before reaching the push-out, m. */
const RAIL_CONTACT_M = 0.3;
/** Allow for the end of the car when searching beyond the padded cells, m. */
const PARKED_MARGIN_M = 5;
/** A railing whose top is this far over the feet stands on a deck overhead, m: a person and it. */
const RAIL_OVER_WALKER_M = PERSON_HEIGHT + 1.05;
/** Lower than this under the top of a wall one still runs into it, m. */
const OVER_WALL_M = 0.3;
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

/** A piece of bridge railing a car has just gone through. */
export interface RailBreak {
  id: number;
  x: number;
  z: number;
}

/** `parked`: the row index of a package car; `left`: the id of a car the player got out of. */
export type CarVisitor = (source: 'parked' | 'left', id: number, box: Readonly<GroundBox>) => void;

export interface RuntimeBox {
  id: number;
  box: GroundBox;
}

export interface WalkingVehicle {
  to: ImpactPose;
  length: number;
  width: number;
  height: number;
}

export interface CityCollision {
  readonly terrain: TerrainGrid;
  /** DEM height at (x, z), m. */
  heightAt(x: number, z: number): number;
  /** Bridge deck height over (x, z), or null off the decks; used for walking across bridges. */
  deckAt(x: number, z: number): number | null;
  /**
   * Walkable surface height: the DEM or the bridge deck above it, m. `from`, the height of who
   * asks, leaves out the decks that pass overhead.
   */
  walkHeight(x: number, z: number, from?: number): number;
  bounds(): { minX: number; maxX: number; minZ: number; maxZ: number };
  setNearProbe(probe: NearProbe | null): void;
  /** Live vehicle bodies are obstacles to walkers without changing driving contacts. */
  setWalkingVehicles(vehicles: readonly WalkingVehicle[]): void;
  collideVehicles(
    x: number,
    y: number,
    z: number,
    radius: number,
  ): { x: number; z: number; hit: boolean };
  /**
   * Pushes a circle out of every nearby building and solid car; hit reports a push. With
   * `buildingsOnly` cars do not count: the caller lets them be shoved instead.
   * A moving solid can pass its own runtime id when probing the next step.
   */
  collideCircle(
    x: number,
    z: number,
    radius: number,
    skipRuntimeId?: number,
    buildingsOnly?: boolean,
    /** Bridge railing counts: not for sight and cameras, which look over it. */
    rails?: boolean,
    /** Height of the feet or wheels: the railing of a deck overhead does not count. */
    level?: number,
  ): { x: number; z: number; hit: boolean };
  /** Resolve the whole oriented vehicle, ignoring shoveable cars when handled separately. */
  collideBody(
    box: GroundBox,
    buildingsOnly?: boolean,
    footbridgeWidth?: number,
    level?: number,
  ): { x: number; z: number; hit: boolean };
  /** True when a fence that still stands is within `radius` of (x, z). */
  fenced(x: number, z: number, radius: number): boolean;
  visitFences(x: number, z: number, radius: number, visit: (box: GroundBox) => void): void;
  /** Where the standing breakable things come from. */
  thingsNear: ThingSource;
  ledgesNear?: ThingSource;
  /** A single actor passing the confirmed contact. Never changes the world's solids. */
  contactClear(x: number, z: number, radius: number, contact: GroundBox, feetY?: number): boolean;
  /** No wall and no village fence but the one of the panel `over`, up to `asideM` from its line. */
  wallsClear(x: number, z: number, radius: number, over: GroundBox, asideM: number): boolean;
  setThings(source: ThingSource | null): void;
  /** A car has broken the thing `key`: whoever walks passes here until it stands again. */
  openGap(key: string, box: GroundBox): void;
  closeGap(key: string): void;
  /**
   * Solid cars without a driver within `reach` of (x, z): package rows and cars left behind.
   * `visit` must not ask the collision itself.
   */
  forEachCar(x: number, z: number, reach: number, visit: CarVisitor): void;
  /** Replace the parking slot dimensions with the scaled model's footprint. */
  fitParked(index: number, length: number, width: number): void;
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
  /** Takes away the railing the body meets with at least the breaking speed. */
  breakRails(body: GroundBox, vx: number, vz: number, level?: number): RailBreak[];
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
  surveyFences?: FenceSource,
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
  const grid = createCollisionGrid();
  const { colliders } = grid;
  const buildingParts = parseBuildingParts(surface.buildingParts);
  let buildingCount = 0;
  const buildingRows = surface.regionBuildings
    ? [...surface.buildings, ...surface.regionBuildings]
    : surface.buildings;
  const spans = footbridges(surface.carStops, surface.bridges);
  const ledges = new Map<GroundBox, number[]>();
  const fixedRails = new Set<GroundBox>();
  const railTops = new Map<number, number>();
  const rails = railRows(buildingRows, surface.railings ?? [], railTops);
  const brokenRails = new Set<number>();
  for (let rowIndex = 0; rowIndex < buildingRows.length; rowIndex++) {
    const row = buildingRows[rowIndex]!;
    const parts = buildingParts.get(rowIndex);
    if (parts && parts.length > 0) {
      for (const quad of parts) grid.add({ kind: 'quad', quad });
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
    if (!rail && spans.length && fitHandrail(box, spans)) fixedRails.add(box);
    else if (!rail && row[9]! - row[8]! <= 3) ledges.set(box, row);
    if (rail) {
      // Map corners are centimetre-rounded. The short (18 cm) side makes a poor
      // normal and skews a long panel across its neighbours at the joints.
      const side = ux * vz - uz * vx < 0 ? -1 : 1;
      box.vx = -uz * side;
      box.vz = ux * side;
      box.rail = true;
      box.railTop = railTops.get(rowIndex)!;
    }
    if (row[10] === 1) box.span = { bottom: row[8]!, top: row[9]! };
    grid.add(box);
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
    grid.add(box);
  }
  const supports = surface.supports?.length ? indexSupports(surface.supports) : null;
  const fences = createFences((surface.regionFences ?? []) as number[][], surveyFences);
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
    parkedColliders.set(i, grid.add(box));
  }
  const runtimeBoxes = new Map<number, GroundBox>();
  const solidBoxes = new Map<number, GroundBox>();
  const walkingBuckets = new Map<number, { box: GroundBox; bottom: number; top: number }[]>();
  const bridges = readBridges(surface.bridges);
  const deckAt = (x: number, z: number, from?: number): number | null => {
    // Ice carries the walker where it rises above a ramp.
    const ice = iceAt(x, z),
      deck = bridges.heightAt(x, z, from);
    return ice === null ? deck : deck === null ? ice : Math.max(ice, deck);
  };
  const walkHeight = (x: number, z: number, from?: number): number => {
    const ground = heightAt(x, z);
    const deck = deckAt(x, z, from);
    return deck !== null && deck > ground ? deck : ground;
  };

  const seenCars = new Set<number>();
  const boxNear = (box: GroundBox, x: number, z: number, reach: number): boolean =>
    Math.abs(box.cx - x) <= reach + box.hu && Math.abs(box.cz - z) <= reach + box.hu;

  const pushed = { x: 0, z: 0 };
  /** Writes the pushed-out centre to `pushed`; false when the circle does not touch the box. */
  const resolveBox = (x: number, z: number, radius: number, b: GroundBox): boolean => {
    const dx = x - b.cx;
    const dz = z - b.cz;
    if (!overlapsBoxBounds(b, dx, dz, radius)) return false;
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

  const contact = createContact();
  // Circles (people, cameras) and vehicles share candidate order, tile gates and fence rules.
  const resolve = (
    startX: number,
    startZ: number,
    radius: number,
    skipRuntimeId?: number,
    buildingsOnly = false,
    withRails = !buildingsOnly,
    body?: GroundBox,
    crossing?: GroundBox,
    feetY = -Infinity,
    footbridgeWidth?: number,
    asideM?: number,
    level = Infinity,
  ): { x: number; z: number; hit: boolean } => {
    let x = startX;
    let z = startZ;
    const atCenter = (box: GroundBox) => {
      box.cx = x;
      box.cz = z;
      return box;
    };
    const touch = (box: GroundBox): boolean => {
      if (!body) return resolveBox(x, z, radius, box);
      if (!overlapsBoxBounds(box, x - box.cx, z - box.cz, radius)) return false;
      if (!boxContact(atCenter(body), box, 0, 0, contact) || contact.depth <= CONTACT_EPS_M)
        return false;
      pushed.x = x + contact.depth * contact.nx;
      pushed.z = z + contact.depth * contact.nz;
      return true;
    };
    let hitAny = false;
    for (let pass = 0; pass < 2; pass++) {
      let hit = false;
      // The list stays the one around the start of the pass, though pushes move the centre.
      for (const index of grid.nearby(x, z, radius)) {
        const entry = colliders[index]!;
        if (entry.kind === 'quad') {
          if (
            overlapsQuadBounds(entry.quad, x, z, radius) &&
            (body
              ? resolveBodyQuad(atCenter(body), entry.quad, pushed)
              : resolveQuad(entry.quad, x, z, radius, pushed))
          ) {
            x = pushed.x;
            z = pushed.z;
            hit = true;
          }
          continue;
        }
        if (
          (entry.rail &&
            (!withRails ||
              entry.broken ||
              feetY >= entry.railTop! ||
              entry.railTop! > level + (body ? OVERHEAD_M : RAIL_OVER_WALKER_M))) ||
          (buildingsOnly && entry.parked)
        )
          continue;
        if (
          entry.carOnly &&
          (!body ||
            (footbridgeWidth !== undefined &&
              fitsDeck(entry, atCenter(body), spans, footbridgeWidth)))
        )
          continue;
        if (
          entry.span &&
          level < Infinity &&
          (level > entry.span.top - OVER_WALL_M || level + PERSON_HEIGHT < entry.span.bottom)
        )
          continue;
        if (entry === crossing && (fixedRails.has(entry) || ledges.has(entry))) continue;
        // The probe walks over all tiles, so only a car that is touched asks it.
        if (!touch(entry)) continue;
        if (entry.parked) {
          if (taken.has(entry.carIndex)) continue;
          if (entry.gated && nearProbe && !nearProbe(entry.cx, entry.cz)) continue;
        }
        x = pushed.x;
        z = pushed.z;
        hit = true;
      }
      fences.forEach(
        x,
        z,
        radius,
        !!body,
        !buildingsOnly,
        box => {
          if (!touch(box)) return;
          x = pushed.x;
          z = pushed.z;
          hit = true;
        },
        crossing,
        asideM,
      );
      for (const [id, box] of runtimeBoxes) {
        if (buildingsOnly || id === skipRuntimeId) continue;
        if (!touch(box)) continue;
        x = pushed.x;
        z = pushed.z;
        hit = true;
      }
      const skip = skipRuntimeId === undefined ? undefined : solidBoxes.get(skipRuntimeId);
      for (const box of solidBoxes.values()) {
        if (box === skip) continue;
        if (!touch(box)) continue;
        x = pushed.x;
        z = pushed.z;
        hit = true;
      }
      if (!hit) break;
      hitAny = true;
    }
    return { x, z, hit: hitAny };
  };

  const collideCircle: CityCollision['collideCircle'] = (x, z, radius, skip, only, rails, level) =>
    resolve(
      x,
      z,
      radius,
      skip,
      only,
      rails,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      level,
    );

  const collideVehicles: CityCollision['collideVehicles'] = (startX, y, startZ, radius) => {
    let x = startX;
    let z = startZ;
    let hit = false;
    const push = (box: GroundBox, gated = false): void => {
      if (!resolveBox(x, z, radius, box)) return;
      if (gated && nearProbe && !nearProbe(box.cx, box.cz)) return;
      x = pushed.x;
      z = pushed.z;
      hit = true;
    };
    for (let pass = 0; pass < 2; pass++) {
      const beforeX = x;
      const beforeZ = z;
      if (grid.mayTouchCar(x, z, radius)) {
        for (const index of grid.nearbyCars(x, z)) {
          const entry = colliders[index] as IndexedBox;
          if (!taken.has(entry.carIndex)) push(entry, entry.gated);
        }
      }
      if (runtimeBoxes.size) for (const box of runtimeBoxes.values()) push(box);
      const bodies = walkingBuckets.get(cellAt(x, z));
      if (bodies) {
        for (const body of bodies) {
          if (y < body.top && y + PERSON_HEIGHT > body.bottom) push(body.box);
        }
      }
      if (x === beforeX && z === beforeZ) break;
    }
    return { x, z, hit };
  };

  return {
    terrain,
    heightAt,
    deckAt,
    walkHeight,
    bounds() {
      // Another town ends where its streets do: its country is only a view.
      const dem = (AT_HOME && regionTerrain) || terrain;
      const size = dem.n * dem.cell;
      return {
        minX: dem.x0,
        maxX: dem.x0 + size,
        minZ: dem.z0,
        maxZ: dem.z0 + size,
      };
    },
    setNearProbe(probe) {
      nearProbe = probe;
    },
    collideCircle,
    collideVehicles,
    setWalkingVehicles(vehicles) {
      walkingBuckets.clear();
      for (const { to, length, width, height } of vehicles) {
        const box = boxFromPose(to.x, to.z, to.yaw, length / 2, width / 2);
        const body = { box, bottom: to.y - 0.12, top: to.y + height };
        const reach = Math.hypot(box.hu, box.hv) + PADDING_M;
        for (
          let ix = Math.floor((to.x - reach) / CELL_M);
          ix <= Math.floor((to.x + reach) / CELL_M);
          ix++
        )
          for (
            let iz = Math.floor((to.z - reach) / CELL_M);
            iz <= Math.floor((to.z + reach) / CELL_M);
            iz++
          ) {
            const id = bucketKey(ix, iz);
            const bucket = walkingBuckets.get(id);
            if (bucket) bucket.push(body);
            else walkingBuckets.set(id, [body]);
          }
      }
    },
    collideBody: (box, buildingsOnly = false, footbridgeWidth, level) =>
      resolve(
        box.cx,
        box.cz,
        Math.hypot(box.hu, box.hv),
        undefined,
        buildingsOnly,
        true,
        {
          ...box,
        },
        undefined,
        undefined,
        footbridgeWidth,
        undefined,
        level,
      ),
    visitFences: (x, z, r, visit) => fences.forEach(x, z, r, false, true, visit),
    fenced(x, z, radius) {
      let found = false;
      fences.forEach(x, z, radius, false, true, () => void (found = true));
      return found;
    },
    ledgesNear(x, z, r, visit) {
      for (const index of grid.nearby(x, z, r)) {
        const box = colliders[index]!;
        if (box.kind !== 'box') continue;
        const row = ledges.get(box);
        if (row && boxDistance(box, x, z) <= r)
          visit({ kind: 'ledge', box, minY: row[8]!, maxY: row[9]! });
      }
    },
    thingsNear(x, z, r, visit) {
      fences.nearby(x, z, r, visit);
      supports?.(x, z, r, visit);
      for (const box of fixedRails) {
        if (!overlapsBoxBounds(box, x - box.cx, z - box.cz, r)) continue;
        const along = Math.max(
          -box.hu,
          Math.min(box.hu, (x - box.cx) * box.ux + (z - box.cz) * box.uz),
        );
        const minY = bridges.heightAt(box.cx + along * box.ux, box.cz + along * box.uz);
        if (minY !== null) visit({ kind: 'rail', box, minY, maxY: minY + HANDRAIL_M });
      }
      for (const index of grid.nearbyRails(x, z, r)) {
        const box = colliders[index] as IndexedBox;
        if (box.broken || !overlapsBoxBounds(box, x - box.cx, z - box.cz, r)) continue;
        visit({ kind: 'rail', box, minY: box.railTop! - RAIL_POST_M, maxY: box.railTop! });
      }
    },
    contactClear: (x, z, r, contact, feetY) =>
      !resolve(x, z, r, undefined, false, true, undefined, contact, feetY).hit,
    wallsClear: (x, z, r, over, asideM) =>
      !resolve(x, z, r, undefined, true, false, undefined, over, undefined, undefined, asideM).hit,
    setThings: fences.setThings,
    openGap: fences.openGap,
    closeGap: fences.closeGap,
    breakRails(body, vx, vz, level = Infinity) {
      const found: RailBreak[] = [];
      const reach = Math.hypot(body.hu, body.hv);
      const candidates = grid.nearbyRails(body.cx, body.cz, reach + RAIL_CONTACT_M);
      if (!candidates.length) return found;
      const probe = { ...body, hu: body.hu + RAIL_CONTACT_M, hv: body.hv + RAIL_CONTACT_M };
      for (const index of candidates) {
        const entry = colliders[index]!;
        if (entry.kind !== 'box' || !entry.rail || entry.broken) continue;
        if (entry.railTop! > level + OVERHEAD_M) continue;
        if (!boxContact(probe, entry, vx, vz, contact)) continue;
        const { nx, nz, x, z } = contact;
        if (-(vx * nx + vz * nz) < RAIL_BREAK_MPS) continue;
        // Allow the full projection along the railing through the hole.
        const span =
          body.hu * Math.abs(body.ux * nz - body.uz * nx) +
          body.hv * Math.abs(body.vx * nz - body.vz * nx);
        for (const id of candidates) {
          const piece = colliders[id]!;
          if (piece.kind !== 'box' || !piece.rail || piece.broken) continue;
          if (!resolveBox(x, z, span + RAIL_HOLE_M, piece)) continue;
          piece.broken = { x: -nx, z: -nz };
          brokenRails.add(id);
          found.push({ id, x: piece.cx, z: piece.cz });
        }
        break;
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
      if (!grid.mayTouchCar(x, z, maxDist)) return null;
      let best: ParkedCarInfo | null = null;
      let bestDistance = maxDist;
      const reach = Math.ceil((maxDist + PARKED_MARGIN_M) / CELL_M);
      seenCars.clear();
      for (const index of grid.nearbyCars(x, z, reach)) {
        const entry = colliders[index] as IndexedBox;
        if (!overlapsBoxBounds(entry, x - entry.cx, z - entry.cz, bestDistance)) continue;
        if (seenCars.has(entry.carIndex) || taken.has(entry.carIndex)) continue;
        seenCars.add(entry.carIndex);
        const d = boxDistance(entry, x, z);
        if (d > bestDistance) continue;
        if (entry.gated && nearProbe && !nearProbe(entry.cx, entry.cz)) continue;
        const info = parkedCars[entry.carIndex];
        if (!info) continue;
        bestDistance = d;
        best = info;
      }
      return best;
    },
    forEachCar(x, z, reach, visit) {
      for (const [id, box] of runtimeBoxes) if (boxNear(box, x, z, reach)) visit('left', id, box);
      seenCars.clear();
      for (const index of grid.nearbyCars(x, z)) {
        const entry = colliders[index]!;
        if (entry.kind !== 'box' || !entry.parked || !boxNear(entry, x, z, reach)) continue;
        if (seenCars.has(entry.carIndex) || taken.has(entry.carIndex)) continue;
        seenCars.add(entry.carIndex);
        if (nearProbe && !nearProbe(entry.cx, entry.cz)) continue;
        visit('parked', entry.carIndex, entry);
      }
    },
    fitParked(index, length, width) {
      const info = parkedCars[index];
      const place = parkedColliders.get(index);
      if (!info || place === undefined) return;
      info.length = length;
      info.width = width;
      info.box = { ...info.box, hu: length / 2, hv: width / 2 };
      grid.moveParked(place, info.box);
    },
    moveParked(index, x, z, yaw) {
      const info = parkedCars[index];
      const place = parkedColliders.get(index);
      if (!info || place === undefined) return;
      info.x = x;
      info.z = z;
      info.yaw = yaw;
      info.box = boxFromPose(x, z, yaw, info.length / 2, info.width / 2);
      grid.moveParked(place, info.box);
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
      grid.add(solid);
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
