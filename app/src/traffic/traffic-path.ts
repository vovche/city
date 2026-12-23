// Pure Okhtyrka traffic: cars drive `drive.json` roads in the right-hand lane and U-turn at the
// ends. No Babylon imports: road parsing, lanes, terrain/bridge height, culling and crossing
// stops are testable alone.
import { MIN_IMPACT_SPEED_MPS, type ImpactPoint, type MovingBody } from '../drive/impact-geometry';
import { readBridges } from './bridge-height';
import { ARM_STOP_GAP_M, createArmScanner, type TrafficObstacles } from './traffic-arms';
import {
  LANE_OFFSET_M,
  WALKER_BRAKE_MPS2,
  contactShare,
  createWalkerScanner,
  inBumperZone,
  lanePose,
  type LanePose,
} from './traffic-walker';

export { LANE_OFFSET_M } from './traffic-walker';
export type { TrafficObstacles } from './traffic-arms';
export const TRAFFIC_CAR_COUNT = 48;
export const MIN_SPEED_MPS = 9;
export const MAX_SPEED_MPS = 14;
/** Cars farther than this from the camera are neither drawn nor advanced, m (horizontal). */
export const VISIBLE_RADIUS_M = 900;
/** Asphalt sits a few centimetres above the DEM, like the drive-mode car. */
export const ROAD_LIFT_M = 0.2;
/** Paint slots; traffic.ts provides one merged template per slot. */
export const TRAFFIC_COLOR_COUNT = 3;
/** Short ways would restart every few metres; they are not worth a traffic slot. */
const MIN_ROAD_LENGTH_M = 60;
/** Consecutive OSM vertices closer than this are one point, m. */
const MIN_SEGMENT_M = 0.05;
/** Ground speed of the U-turn at a road end, m/s. */
const TURN_SPEED_MPS = 4;
/** Comfortable acceleration and braking of a car, m/s². */
const ACCEL_MPS2 = 3;
const BRAKE_MPS2 = 5;
/** Below this room a braking car rests instead of creeping forever, m. */
const WALKER_REST_M = 0.05;
/** Body size until the traffic layer assigns a model, m. */
const DEFAULT_LENGTH_M = 4.5;
const DEFAULT_WIDTH_M = 1.9;
const DEFAULT_HEIGHT_M = 1.5;
/** Fixed so every client and every test builds the same road/colour/speed assignment. */
const SHUFFLE_SEED = 0x57a3c1;

export interface TrafficPoint {
  x: number;
  z: number;
}

/** The `terrain` block of `drive.json`: a regular DEM grid with n cells and n + 1 samples. */
export interface TrafficTerrain {
  x0: number;
  z0: number;
  cell: number;
  n: number;
  heights: number[][];
}

/** The slice of `drive.json` traffic needs; `roads` stays unknown until it is parsed. */
export interface TrafficSurface {
  terrain: TrafficTerrain;
  /** Outer 15.6 km region DEM, used outside the city terrain rectangle. */
  regionTerrain?: TrafficTerrain;
  /** [kind, [[x,z], …]][] from the package; absent in older packages. */
  roads?: unknown;
  /** Low-detail outer-region roads, same shape as `roads`. */
  regionRoads?: unknown;
  /** `drive.json` bridge decks `[halfWidth, x, z, h, …][]`; traffic rides on top of them. */
  bridges?: unknown;
}

export interface Road {
  kind: string;
  points: TrafficPoint[];
  /** Distance from the first point to each point, m. */
  cumulative: number[];
  length: number;
}

export interface RoadSample extends TrafficPoint {
  /** Unit direction of the current segment. */
  fx: number;
  fz: number;
}

export interface TrafficCar {
  /** Index into `TrafficPath.roads`. */
  road: number;
  /** Distance along the road polyline, m, in 0…road.length; the car U-turns at both ends. */
  distance: number;
  /** +1 towards the last point, −1 towards the first. */
  direction: 1 | -1;
  /** 0 on the road; 0…π while swinging round the end of the road. */
  turn: number;
  /** Cruising speed, m/s. */
  speed: number;
  /** Actual speed, m/s: below `speed` while braking for an arm or after a stop. */
  currentSpeed: number;
  /** 0…TRAFFIC_COLOR_COUNT − 1; traffic.ts maps it to a paint material. */
  color: number;
  x: number;
  y: number;
  z: number;
  /** Babylon yaw for a mesh whose nose points at −z. */
  yaw: number;
  /** Within VISIBLE_RADIUS_M of the camera at the last update. */
  active: boolean;
  cameraDistance: number;
  /** Body size used to stop before or at a walker; traffic.ts sets the model dimensions, m. */
  length: number;
  width: number;
  height: number;
  /** Resting until the walker leaves the bumper zone. */
  held: boolean;
}

export interface TrafficPath {
  readonly roads: readonly Road[];
  readonly cars: readonly TrafficCar[];
  /** Advances visible cars and re-evaluates visibility; dt in seconds. Cars stop for `walker`. */
  update(dt: number, camera: TrafficPoint, walker?: ImpactPoint | null): void;
  /** Lowered level-crossing arms the cars must stop for; null clears them. */
  setObstacles(obstacles: TrafficObstacles | null): void;
}

/** Bilinear DEM height, clamped to the grid; a malformed grid reads as 0. */
export function terrainHeightAt(terrain: TrafficTerrain, x: number, z: number): number {
  const gx = (x - terrain.x0) / terrain.cell;
  const gz = (z - terrain.z0) / terrain.cell;
  const ix = Math.min(Math.max(Math.floor(gx), 0), terrain.n - 1);
  const iz = Math.min(Math.max(Math.floor(gz), 0), terrain.n - 1);
  const fx = Math.min(Math.max(gx - ix, 0), 1);
  const fz = Math.min(Math.max(gz - iz, 0), 1);
  const row0 = terrain.heights[iz];
  const row1 = terrain.heights[iz + 1];
  if (!row0 || !row1) return 0;
  const h00 = row0[ix];
  const h01 = row0[ix + 1];
  const h10 = row1[ix];
  const h11 = row1[ix + 1];
  if (h00 === undefined || h01 === undefined || h10 === undefined || h11 === undefined) return 0;
  const height = (h00 * (1 - fx) + h01 * fx) * (1 - fz) + (h10 * (1 - fx) + h11 * fx) * fz;
  return Number.isFinite(height) ? height : 0;
}

/** DEM height on the city grid inside its bounds, or the outer-region grid beyond it. */
export function surfaceHeightAt(
  terrain: TrafficTerrain,
  regionTerrain: TrafficTerrain | undefined,
  x: number,
  z: number,
): number {
  if (regionTerrain) {
    const maxX = terrain.x0 + terrain.n * terrain.cell;
    const maxZ = terrain.z0 + terrain.n * terrain.cell;
    const inside = x >= terrain.x0 && x <= maxX && z >= terrain.z0 && z <= maxZ;
    if (!inside) return terrainHeightAt(regionTerrain, x, z);
  }
  return terrainHeightAt(terrain, x, z);
}

/** Tolerant `roads` reader: drops malformed rows, duplicate points and unusably short ways. */
export function readRoads(value: unknown): Road[] {
  if (!Array.isArray(value)) return [];
  const roads: Road[] = [];
  for (const row of value) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const kind = row[0];
    const rawPoints = row[1];
    if (typeof kind !== 'string' || !Array.isArray(rawPoints)) continue;
    const points: TrafficPoint[] = [];
    for (const item of rawPoints) {
      if (!Array.isArray(item) || item.length < 2) continue;
      const x = item[0];
      const z = item[1];
      if (typeof x !== 'number' || typeof z !== 'number') continue;
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      const last = points[points.length - 1];
      if (last && Math.hypot(x - last.x, z - last.z) < MIN_SEGMENT_M) continue;
      points.push({ x, z });
    }
    if (points.length < 2) continue;
    const cumulative = [0];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      cumulative.push(cumulative[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
    }
    const length = cumulative[cumulative.length - 1]!;
    if (length < MIN_ROAD_LENGTH_M) continue;
    roads.push({ kind, points, cumulative, length });
  }
  return roads;
}

/** Writes the centre-line point and unit forward at `distance` into `out`, clamped to the road. */
export function sampleRoad(road: Road, distance: number, out: RoadSample): void {
  const clamped = Math.min(Math.max(distance, 0), road.length);
  let low = 0;
  let high = road.cumulative.length - 2;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (road.cumulative[middle]! <= clamped) low = middle;
    else high = middle - 1;
  }
  const a = road.points[low]!;
  const b = road.points[low + 1]!;
  const start = road.cumulative[low]!;
  const startToEnd = road.cumulative[low + 1]! - start;
  const t = startToEnd > 1e-9 ? Math.min(Math.max((clamped - start) / startToEnd, 0), 1) : 0;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  out.x = a.x + dx * t;
  out.z = a.z + dz * t;
  out.fx = length > 1e-9 ? dx / length : 0;
  out.fz = length > 1e-9 ? dz / length : -1;
}

/** Convenience wrapper for tests and tools; per-frame code reuses one sample object. */
export function roadSampleAt(road: Road, distance: number): RoadSample {
  const out: RoadSample = { x: 0, z: 0, fx: 0, fz: 0 };
  sampleRoad(road, distance, out);
  return out;
}

/** Deterministic 32-bit PRNG (mulberry32), so road and speed assignment never varies by client. */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Places `count` cars on distinct roads (repeating roads only when there are fewer than cars),
 * with deterministic start offsets, speeds and colours. Cars brake for a walker ahead but can
 * still hit someone who appears too close to stop.
 */
export function createTrafficPath(surface: TrafficSurface, count = TRAFFIC_CAR_COUNT): TrafficPath {
  const roads = readRoads([
    ...(Array.isArray(surface.roads) ? surface.roads : []),
    ...(Array.isArray(surface.regionRoads) ? surface.regionRoads : []),
  ]);
  const cars: TrafficCar[] = [];
  const sample: RoadSample = { x: 0, z: 0, fx: 0, fz: 0 };
  const bridges = readBridges(surface.bridges);
  const scanner = createArmScanner();
  let obstacles: TrafficObstacles | null = null;
  const pose: LanePose = { x: 0, z: 0, hx: 0, hz: 0 };
  const heightAt = (x: number, z: number): number => {
    const ground = surfaceHeightAt(surface.terrain, surface.regionTerrain, x, z) + ROAD_LIFT_M;
    const deck = bridges.heightAt(x, z);
    return deck === null ? ground : Math.max(ground, deck);
  };
  const walkerScanner = createWalkerScanner(heightAt);
  const place = (car: TrafficCar): void => {
    lanePose(roads[car.road]!, car.distance, car.direction, car.turn, sample, pose);
    car.x = pose.x;
    car.z = pose.z;
    car.y = heightAt(car.x, car.z);
    car.yaw = Math.atan2(-pose.hx, -pose.hz);
  };
  /** Moves a car `moved` metres along its lane, or round the U-turn. */
  const drive = (car: TrafficCar, moved: number): void => {
    const road = roads[car.road]!;
    if (car.turn > 0) {
      // Swinging round the end of the road into the opposite lane.
      car.turn += moved / LANE_OFFSET_M;
      if (car.turn >= Math.PI) {
        car.turn = 0;
        car.direction = car.direction === 1 ? -1 : 1;
      }
    } else {
      car.distance += car.direction * moved;
      if (car.distance >= road.length || car.distance <= 0) {
        car.distance = car.distance <= 0 ? 0 : road.length;
        car.turn = Number.EPSILON;
      }
    }
    place(car);
  };
  const sweep: MovingBody = {
    from: { x: 0, y: 0, z: 0, yaw: 0 },
    to: { x: 0, y: 0, z: 0, yaw: 0 },
    length: 0,
    width: 0,
    height: 0,
  };
  const writePose = (car: TrafficCar, out: MovingBody['to']): void => {
    out.x = car.x;
    out.y = car.y;
    out.z = car.z;
    out.yaw = car.yaw;
  };
  /**
   * Drives the step, but ends it where the body first touches the walker. The short sweep still
   * reports the hit, then the car rests.
   */
  const driveToContact = (
    car: TrafficCar,
    moved: number,
    step: number,
    walker: ImpactPoint,
  ): void => {
    const { distance, direction, turn } = car;
    const driveShare = (share: number): void => {
      car.distance = distance;
      car.direction = direction;
      car.turn = turn;
      drive(car, moved * share);
    };
    writePose(car, sweep.from);
    sweep.length = car.length;
    sweep.width = car.width;
    sweep.height = car.height;
    drive(car, moved);
    writePose(car, sweep.to);
    const share = contactShare(sweep, walker, at => {
      driveShare(at);
      writePose(car, sweep.to);
    });
    if (share === null) return;
    // A real impact must stay long enough to count as a moving body.
    const impactTravel = Math.min(moved, MIN_IMPACT_SPEED_MPS * step);
    driveShare(moved > 0 ? Math.max(share, impactTravel / moved) : 0);
    car.currentSpeed = 0;
    car.held = true;
  };
  /** Metres to move this step after braking for a lowered arm or a walker ahead. */
  const advance = (car: TrafficCar, step: number, walker: ImpactPoint | null): number => {
    if (walker && (car.held || car.currentSpeed === 0) && inBumperZone(car, walker)) {
      car.held = true;
      car.currentSpeed = 0;
      return 0;
    }
    car.held = false;
    const turning = car.turn > 0;
    let room = Number.POSITIVE_INFINITY;
    if (obstacles && !turning) {
      const ahead = scanner.scan(obstacles, car.x, car.z, -Math.sin(car.yaw), -Math.cos(car.yaw));
      room = Math.max(0, ahead - ARM_STOP_GAP_M);
    }
    const walkerRoom = walker
      ? walkerScanner.room(roads[car.road]!, car, walker)
      : Number.POSITIVE_INFINITY;
    // v² = 2·a·room is the speed from which the brakes still stop at the gap. A walker who
    // appears too close can still be hit: the car can only brake so hard before contact.
    const walkerLimit =
      walkerRoom < WALKER_REST_M ? 0 : Math.sqrt(2 * WALKER_BRAKE_MPS2 * walkerRoom);
    const cruise = turning ? Math.min(car.speed, TURN_SPEED_MPS) : car.speed;
    const limit = Math.min(cruise, Math.sqrt(2 * BRAKE_MPS2 * room), walkerLimit);
    car.currentSpeed =
      limit >= car.currentSpeed
        ? Math.min(limit, car.currentSpeed + ACCEL_MPS2 * step)
        : Math.max(limit, car.currentSpeed - BRAKE_MPS2 * 2 * step);
    const speed = turning ? Math.min(car.currentSpeed, TURN_SPEED_MPS) : car.currentSpeed;
    return Math.min(speed * step, room);
  };
  if (roads.length > 0 && count > 0) {
    const random = createRandom(SHUFFLE_SEED);
    const order = roads.map((_, index) => index);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const swap = order[i]!;
      order[i] = order[j]!;
      order[j] = swap;
    }
    for (let i = 0; i < count; i++) {
      const roadIndex = order[i % order.length]!;
      const car: TrafficCar = {
        road: roadIndex,
        distance: random() * roads[roadIndex]!.length,
        direction: 1,
        turn: 0,
        speed: MIN_SPEED_MPS + random() * (MAX_SPEED_MPS - MIN_SPEED_MPS),
        currentSpeed: 0,
        color: i % TRAFFIC_COLOR_COUNT,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        active: false,
        cameraDistance: Number.POSITIVE_INFINITY,
        length: DEFAULT_LENGTH_M,
        width: DEFAULT_WIDTH_M,
        height: DEFAULT_HEIGHT_M,
        held: false,
      };
      car.currentSpeed = car.speed;
      place(car);
      cars.push(car);
    }
  }
  const radiusSq = VISIBLE_RADIUS_M * VISIBLE_RADIUS_M;
  return {
    roads,
    cars,
    setObstacles(next) {
      obstacles = next;
    },
    update(dt, camera, walker = null) {
      const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
      for (const car of cars) {
        const dx = car.x - camera.x;
        const dz = car.z - camera.z;
        car.active = dx * dx + dz * dz <= radiusSq;
        if (car.active && step > 0) {
          const moved = advance(car, step, walker);
          if (walker && moved > 0) driveToContact(car, moved, step, walker);
          else drive(car, moved);
        }
        const moveX = car.x - camera.x;
        const moveZ = car.z - camera.z;
        car.cameraDistance = Math.hypot(moveX, moveZ);
      }
    },
  };
}
