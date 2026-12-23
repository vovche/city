// Moving Okhtyrka traffic: 48 cars drawn as thin instances of the licensed GLB models
// (public/assets/cars). One thin-instance mesh per model (one atlas/material each); per-car
// matrices upload once per frame. Any car (not a bus) within reach can be taken over: its
// driver is removed and the car leaves the traffic layer.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { MIN_IMPACT_SPEED_MPS, type ImpactPoint, type MovingBody } from '../drive/impact-geometry';
import {
  ROAD_LIFT_M,
  createTrafficPath,
  surfaceHeightAt,
  type TrafficCar,
  type TrafficObstacles,
  type TrafficPath,
  type TrafficPoint,
  type TrafficSurface,
} from './traffic-path';
import { CAR_DIMENSIONS, CAR_KINDS, trafficPaintIndex, type CarKind } from './car-model';
import { assignTrafficModels, type CarModelSpec } from './car-catalog';
import { loadCarLibrary, type CarLibrary, type CarLibraryDeps } from './car-library';
import { SURFACE_CLEARANCE_M, computeCarPose, writeCarMatrix } from '../drive/car-ground';
import type { SurfaceHeightSource } from '../drive/surface-index';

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
}

export interface Traffic {
  update(dt: number, cameraPosition: TrafficPoint, walker?: ImpactPoint | null): void;
  /** Sweeps of rendered cars that moved in the last update; bodies are reused by the next one. */
  forEachMovingCar(visit: (body: MovingBody) => void): void;
  setObstacles(obstacles: TrafficObstacles | null): void;
  nearest(x: number, z: number, maxDist: number): TrafficCarInfo | null;
  take(index: number): TrafficCarInfo | null;
  snapshot(): TrafficCarInfo[];
  count(): number;
  dispose(): void;
}

/** The rendered traffic layer, which can also list the cars around a point. */
export interface CityTraffic extends Traffic {
  /** Rendered cars near (x, z), stopped ones too; the body is reused by the next call. */
  forEachNearbyCar(x: number, z: number, radius: number, visit: (body: MovingBody) => void): void;
}

export interface TrafficOptions {
  /** Preloaded library or a promise; defaults to loading /assets/cars/manifest.json. */
  library?: CarLibrary | Promise<CarLibrary>;
  libraryDeps?: CarLibraryDeps;
  /** Rendered ground/road/track surface index; absent falls back to DEM + ROAD_LIFT_M. */
  surface?: SurfaceHeightSource | null;
  onProblem?: (message: string) => void;
}

interface TrafficBatch {
  spec: CarModelSpec;
  mesh: Mesh;
  matrices: Float32Array;
  capacity: number;
  used: number;
}

/** Body kind fallback before the car library resolves; the path colour stays 0…2. */
function kindOf(color: number): CarKind {
  return CAR_KINDS[color % CAR_KINDS.length]!;
}

/** The path keeps an impact at exactly the minimum travel; allow for rounding and bends. */
const MIN_TRAVEL_TOLERANCE = 0.99;
/** Bridge decks lift a car more than this above the DEM road support, m. */
const BRIDGE_DECK_EPS_M = 0.25;
/** Row-major Babylon matrix (row vectors): rotation around Y, then translation. */
function writeMatrix(
  target: Float32Array,
  slot: number,
  car: TrafficCar,
  pitch = 0,
  roll = 0,
  y = car.y,
): void {
  writeCarMatrix(
    target,
    slot,
    {
      x: car.x,
      y,
      z: car.z,
      yaw: car.yaw,
      pitch,
      roll,
      sx: 1,
      sy: 1,
      sz: 1,
    },
    car.active,
  );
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

export function createTraffic(
  scene: Scene,
  surface: TrafficSurface,
  options: TrafficOptions = {},
): CityTraffic | null {
  const path: TrafficPath = createTrafficPath(surface);
  if (path.cars.length === 0) return null;

  const batches = new Map<string, TrafficBatch>();
  const batchOf = new Array<TrafficBatch | null>(path.cars.length).fill(null);
  const slotOf = new Int32Array(path.cars.length);
  const modelOf = new Array<string>(path.cars.length).fill('');
  const specOf = new Map<string, CarModelSpec>();
  const removed = new Uint8Array(path.cars.length);
  const surfaceSource = options.surface ?? null;
  const posePitch = new Float32Array(path.cars.length);
  const poseRoll = new Float32Array(path.cars.length);
  const poseY = new Float32Array(path.cars.length);
  const poseSolved = new Uint8Array(path.cars.length);
  let disposed = false;
  // Preallocated sweeps, filled during update; `moving` marks the valid ones.
  const sweeps: MovingBody[] = path.cars.map(() => ({
    from: { x: 0, y: 0, z: 0, yaw: 0 },
    to: { x: 0, y: 0, z: 0, yaw: 0 },
    length: 0,
    width: 0,
    height: 0,
  }));
  const moving = new Uint8Array(path.cars.length);
  const nearby: MovingBody = {
    from: { x: 0, y: 0, z: 0, yaw: 0 },
    to: { x: 0, y: 0, z: 0, yaw: 0 },
    length: 0,
    width: 0,
    height: 0,
  };

  /** Builds thin-instance templates for every model the deterministic assignment uses. */
  const buildBatches = (library: CarLibrary): void => {
    if (disposed) return;
    const roadKinds = path.cars.map(car => path.roads[car.road]?.kind ?? 'residential');
    const terrain = surface.terrain;
    const maxX = terrain.x0 + terrain.n * terrain.cell;
    const maxZ = terrain.z0 + terrain.n * terrain.cell;
    const inCity = path.cars.map(
      car => car.x >= terrain.x0 && car.x <= maxX && car.z >= terrain.z0 && car.z <= maxZ,
    );
    const assigned = assignTrafficModels(roadKinds, library.specs, inCity);
    const counts = new Map<string, number>();
    for (let i = 0; i < assigned.length; i++) {
      const id = assigned[i]!;
      const spec = library.spec(id);
      if (!spec) continue;
      specOf.set(id, spec);
      modelOf[i] = id;
      path.cars[i]!.length = spec.length;
      path.cars[i]!.width = spec.width;
      path.cars[i]!.height = spec.height;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    for (const [id, count] of counts) {
      const spec = specOf.get(id);
      if (!spec) continue;
      const mesh = library.createMesh(id, `traffic/cars-${id}`);
      if (!mesh) continue;
      mesh.thinInstanceEnablePicking = false;
      mesh.doNotSyncBoundingInfo = true;
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.freezeWorldMatrix();
      const matrices = new Float32Array(Math.max(1, count) * 16);
      for (let i = 0; i < matrices.length; i += 16) matrices[i + 15] = 1;
      const batch: TrafficBatch = { spec, mesh, matrices, capacity: Math.max(1, count), used: 0 };
      batches.set(id, batch);
    }
    for (let i = 0; i < path.cars.length; i++) {
      const batch = batches.get(modelOf[i]!) ?? null;
      batchOf[i] = batch;
      if (!batch) continue;
      slotOf[i] = batch.used++;
    }
    // Upload zero-filled buffers with the real capacity once, then compile the material.
    for (const batch of batches.values()) {
      batch.mesh.thinInstanceSetBuffer('matrix', batch.matrices, 16, false);
      (
        batch.mesh.material as {
          forceCompilationAsync?: (mesh: Mesh, opts: object) => Promise<unknown>;
        } | null
      )
        ?.forceCompilationAsync?.(batch.mesh, { useInstances: true })
        .catch(() => undefined);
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

  const infoFor = (index: number): TrafficCarInfo | null => {
    const car = path.cars[index];
    if (!car || removed[index]) return null;
    const spec = specOf.get(modelOf[index]!);
    return {
      index,
      x: car.x,
      y: car.y,
      z: car.z,
      yaw: car.yaw,
      kind: spec?.kind ?? kindOf(car.color),
      model: modelOf[index]!,
      paint: trafficPaintIndex(car.color, index),
      dist: 0,
      active: car.active,
    };
  };

  return {
    setObstacles(obstacles) {
      path.setObstacles(obstacles);
    },
    update(dt, cameraPosition, walker) {
      moving.fill(0);
      // The pre-step pose; y is the rendered height of the previous frame.
      for (let i = 0; i < path.cars.length; i++) {
        const car = path.cars[i]!;
        const from = sweeps[i]!.from;
        from.x = car.x;
        from.z = car.z;
        from.yaw = car.yaw;
        from.y = car.active && poseSolved[i] ? poseY[i]! : car.y;
      }
      path.update(dt, cameraPosition, walker);
      if (batches.size === 0) return;
      for (const batch of batches.values()) batch.mesh.setEnabled(false);
      for (let i = 0; i < path.cars.length; i++) {
        const car = path.cars[i]!;
        const batch = batchOf[i];
        if (!batch) continue;
        if (removed[i]) {
          const empty: TrafficCar = { ...car, active: false };
          writeMatrix(batch.matrices, slotOf[i]!, empty);
          continue;
        }
        if (car.active && surfaceSource) {
          const spec = specOf.get(modelOf[i]!);
          const size = spec
            ? { length: spec.length, width: spec.width }
            : CAR_DIMENSIONS[kindOf(car.color)];
          const baseSupport =
            surfaceHeightAt(surface.terrain, surface.regionTerrain, car.x, car.z) + ROAD_LIFT_M;
          if (car.y - baseSupport > BRIDGE_DECK_EPS_M) {
            // Bridge decks come from drive.json and sit above the DEM ground; keep their height.
            posePitch[i] = 0;
            poseRoll[i] = 0;
            poseY[i] = car.y;
          } else {
            const pose = computeCarPose(
              car.x,
              car.z,
              car.yaw,
              size.length,
              size.width,
              (x, z) => surfaceSource.heightAt(x, z),
              (x, z) =>
                surfaceHeightAt(surface.terrain, surface.regionTerrain, x, z) +
                ROAD_LIFT_M -
                SURFACE_CLEARANCE_M,
            );
            posePitch[i] = pose.pitch;
            poseRoll[i] = pose.roll;
            poseY[i] = pose.y;
          }
        } else {
          posePitch[i] = 0;
          poseRoll[i] = 0;
          poseY[i] = car.y;
        }
        poseSolved[i] = 1;
        writeMatrix(batch.matrices, slotOf[i]!, car, posePitch[i]!, poseRoll[i]!, poseY[i]!);
        if (!car.active) continue;
        batch.mesh.setEnabled(true);
        const sweep = sweeps[i]!;
        const travelled = Math.hypot(car.x - sweep.from.x, car.z - sweep.from.z);
        if (!(dt > 0) || travelled < MIN_IMPACT_SPEED_MPS * dt * MIN_TRAVEL_TOLERANCE) continue;
        sweep.to.x = car.x;
        sweep.to.y = poseY[i]!;
        sweep.to.z = car.z;
        sweep.to.yaw = car.yaw;
        sweep.length = batch.spec.length;
        sweep.width = batch.spec.width;
        sweep.height = batch.spec.height;
        moving[i] = 1;
      }
      for (const batch of batches.values()) {
        if (batch.mesh.isEnabled()) batch.mesh.thinInstanceBufferUpdated('matrix');
      }
    },
    forEachMovingCar(visit) {
      if (disposed) return;
      for (let i = 0; i < moving.length; i++) if (moving[i] && !removed[i]) visit(sweeps[i]!);
    },
    forEachNearbyCar(x, z, radius, visit) {
      if (disposed) return;
      for (let i = 0; i < path.cars.length; i++) {
        const car = path.cars[i]!;
        const batch = batchOf[i];
        if (!batch || removed[i] || !car.active) continue;
        if (Math.abs(car.x - x) > radius || Math.abs(car.z - z) > radius) continue;
        const y = poseSolved[i] ? poseY[i]! : car.y;
        nearby.to.x = car.x;
        nearby.to.y = y;
        nearby.to.z = car.z;
        nearby.to.yaw = car.yaw;
        // Before the first step there is no earlier pose: the car counts as standing.
        const from = poseSolved[i] ? sweeps[i]!.from : nearby.to;
        nearby.from.x = from.x;
        nearby.from.y = from.y;
        nearby.from.z = from.z;
        nearby.from.yaw = from.yaw;
        nearby.length = batch.spec.length;
        nearby.width = batch.spec.width;
        nearby.height = batch.spec.height;
        visit(nearby);
      }
    },
    nearest(x, z, maxDist) {
      let best: TrafficCarInfo | null = null;
      let bestDistance = maxDist;
      for (let i = 0; i < path.cars.length; i++) {
        if (removed[i]) continue;
        const car = path.cars[i]!;
        if (!car.active) continue;
        const spec = specOf.get(modelOf[i]!);
        if (spec?.role === 'bus') continue;
        const size = spec
          ? { length: spec.length, width: spec.width }
          : CAR_DIMENSIONS[kindOf(car.color)];
        const distance = footprintDistance(x, z, car, size);
        if (distance >= bestDistance) continue;
        bestDistance = distance;
        const info = infoFor(i);
        best = info ? { ...info, dist: distance } : null;
      }
      return best;
    },
    take(index) {
      const info = infoFor(index);
      if (!info) return null;
      removed[index] = 1;
      moving[index] = 0;
      path.cars[index]!.active = false;
      return info;
    },
    snapshot() {
      const list: TrafficCarInfo[] = [];
      for (let i = 0; i < path.cars.length; i++) {
        const info = infoFor(i);
        if (info) list.push(info);
      }
      return list;
    },
    count() {
      let live = 0;
      for (let i = 0; i < removed.length; i++) if (!removed[i]) live++;
      return live;
    },
    dispose() {
      disposed = true;
      moving.fill(0);
      for (const batch of batches.values()) batch.mesh.dispose(false, false);
      batches.clear();
    },
  };
}
