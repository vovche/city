// Moving Okhtyrka traffic on screen: the pure simulation (traffic-path.ts) drawn through one car
// batch per licensed model. Any car (not a bus) within reach can be taken over: its driver is
// removed and the car leaves the traffic layer. A crashed car stays where it slid to.
import type { Scene } from '@babylonjs/core/scene';
import { MIN_IMPACT_SPEED_MPS, type ImpactPoint, type MovingBody } from '../drive/impact-geometry';
import type { SurfaceHeightSource } from '../drive/surface-index';
import { createCarBatch, type CarBatch, type CarInstance } from './car-batch';
import { movingFleet, type CarModelSpec } from './car-catalog';
import { loadCarLibrary, type CarLibrary, type CarLibraryDeps } from './car-library';
import { CAR_DIMENSIONS, CAR_KINDS, trafficPaintIndex, type CarKind } from './car-model';
import type { RoadBody } from './traffic-bodies';
import {
  TRAFFIC_CAR_COUNT,
  createTrafficPath,
  type TrafficCar,
  type TrafficObstacles,
  type TrafficSurface,
} from './traffic-path';
import type { AddPerson } from './people-grid';
import type { RoadRules } from './road-rules';
import { createSignalLamps } from './signal-lamps';
import { aimViewer, VISIBLE_RADIUS_M, type TrafficViewer } from './traffic-pool';
import type { TrafficPoint } from './traffic-roads';
import type { CollideCircle, TrafficHit } from './traffic-wreck';

/** Cars on the road per picture quality; a budget of draw preparation, not of simulation. */
export const TRAFFIC_LIMIT = { low: 16, medium: 36, high: 60 } as const;

/** A traffic car close enough for the walker to board. */
export interface TrafficCarInfo {
  index: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  kind: CarKind;
  /** Licensed model id from public/assets/cars ('' before the library has loaded). */
  model?: string;
  /** 0…CAR_PAINTS.length − 1 (legacy paint slot). */
  paint: number;
  /** Footprint distance from the query point filled by `nearest` (0 in `take`). */
  dist: number;
  /** Within the traffic visibility radius of the camera during the last update. */
  active: boolean;
  /** Ground speed, m/s. */
  speed?: number;
  /** Slope and steering at capture time, rad. */
  pitch?: number;
  roll?: number;
  wheelSteer?: number;
  /** 0 new … 1 wrecked. */
  damage?: number;
}

/** A car's footprint over the last step; `index` names it for `crash` and `take`. */
export interface TrafficBody extends MovingBody {
  model?: string;
  index?: number;
}

export interface Traffic {
  /** Cars stop for `walker` and keep off `player`, the car the player drives. */
  update(
    dt: number,
    cameraPosition: TrafficPoint & { y?: number },
    walker?: ImpactPoint | null,
    player?: RoadBody | null,
    buses?: readonly RoadBody[],
    held?: boolean,
  ): void;
  /** Sweeps of cars near the camera that moved in the last update; bodies are reused by the next one. */
  forEachMovingCar(visit: (body: MovingBody) => void): void;
  /** Lowered level-crossing arms the cars must stop for; null clears them. */
  setObstacles(obstacles: TrafficObstacles | null): void;
  /** Shooting at `at`: drivers round it stop or speed away; null when it is over. */
  panic(at: { x: number; z: number } | null): void;
  /** Nearest car whose footprint is within maxDist of (x, z); taken cars are gone. */
  nearest(x: number, z: number, maxDist: number): TrafficCarInfo | null;
  /** Removes the car from traffic and returns its last pose, or null when it is gone. */
  take(index: number): TrafficCarInfo | null;
  /** Live cars only (pose and index), for tests and the debug API. */
  snapshot(): TrafficCarInfo[];
  count(): number;
  dispose(): void;
}

/** The rendered traffic layer: lists the cars around a point, and lets them be crashed. */
export interface CityTraffic extends Traffic {
  /** Bring a passenger's car to a stop and hold it until they get out. */
  setPassengerStop(index: number, stopping: boolean): void;
  /** Rendered cars near (x, z), stopped ones too; the body is reused by the next call. */
  forEachNearbyCar(x: number, z: number, radius: number, visit: (body: TrafficBody) => void): void;
  /** The car leaves its lane, slides with this velocity (m/s) and yaw rate (rad/s), stays dented. */
  crash(index: number, hit: TrafficHit): void;
  /** Changes how many cars drive; those over the limit leave when nobody looks. */
  setCarLimit(count: number): void;
  /** Draws no car until the next update. */
  hide(): void;
}

export interface TrafficOptions {
  /** Preloaded library or a promise; defaults to loading /assets/cars/manifest.json. */
  library?: CarLibrary | Promise<CarLibrary>;
  libraryDeps?: CarLibraryDeps;
  /** Rendered ground/road/track surface index; absent falls back to DEM + ROAD_LIFT_M. */
  surface?: SurfaceHeightSource | null;
  /** Most cars there can ever be, and how many of them drive now (`setCarLimit`). */
  capacity?: number;
  limit?: number;
  /** Walls that stop a sliding wreck. */
  collide?: CollideCircle;
  /** Scheduled buses remain in the lane. Include them alongside the player's own car. */
  transit?: (
    viewer: TrafficViewer,
    cars: readonly TrafficCar[],
    player: RoadBody | null,
    walker: ImpactPoint | null,
    held?: boolean,
  ) => readonly RoadBody[] | undefined;
  /** Standing cars the player left on the road. */
  parked?: (add: (body: RoadBody) => void) => void;
  /** Zebras and traffic lights; their lamps are drawn with the traffic. */
  rules?: RoadRules | null;
  /** Whoever is on foot besides the player. */
  people?: (add: AddPerson) => void;
  /** A driver honks at (x, z). */
  onHorn?: (x: number, z: number) => void;
  onProblem?: (message: string) => void;
}

/** The path keeps an impact at exactly the minimum travel; allow for rounding and bends. */
const MIN_TRAVEL_TOLERANCE = 0.99;
/** Indicators and hazard lights: length of a flash and of the whole blink, s. */
const BLINK_S = 0.7;

/** Body kind fallback before the car library resolves; the path colour stays 0…2. */
function kindOf(color: number): CarKind {
  return CAR_KINDS[color % CAR_KINDS.length]!;
}

/** Distance from (x, z) to a car's oriented footprint (0 inside), m. */
function footprintDistance(
  x: number,
  z: number,
  car: TrafficCar,
  size: { length: number; width: number },
): number {
  const cos = Math.cos(car.yaw);
  const sin = Math.sin(car.yaw);
  const dx = x - car.x;
  const dz = z - car.z;
  // Nose points at −z locally: forward = (−sin, −cos), right = (cos, −sin).
  const along = dx * -sin + dz * -cos;
  const across = dx * cos + dz * -sin;
  const du = Math.max(Math.abs(along) - size.length / 2, 0);
  const dv = Math.max(Math.abs(across) - size.width / 2, 0);
  return Math.hypot(du, dv);
}

const emptyBody = (index: number): TrafficBody => ({
  from: { x: 0, y: 0, z: 0, yaw: 0 },
  to: { x: 0, y: 0, z: 0, yaw: 0 },
  length: 0,
  width: 0,
  height: 0,
  index,
});

function copyPose(from: Readonly<MovingBody['from']>, to: MovingBody['from']): void {
  to.x = from.x;
  to.y = from.y;
  to.z = from.z;
  to.yaw = from.yaw;
}

export function createTraffic(
  scene: Scene,
  surface: TrafficSurface,
  options: TrafficOptions = {},
): CityTraffic | null {
  const path = createTrafficPath(surface, options.capacity ?? TRAFFIC_CAR_COUNT, {
    surface: options.surface,
    collide: options.collide,
    onHorn: options.onHorn,
  });
  const { cars } = path;
  if (cars.length === 0) return null;
  if (options.limit !== undefined) path.setLimit(options.limit);
  path.setParked(options.parked ?? null);
  const rules = options.rules ?? null;
  path.setRules(rules);
  path.setPeople(options.people ?? null);
  const lamps = rules && createSignalLamps(scene, rules);

  const batches: CarBatch[] = [];
  const batchOf = new Array<CarBatch | null>(cars.length).fill(null);
  const specOf = new Array<CarModelSpec | null>(cars.length).fill(null);
  /** Preallocated sweeps, filled during update; `moving` marks the valid ones. */
  const sweeps = cars.map((_, index) => emptyBody(index));
  const moving = new Uint8Array(cars.length);
  const nearby = emptyBody(0);
  const viewer: Required<TrafficViewer> = { x: 0, z: 0, hx: 0, hz: 0 };
  const drawn: CarInstance = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    sx: 1,
    sy: 1,
    sz: 1,
    wheelSpin: 0,
    wheelSteer: 0,
    brake: 0,
    signal: 0,
    damage: 0,
  };
  const eye = { x: 0, y: 0, z: 0 };
  let lastPoolX = Infinity;
  let lastPoolZ = Infinity;
  let clock = 0;
  let disposed = false;

  /** Gives every car its model and builds one batch per model. */
  const buildBatches = (library: CarLibrary): void => {
    // The buses are among the cars that drive at every quality; their routes keep to main streets.
    const kinds = cars.map((_, index) => (index < TRAFFIC_LIMIT.low ? 'primary' : 'residential'));
    const assigned = movingFleet(kinds, library.specs);
    for (const id of new Set(assigned)) {
      const spec = library.spec(id);
      if (!spec) continue;
      const capacity = assigned.filter(model => model === id).length;
      const batch = createCarBatch(scene, library, id, `traffic/cars-${id}`, capacity);
      if (batch) batches.push(batch);
      assigned.forEach((model, i) => {
        if (model !== id) return;
        const car = cars[i]!;
        specOf[i] = spec;
        batchOf[i] = batch;
        car.length = spec.length;
        car.width = spec.width;
        car.height = spec.height;
        car.route.bus = spec.role === 'bus';
      });
    }
  };

  const libraryRequest: Promise<CarLibrary> = options.library
    ? Promise.resolve(options.library)
    : loadCarLibrary(scene, options.libraryDeps);
  void libraryRequest.then(
    library => {
      if (!disposed) buildBatches(library);
    },
    error => {
      if (disposed) return;
      options.onProblem?.(`traffic: ${error instanceof Error ? error.message : String(error)}`);
    },
  );

  const paintFor = (index: number): number =>
    specOf[index]?.role === 'police' ? 0 : trafficPaintIndex(cars[index]!.color, index);

  const infoFor = (index: number): TrafficCarInfo | null => {
    const car = cars[index];
    if (!car || car.absent) return null;
    const spec = specOf[index];
    return {
      index,
      x: car.x,
      y: car.y,
      z: car.z,
      yaw: car.yaw,
      kind: spec?.kind ?? kindOf(car.color),
      model: spec?.id ?? '',
      paint: paintFor(index),
      dist: 0,
      active: car.active,
      speed: car.currentSpeed,
      pitch: car.pitch,
      roll: car.roll,
      wheelSteer: car.wheelSteer,
      damage: car.damage,
    };
  };

  const draw = (car: TrafficCar, index: number, batch: CarBatch, lit: boolean): void => {
    drawn.x = car.x;
    drawn.y = car.y;
    drawn.z = car.z;
    drawn.yaw = car.yaw;
    drawn.pitch = car.pitch;
    drawn.roll = car.roll;
    drawn.wheelSpin = car.wheelSpin;
    drawn.wheelSteer = car.wheelSteer;
    drawn.brake = car.brake;
    // A wreck has no hazard switch of its own: both sides flash in turn.
    drawn.signal = car.wrecked ? (lit ? 1 : -1) : lit ? car.signal : 0;
    drawn.damage = car.damage;
    drawn.dentX = car.dentX;
    drawn.dentZ = car.dentZ;
    drawn.paint = paintFor(index);
    drawn.seed = index;
    batch.add(drawn);
  };

  const recordSweep = (car: TrafficCar, index: number, spec: CarModelSpec, dt: number): void => {
    const sweep = sweeps[index]!;
    const travelled = Math.hypot(car.x - sweep.from.x, car.z - sweep.from.z);
    if (!(dt > 0) || travelled < MIN_IMPACT_SPEED_MPS * dt * MIN_TRAVEL_TOLERANCE) return;
    copyPose(car, sweep.to);
    sweep.length = spec.length;
    sweep.width = spec.width;
    sweep.height = spec.height;
    moving[index] = 1;
  };

  return {
    setPassengerStop(index, stopping) {
      const car = cars[index];
      if (car && !car.route.bus) car.stopForPassenger = stopping;
    },
    setObstacles: path.setObstacles,
    panic: path.panic,
    setCarLimit: path.setLimit,
    hide() {
      for (const batch of batches) {
        batch.begin(eye);
        batch.end();
      }
    },
    crash: path.crash,
    update(dt, cameraPosition, walker = null, player = null, buses, held = false) {
      if (disposed) return;
      if (held) dt = 0;
      moving.fill(0);
      lamps?.update();
      aimViewer(viewer, cameraPosition, scene.activeCamera?.getWorldMatrix().m);
      // Cars change places first: a jump to another street is not a movement.
      const transit = options.transit?.(viewer, cars, player, walker, held) ?? buses;
      // During the observance keep the same cars, even when the viewer looks away.
      // A first visit or a jump to another district still needs a street population.
      if (!held || Math.hypot(viewer.x - lastPoolX, viewer.z - lastPoolZ) > VISIBLE_RADIUS_M) {
        path.populate(dt, viewer, transit);
        lastPoolX = viewer.x;
        lastPoolZ = viewer.z;
      }
      if (held) {
        for (const car of cars) {
          car.currentSpeed = car.vx = car.vz = car.spin = 0;
          car.brake = 1;
        }
      }
      for (let i = 0; i < cars.length; i++) copyPose(cars[i]!, sweeps[i]!.from);
      path.update(dt, viewer, walker, player);
      if (batches.length === 0) return;
      if (dt > 0) clock = (clock + dt) % BLINK_S;
      const lit = clock < BLINK_S / 2;
      eye.x = cameraPosition.x;
      eye.y = cameraPosition.y ?? 0;
      eye.z = cameraPosition.z;
      for (const batch of batches) batch.begin(eye);
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i]!;
        const batch = batchOf[i];
        if (!car.active || !batch) continue;
        draw(car, i, batch, lit);
        recordSweep(car, i, batch.spec, dt);
      }
      for (const batch of batches) batch.end();
    },
    forEachMovingCar(visit) {
      if (disposed) return;
      for (let i = 0; i < moving.length; i++) if (moving[i]) visit(sweeps[i]!);
    },
    forEachNearbyCar(x, z, radius, visit) {
      if (disposed) return;
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i]!;
        const spec = specOf[i];
        if (!spec || !car.active) continue;
        if (Math.abs(car.x - x) > radius || Math.abs(car.z - z) > radius) continue;
        copyPose(car, nearby.to);
        copyPose(sweeps[i]!.from, nearby.from);
        nearby.model = spec.id;
        nearby.length = spec.length;
        nearby.width = spec.width;
        nearby.height = spec.height;
        nearby.index = i;
        nearby.wrecked = car.wrecked;
        visit(nearby);
      }
    },
    nearest(x, z, maxDist) {
      let best = -1;
      let bestDistance = maxDist;
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i]!;
        const spec = specOf[i];
        if (!car.active || spec?.role === 'bus') continue;
        const distance = footprintDistance(x, z, car, spec ?? CAR_DIMENSIONS[kindOf(car.color)]);
        if (distance >= bestDistance) continue;
        bestDistance = distance;
        best = i;
      }
      const info = infoFor(best);
      if (info) info.dist = bestDistance;
      return info;
    },
    take(index) {
      const info = infoFor(index);
      if (!info) return null;
      const car = cars[index]!;
      car.absent = true;
      car.absentFor = 0;
      car.active = false;
      moving[index] = 0;
      return info;
    },
    snapshot() {
      const list: TrafficCarInfo[] = [];
      for (let i = 0; i < cars.length; i++) {
        const info = infoFor(i);
        if (info) list.push(info);
      }
      return list;
    },
    count: () => cars.reduce((live, car) => live + (car.absent ? 0 : 1), 0),
    dispose() {
      disposed = true;
      lamps?.dispose();
      moving.fill(0);
      for (const batch of batches) batch.dispose();
      batches.length = 0;
    },
  };
}
