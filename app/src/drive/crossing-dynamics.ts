// Okhtyrka level crossings: barrier arms that lower and red lamps that flash while the city
// train is near. The static GLB keeps the posts, counterweights and signal housings; the moving
// parts and the train live here, driven by /okhtyrka/crossings.json from the generator.
// The drive car treats a lowered arm as a dynamic obstacle through `obstacles` (see drive.ts).
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { groundShades } from '../render/light/page-light-state';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import '@babylonjs/core/Meshes/instancedMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { ArmVisitor, DynamicObstacles } from './drive';
import { createCrossingVisuals } from './crossing-visuals';
import type { MovingBody } from './impact-geometry';
import { railClock } from './rail-clock';
import {
  atStop,
  doorsAt,
  EXIT_M,
  LEAVE_S,
  letsPeopleOut,
  speedAt,
  stationStop,
  STOP_S,
  travelNearStop,
  type StationSide,
  type StationStop,
} from './station-stop';
import { createTrainDoors, doorParts, DOOR_Z_M } from './train-doors';
import { createTrainSweeps } from './train-impacts';
import { chooseTrainRoutes, ON_ROUTE, sharedIntervals, type TrainRoute } from './rail-routes';

export interface CrossingBarrier {
  x: number;
  z: number;
  /** Hinge height (top of the counterweight). */
  y: number;
  /** Yaw of the lowered arm, atan2(dx, dz). */
  angle: number;
  length: number;
  side: number;
}

export interface CrossingSignal {
  x: number;
  z: number;
  /** Lamp centre height. */
  y: number;
  /** Yaw the lamps face, atan2(nx, nz). */
  angle: number;
}

export interface CrossingRecord {
  id: string;
  name: string;
  centre: [number, number];
  road: [number, number];
  rail: [number, number];
  halfLength: number;
  halfWidth: number;
  barriers: CrossingBarrier[];
  signals: CrossingSignal[];
}

export interface RailRecord {
  id: string;
  points: [number, number, number][];
}

export interface CrossingManifest {
  lamp: { lateral: number; forward: number; radius: number };
  crossings: CrossingRecord[];
  rails: RailRecord[];
}

export interface CrossingDebug {
  /** Forces a crossing closed (`true`), open (`false`) or back to the trains (`null`). */
  trigger(id: string, closed?: boolean | null): void;
  /** The first train whose route passes the crossing, and the crossing's arc on it. */
  trainFor(id: string): { train: number; arc: number } | null;
  /** Puts the head of train `train` (default 0) at `arc` metres along its route. */
  setTrainArc(arc: number, direction?: 1 | -1, train?: number): void;
  /** Stops or resumes the trains (the arms and lamps keep animating). */
  pause(paused: boolean): void;
  /** Finishes the arm animations at once (for screenshots in frozen mode). */
  snap(): void;
  state(): {
    /** The first train (kept for older probes); `trains` lists all. */
    train: TrainDebugState;
    trains: TrainDebugState[];
    crossings: {
      id: string;
      name: string;
      /** Arc on the first train route that passes the crossing; null when none does. */
      arc: number | null;
      train: number | null;
      arcs: (number | null)[];
      closed: boolean;
      arm: number;
      lit: boolean;
    }[];
  };
}

export interface TrainDebugState {
  arc: number;
  direction: number;
  length: number;
  routeLength: number;
  /** Holding at the edge of shared track while the other train uses it. */
  waiting: boolean;
  x: number;
  y: number;
  z: number;
}

/** One train for the ear. The objects are reused by the next call. */
export interface HeardTrain {
  /** Head along the route, m. */
  arc: number;
  direction: 1 | -1;
  /** m/s; 0 while the train stands. */
  speed: number;
  head: { x: number; y: number; z: number };
  tail: { x: number; y: number; z: number };
  /** Arcs of the crossings on its route. */
  readonly crossingArcs: readonly number[];
}

/** A train at the station. The objects are reused by the next call. */
export interface StandingTrain {
  train: number;
  /** The number of this visit: the same for every player of a room. */
  call: number;
  side: StationSide;
  /** Its doors: 0 = shut, 1 = open. */
  open: number;
  /** At least this long before the doors shut, s. */
  shutsInS: number;
  /** The open doors at the height of the floor, and the way out of them. */
  doors: { x: number; y: number; z: number; outX: number; outZ: number }[];
  cars: { x: number; z: number; yaw: number; length: number }[];
}

export interface CrossingDynamics {
  /** Lowered arms for the drive car (hinge → tip footprints; down once the arm is ≥ ARM_BLOCK_AT). */
  obstacles: DynamicObstacles;
  /** Stop from the first warning until the barriers are up again. */
  isClosed(id: string): boolean;
  update(dt: number): void;
  /**
   * The sweep of every car of every train that moved in the latest update; the bodies are
   * reused and stay valid until the next one.
   */
  forEachMovingTrain(visit: (body: MovingBody) => void): void;
  heardTrains(): readonly HeardTrain[];
  /** Trains that stand at the station now. */
  forEachStandingTrain(visit: (train: StandingTrain) => void): void;
  /** `place` is the middle of the crossing; `arm` is 1 when the arms are down. */
  forEachCrossing(
    visit: (
      index: number,
      place: { x: number; y: number; z: number },
      closed: boolean,
      arm: number,
    ) => void,
  ): void;
  debug: CrossingDebug;
  dispose(): void;
}

export type { TrainRoute } from './rail-routes';

/** An arm blocks the car once it has come down this far (1 = horizontal). */
export const ARM_BLOCK_AT = 0.75;
const APPROACH = 250;
const RELEASE_S = 4;
/** Arm travel from vertical to horizontal. */
const ARM_S = 3;
const END_PAUSE_S = 8;
const FLASH_HZ = 1;
const MAX_TRAINS = 3;
/** A fresh train starts at least this far (along its route) from every crossing it passes. */
const START_CLEAR = 500;
/** A train keeps this far from shared track while the other train is on it. */
const BLOCK_MARGIN = 60;
/** Locomotive first, then three carriages. */
const CARS = [17, 24, 24, 24];
const CAR_GAP = 1;
/** The car body, as drawn: shorter than its slot, window band widest, rails to roof top. */
const CAR_END_INSET = 0.4;
const CAR_WIDTH = 3.16;
const CAR_HEIGHT = 3.6;
export const TRAIN_LENGTH = CARS.reduce((sum, l) => sum + l, 0) + CAR_GAP * (CARS.length - 1);

function num(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function pair(v: unknown): v is [number, number] {
  return Array.isArray(v) && v.length === 2 && num(v[0]) && num(v[1]);
}

/** Validates crossings.json; null when it is absent or malformed (the static world still works). */
export function parseCrossingManifest(raw: unknown): CrossingManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.format !== 'bell-okhtyrka-crossings' || r.version !== 1) return null;
  if (!Array.isArray(r.crossings) || !Array.isArray(r.rails)) return null;
  const lamp = r.lamp as Record<string, unknown> | undefined;
  const crossings: CrossingRecord[] = [];
  for (const c of r.crossings as Record<string, unknown>[]) {
    if (!c || !pair(c.centre) || !pair(c.road) || !pair(c.rail)) return null;
    if (!Array.isArray(c.barriers) || !Array.isArray(c.signals)) return null;
    const barriers = (c.barriers as Record<string, unknown>[]).filter(
      b => num(b.x) && num(b.z) && num(b.y) && num(b.angle) && num(b.length),
    ) as unknown as CrossingBarrier[];
    const signals = (c.signals as Record<string, unknown>[]).filter(
      s => num(s.x) && num(s.z) && num(s.y) && num(s.angle),
    ) as unknown as CrossingSignal[];
    crossings.push({
      id: String(c.id),
      name: typeof c.name === 'string' ? c.name : '',
      centre: c.centre,
      road: c.road,
      rail: c.rail,
      halfLength: num(c.halfLength) ? c.halfLength : 3,
      halfWidth: num(c.halfWidth) ? c.halfWidth : 4,
      barriers,
      signals,
    });
  }
  const rails: RailRecord[] = [];
  for (const rail of r.rails as Record<string, unknown>[]) {
    const points = rail?.points;
    if (!Array.isArray(points) || points.length < 2) continue;
    if (!points.every(p => Array.isArray(p) && p.length === 3 && p.every(num))) return null;
    rails.push({ id: String(rail.id), points: points as [number, number, number][] });
  }
  if (rails.length === 0) return null;
  return {
    lamp: {
      lateral: num(lamp?.lateral) ? lamp.lateral : 0.24,
      forward: num(lamp?.forward) ? lamp.forward : 0.125,
      radius: num(lamp?.radius) ? lamp.radius : 0.115,
    },
    crossings,
    rails,
  };
}

/** Writes the route point at `s` (clamped) into `out` = [x, y, z]; no allocation. */
export function sampleRoute(route: TrainRoute, s: number, out: Float64Array | number[]): void {
  const { xyz, arc } = route;
  const n = arc.length;
  const t = Math.max(0, Math.min(route.length, s));
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arc[mid]! <= t) lo = mid;
    else hi = mid;
  }
  const span = arc[hi]! - arc[lo]! || 1;
  const f = (t - arc[lo]!) / span;
  out[0] = xyz[lo * 3]! + (xyz[hi * 3]! - xyz[lo * 3]!) * f;
  out[1] = xyz[lo * 3 + 1]! + (xyz[hi * 3 + 1]! - xyz[lo * 3 + 1]!) * f;
  out[2] = xyz[lo * 3 + 2]! + (xyz[hi * 3 + 2]! - xyz[lo * 3 + 2]!) * f;
}

/** Arc length of the closest route point to (x, z), or null when farther than `maxDistance`. */
export function projectOnRoute(
  route: TrainRoute,
  x: number,
  z: number,
  maxDistance = ON_ROUTE,
): number | null {
  const { xyz, arc } = route;
  let best = maxDistance;
  let bestArc: number | null = null;
  for (let i = 1; i < arc.length; i++) {
    const ax = xyz[(i - 1) * 3]!;
    const az = xyz[(i - 1) * 3 + 2]!;
    const dx = xyz[i * 3]! - ax;
    const dz = xyz[i * 3 + 2]! - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < best) {
      best = d;
      bestArc = arc[i - 1]! + Math.sqrt(l2) * t;
    }
  }
  return bestArc;
}

/**
 * True while the train needs the crossing closed: its head is within `APPROACH` metres before
 * the crossing, or the crossing lies between head and tail. `direction` is the travel sign.
 */
export function trainNeedsCrossing(
  crossingArc: number,
  headArc: number,
  direction: number,
  length: number,
): boolean {
  const ahead = (crossingArc - headArc) * direction;
  return ahead <= APPROACH && ahead >= -length;
}

/** Train shuttle: runs the route end to end, pauses, and comes back. */
export interface TrainMotion {
  arc: number;
  direction: 1 | -1;
  pause: number;
}

/** Metres from the head to where it stops at the station, negative behind it. */
function toStop({ arc, direction }: TrainMotion, station: number | undefined): number {
  return station === undefined ? Infinity : (station - arc) * direction + TRAIN_LENGTH / 2;
}

/** `station`: arc of the route where the middle of the train stops on the way. */
export function advanceTrain(
  motion: TrainMotion,
  dt: number,
  routeLength: number,
  station?: number,
): void {
  if (motion.pause > 0) {
    motion.pause = Math.max(0, motion.pause - dt);
    return;
  }
  const rake = Math.min(TRAIN_LENGTH, routeLength);
  const ahead = toStop(motion, station);
  const step = travelNearStop(ahead, dt);
  motion.arc += motion.direction * step;
  if (step === ahead && !atStop(ahead)) {
    motion.pause = STOP_S;
    return;
  }
  // At either end the rake stops, then leaves the other way: the old tail becomes the head.
  if (motion.direction > 0 && motion.arc >= routeLength) {
    motion.arc = routeLength - rake;
    motion.direction = -1;
    motion.pause = END_PAUSE_S;
  } else if (motion.direction < 0 && motion.arc <= 0) {
    motion.arc = rake;
    motion.direction = 1;
    motion.pause = END_PAUSE_S;
  }
}

/** Body span [lo, hi] of a train in its route's arc. */
function bodySpan(motion: TrainMotion): [number, number] {
  const tail = motion.arc - motion.direction * TRAIN_LENGTH;
  return motion.arc < tail ? [motion.arc, tail] : [tail, motion.arc];
}

/** True when the body overlaps any interval widened by `margin`. */
export function spanTouches(
  lo: number,
  hi: number,
  intervals: readonly (readonly [number, number])[],
  margin: number,
): boolean {
  for (const [a, b] of intervals) if (hi >= a - margin && lo <= b + margin) return true;
  return false;
}

/**
 * Start pose for a fresh train: the body at least `START_CLEAR` m (along the route) from every
 * crossing it serves and off the shared track, heading for the nearest crossing ahead so the
 * first closing comes soon. Falls back to a shorter clearance on short routes.
 */
export function startMotion(
  routeLength: number,
  crossingArcs: readonly number[],
  blocks: readonly (readonly [number, number])[],
): TrainMotion {
  const rake = Math.min(TRAIN_LENGTH, routeLength);
  for (const clear of [START_CLEAR, START_CLEAR / 2, 0]) {
    let best: TrainMotion | null = null;
    let bestAhead = Infinity;
    for (let head = rake; head <= routeLength - rake + 1e-6; head += 10) {
      for (const direction of [1, -1] as const) {
        // Both ends of the body stay inside the route.
        const tail = head - direction * TRAIN_LENGTH;
        if (tail < 0 || tail > routeLength) continue;
        const lo = Math.min(head, tail);
        const hi = Math.max(head, tail);
        if (spanTouches(lo, hi, blocks, BLOCK_MARGIN)) continue;
        if (crossingArcs.some(c => c > lo - clear && c < hi + clear)) continue;
        let ahead = Infinity;
        for (const c of crossingArcs) {
          const d = (c - head) * direction;
          if (d > 0 && d < ahead) ahead = d;
        }
        if (!best || ahead < bestAhead) {
          best = { arc: head, direction, pause: 0 };
          bestAhead = ahead;
        }
      }
    }
    if (best) return best;
  }
  return { arc: rake, direction: 1, pause: 0 };
}

interface CrossingRuntime {
  record: CrossingRecord;
  /** Arc on each train's route, NaN when the crossing is not on it. */
  arcs: Float64Array;
  forced: boolean | null;
  closed: boolean;
  release: number;
  /** 0 = arm up, 1 = arm down */
  arm: number;
  /** Index in the manifest, the key into the instanced visuals. */
  index: number;
  lit: number;
}

interface TrainRuntime {
  route: TrainRoute;
  /** Null when the train does not pass the station. */
  station: StationStop | null;
  /** How many times it has come to the station. */
  calls: number;
  motion: TrainMotion;
  /** Track shared with another train, in this route's arc. */
  blocks: [number, number][];
  cars: AbstractMesh[];
  waiting: boolean;
  /** Seconds spent waiting for the shared track since the last move. */
  waited: number;
}

const TRAIN_COLORS = {
  body: new Color4(0.2, 0.42, 0.3, 1),
  loco: new Color4(0.62, 0.16, 0.12, 1),
  roof: new Color4(0.32, 0.33, 0.34, 1),
  window: new Color4(0.08, 0.1, 0.13, 1),
  wheel: new Color4(0.07, 0.07, 0.07, 1),
};

/**
 * One car as a single vertex-coloured mesh (local +z = travel direction). Every car of every
 * train is an instance of the locomotive or the carriage, so all trains cost two draw calls.
 */
function buildCarTemplate(scene: Scene, name: string, length: number, loco: boolean): Mesh {
  const parts: Mesh[] = [];
  const add = (w: number, h: number, d: number, y: number, z: number, color: Color4): void => {
    const box = MeshBuilder.CreateBox(
      `${name}/part${parts.length}`,
      { width: w, height: h, depth: d, faceColors: [color, color, color, color, color, color] },
      scene,
    );
    box.position.set(0, y, z);
    parts.push(box);
  };
  add(
    3.1,
    2.75,
    length - CAR_END_INSET,
    0.55 + 2.75 / 2,
    0,
    loco ? TRAIN_COLORS.loco : TRAIN_COLORS.body,
  );
  add(2.7, 0.3, length - 0.8, 3.45, 0, TRAIN_COLORS.roof);
  add(CAR_WIDTH, 0.55, length - (loco ? 6 : 2.5), 2.35, loco ? -1.5 : 0, TRAIN_COLORS.window);
  if (loco) add(2.9, 0.7, 0.08, 2.4, length / 2 - 0.16, TRAIN_COLORS.window);
  for (const end of [-1, 1]) add(2.4, 0.5, 3, 0.3, end * (length / 2 - 3.2), TRAIN_COLORS.wheel);
  if (!loco) for (const end of [-1, 1]) doorParts(add, end * DOOR_Z_M);
  const mesh = Mesh.MergeMeshes(parts, true, true)!;
  mesh.name = name;
  mesh.isPickable = false;
  return mesh;
}

export function chooseCrossingRoutes(manifest: CrossingManifest): TrainRoute[] {
  return chooseTrainRoutes(
    manifest.rails,
    manifest.crossings.map(c => c.centre),
    MAX_TRAINS,
    letsPeopleOut,
  );
}

export function createCrossingDynamics(
  scene: Scene,
  manifest: CrossingManifest,
  routes: readonly TrainRoute[] = chooseCrossingRoutes(manifest),
  elapsed?: () => number,
): CrossingDynamics {
  const root = new TransformNode('dynamic/crossings', scene);

  const visuals = createCrossingVisuals(scene, root, manifest);

  const crossings: CrossingRuntime[] = manifest.crossings.map((record, index) => {
    const arcs = new Float64Array(routes.length);
    routes.forEach((route, i) => {
      arcs[i] = projectOnRoute(route, record.centre[0], record.centre[1]) ?? NaN;
    });
    const runtime: CrossingRuntime = {
      record,
      arcs,
      forced: null,
      closed: false,
      release: 0,
      arm: 0,
      index,
      lit: -1,
    };
    return runtime;
  });

  const trainMaterial = new StandardMaterial('dynamic/train', scene);
  trainMaterial.diffuseColor = new Color3(1, 1, 1);
  trainMaterial.specularColor = new Color3(0.08, 0.08, 0.08);
  trainMaterial.freeze();
  const locoTemplate = buildCarTemplate(scene, 'dynamic/train/loco', CARS[0]!, true);
  const carriageTemplate = buildCarTemplate(scene, 'dynamic/train/carriage', CARS[1]!, false);
  for (const template of [locoTemplate, carriageTemplate]) {
    template.material = trainMaterial;
    template.parent = root;
  }
  const doors = createTrainDoors(scene, trainMaterial);
  const trains: TrainRuntime[] = routes.map((route, t) => {
    const blocks = sharedIntervals(
      route,
      routes.filter((_, i) => i !== t),
    );
    const crossingArcs = crossings.map(c => c.arcs[t]!).filter(a => !Number.isNaN(a));
    const cars = CARS.map((_, index): AbstractMesh => {
      const template = index === 0 ? locoTemplate : carriageTemplate;
      // The first train uses the templates themselves; the rest are instances.
      if (t === 0 && index <= 1) return template;
      const car = template.createInstance(`dynamic/train${t}/car${index}`);
      car.parent = root;
      car.isPickable = false;
      return car;
    });
    return {
      route,
      station: stationStop(route),
      calls: 0,
      motion: startMotion(route.length, crossingArcs, blocks),
      blocks,
      cars,
      waiting: false,
      waited: 0,
    };
  });

  const sweeps = createTrainSweeps(
    trains.map(train => train.cars),
    CARS.map(length => ({ length: length - CAR_END_INSET, width: CAR_WIDTH, height: CAR_HEIGHT })),
  );
  const shades = groundShades(scene);
  for (const { cars } of trains)
    cars.forEach((car, i) =>
      shades?.follow(car, { width: CAR_WIDTH, length: CARS[i]!, height: CAR_HEIGHT }),
    );
  let paused = false;
  let clock = 0;
  /** Index of the train that holds the shared track, -1 when it is free. */
  let owner = -1;
  const front = new Float64Array(3);
  const back = new Float64Array(3);
  const trial: TrainMotion = { arc: 0, direction: 1, pause: 0 };

  /**
   * A train at the station takes the track ahead before it leaves: it waits for it at the platform,
   * with its doors open, and not further on in front of a closed crossing.
   */
  const touchesBlock = (train: TrainRuntime, motion: TrainMotion): boolean => {
    if (train.blocks.length === 0) return false;
    const [lo, hi] = bodySpan(motion);
    const gone = -toStop(motion, train.station?.arc);
    const leaving = atStop(gone) ? motion.pause <= LEAVE_S : gone > 0 && gone < EXIT_M;
    const reach = leaving ? EXIT_M - gone : 0;
    return spanTouches(
      lo - (motion.direction < 0 ? reach : 0),
      hi + (motion.direction > 0 ? reach : 0),
      train.blocks,
      BLOCK_MARGIN,
    );
  };

  const resetOwner = (): void => {
    owner = trains.findIndex(train => touchesBlock(train, train.motion));
  };

  const placeTrain = (train: TrainRuntime): void => {
    // Car centres trail the head against the direction of travel.
    const { motion, route } = train;
    let offset = 0;
    for (let i = 0; i < train.cars.length; i++) {
      const length = CARS[i]!;
      const centre = motion.arc - motion.direction * (offset + length / 2);
      sampleRoute(route, centre + motion.direction * length * 0.35, front);
      sampleRoute(route, centre - motion.direction * length * 0.35, back);
      const car = train.cars[i]!;
      car.position.set(
        (front[0]! + back[0]!) / 2,
        (front[1]! + back[1]!) / 2,
        (front[2]! + back[2]!) / 2,
      );
      const dx = front[0]! - back[0]!;
      const dz = front[2]! - back[2]!;
      car.rotation.y = Math.atan2(dx, dz);
      car.rotation.x = -Math.atan2(front[1]! - back[1]!, Math.hypot(dx, dz) || 1);
      offset += length + CAR_GAP;
    }
  };

  /**
   * Moves one train. Shared track is one block: a train enters it only while no other train
   * holds it, and otherwise waits at its edge on its own track; the longest wait goes next.
   */
  const stepTrain = (index: number, dt: number): void => {
    const train = trains[index]!;
    trial.arc = train.motion.arc;
    trial.direction = train.motion.direction;
    trial.pause = train.motion.pause;
    advanceTrain(trial, dt, train.route.length, train.station?.arc);
    const inside = touchesBlock(train, trial);
    if (inside && owner !== index) {
      // First come, first served: a free block goes to the train that has waited longest.
      const free =
        owner === -1 &&
        !trains.some((other, j) => j !== index && other.waiting && other.waited > train.waited);
      if (!free) {
        train.waiting = true;
        train.waited += dt;
        return;
      }
      owner = index;
    }
    train.waiting = false;
    train.waited = 0;
    if (!inside && owner === index) owner = -1;
    if (trial.pause === STOP_S) train.calls++;
    train.motion.arc = trial.arc;
    train.motion.direction = trial.direction;
    train.motion.pause = trial.pause;
  };

  /** Steps and places one train, recording the sweep when it really travelled. */
  const driveTrain = (index: number, dt: number): void => {
    const train = trains[index]!;
    const { motion, route } = train;
    const { arc, direction } = motion;
    sweeps.begin(index);
    stepTrain(index, dt);
    if (motion.direction === direction) {
      placeTrain(train);
      if (motion.arc !== arc) sweeps.end(index);
      return;
    }
    // It reached an end and turned round: sweep up to the buffers, not across the swap of ends.
    const { arc: restart, direction: back } = motion;
    motion.arc = direction > 0 ? route.length : 0;
    motion.direction = direction;
    placeTrain(train);
    if (motion.arc !== arc) sweeps.end(index);
    motion.arc = restart;
    motion.direction = back;
    placeTrain(train);
  };

  const applyArms = (crossing: CrossingRuntime): void => {
    const angle = crossing.arm * (Math.PI / 2);
    for (const tilt of visuals.tilts[crossing.index]!) tilt.rotation.x = angle;
    visuals.applyArms(crossing.index);
  };

  // Ground footprint of each lowered arm: hinge to tip along the arm yaw (atan2(dx, dz)).
  // The deck: the strip between a crossing's arms along the road, as wide as the arms reach.
  const decks = crossings.map(crossing => {
    const { centre, road, barriers } = crossing.record;
    const rl = Math.hypot(road[0], road[1]) || 1;
    const rx = road[0] / rl;
    const rz = road[1] / rl;
    let along = Infinity;
    let lateral = 0;
    for (const b of barriers) {
      along = Math.min(along, Math.abs((b.x - centre[0]) * rx + (b.z - centre[1]) * rz));
      for (const t of [0, b.length]) {
        const px = b.x + Math.sin(b.angle) * t - centre[0];
        const pz = b.z + Math.cos(b.angle) * t - centre[1];
        lateral = Math.max(lateral, Math.abs(px * -rz + pz * rx));
      }
    }
    return {
      cx: centre[0],
      cz: centre[1],
      rx,
      rz,
      along: Number.isFinite(along) ? along : 0,
      lateral: lateral + 1,
    };
  });
  const arms = crossings.flatMap((crossing, ci) =>
    crossing.record.barriers.map(b => ({
      crossing,
      deck: decks[ci]!,
      id: crossing.record.id,
      ax: b.x,
      az: b.z,
      bx: b.x + Math.sin(b.angle) * b.length,
      bz: b.z + Math.cos(b.angle) * b.length,
    })),
  );
  const obstacles: DynamicObstacles = {
    forEachArm(minX: number, minZ: number, maxX: number, maxZ: number, visit: ArmVisitor): void {
      for (let slot = 0; slot < arms.length; slot++) {
        const a = arms[slot]!;
        if (Math.max(a.ax, a.bx) < minX || Math.min(a.ax, a.bx) > maxX) continue;
        if (Math.max(a.az, a.bz) < minZ || Math.min(a.az, a.bz) > maxZ) continue;
        visit(slot, a.id, a.ax, a.az, a.bx, a.bz, a.crossing.arm >= ARM_BLOCK_AT);
      }
    },
    onDeck(slot: number, x: number, z: number): boolean {
      const d = arms[slot]?.deck;
      if (!d) return false;
      const dx = x - d.cx;
      const dz = z - d.cz;
      return (
        Math.abs(dx * d.rx + dz * d.rz) < d.along && Math.abs(dx * -d.rz + dz * d.rx) < d.lateral
      );
    },
  };

  const gates = (dt: number, display: boolean): void => {
    const flash = Math.floor(clock * FLASH_HZ * 2) % 2;
    for (const crossing of crossings) {
      let train = false;
      for (let t = 0; t < trains.length && !train; t++) {
        const arc = crossing.arcs[t]!;
        const motion = trains[t]!.motion;
        train =
          !Number.isNaN(arc) && trainNeedsCrossing(arc, motion.arc, motion.direction, TRAIN_LENGTH);
      }
      const needed = crossing.forced ?? train;
      if (needed) {
        crossing.closed = true;
        crossing.release = crossing.forced === null ? RELEASE_S : 0;
      } else if (crossing.closed) {
        crossing.release -= dt;
        if (crossing.release <= 0) crossing.closed = false;
      }
      const target = crossing.closed ? 1 : 0;
      if (crossing.arm !== target) {
        const step = dt / ARM_S;
        crossing.arm =
          target > crossing.arm
            ? Math.min(1, crossing.arm + step)
            : Math.max(0, crossing.arm - step);
        if (display) applyArms(crossing);
      }
      if (!display) continue;
      // Lamps alternate left/right while closing, closed or still rising.
      const lit = crossing.closed || crossing.arm > 0 ? flash : -1;
      if (lit !== crossing.lit) {
        crossing.lit = lit;
        visuals.setLit(crossing.index, lit);
      }
    }
  };
  const directions = trains.map(t => t.motion.direction);
  const fromRoom =
    elapsed &&
    railClock(
      elapsed,
      (dt, barriers) => {
        for (let i = 0; i < trains.length; i++) stepTrain(i, dt);
        if (barriers) gates(dt, false);
      },
      (time, sweep) => {
        clock = time;
        for (let i = 0; i < trains.length; i++) {
          const train = trains[i]!;
          const moved =
            sweep &&
            directions[i] === train.motion.direction &&
            !train.waiting &&
            !train.motion.pause;
          if (moved) sweeps.begin(i);
          placeTrain(train);
          if (moved) sweeps.end(i);
          directions[i] = train.motion.direction;
        }
        for (const crossing of crossings) applyArms(crossing);
        gates(0, true);
      },
    );
  const update = (dt: number): void => {
    move(dt);
    moveDoors();
  };
  const move = (dt: number): void => {
    sweeps.clear();
    if (fromRoom) {
      if (!paused && dt > 0) fromRoom();
      return;
    }
    clock += dt;
    for (let t = 0; t < trains.length; t++) {
      if (paused) placeTrain(trains[t]!);
      else driveTrain(t, dt);
    }
    gates(dt, true);
  };
  resetOwner();
  for (const train of trains) placeTrain(train);

  const standing: StandingTrain = {
    train: 0,
    call: 0,
    side: 'platform',
    open: 0,
    shutsInS: 0,
    doors: [],
    cars: [],
  };
  /** The carriages open the door nearer to the middle of the train, on the side of the way out. */
  const openings = trains.map(({ cars, station }) =>
    station ? cars.slice(1).map((car, i) => doors.add(car, i === 0 ? -1 : 1)) : [],
  );
  const isStanding = ({ motion, station }: TrainRuntime): boolean =>
    motion.pause > 0 && atStop(toStop(motion, station?.arc));
  const moveDoors = (): void => {
    trains.forEach((train, t) => {
      const open = isStanding(train) ? doorsAt(train.motion.pause) : 0;
      for (const door of openings[t]!) door.slide(open, train.station!);
    });
  };

  const findCrossing = (id: string): CrossingRuntime => {
    const crossing = crossings.find(c => c.record.id === String(id));
    if (!crossing) throw new Error(`unknown crossing ${id}`);
    return crossing;
  };
  const trainState = (train: TrainRuntime) => {
    sampleRoute(train.route, train.motion.arc, front);
    return {
      arc: train.motion.arc,
      direction: train.motion.direction,
      length: TRAIN_LENGTH,
      routeLength: train.route.length,
      waiting: train.waiting,
      x: front[0]!,
      y: front[1]!,
      z: front[2]!,
    };
  };

  const debug: CrossingDebug = {
    trigger(id, closed = true) {
      findCrossing(id).forced = closed;
    },
    trainFor(id) {
      const arcs = findCrossing(id).arcs;
      const train = arcs.findIndex(a => !Number.isNaN(a));
      return train < 0 ? null : { train, arc: arcs[train]! };
    },
    setTrainArc(arc, direction = 1, train = 0) {
      const runtime = trains[train];
      if (!runtime) throw new Error(`no train ${train}`);
      runtime.motion.arc = Math.max(0, Math.min(runtime.route.length, arc));
      runtime.motion.direction = direction;
      runtime.motion.pause = 0;
      resetOwner();
      sweeps.clear();
      placeTrain(runtime);
    },
    pause(value) {
      paused = value;
    },
    snap() {
      update(0);
      for (const crossing of crossings) {
        crossing.arm = crossing.closed ? 1 : 0;
        applyArms(crossing);
      }
      update(0);
    },
    state() {
      const all = trains.map(trainState);
      return {
        train: all[0]!,
        trains: all,
        crossings: crossings.map(c => {
          const train = c.arcs.findIndex(a => !Number.isNaN(a));
          return {
            id: c.record.id,
            name: c.record.name,
            arc: train < 0 ? null : c.arcs[train]!,
            train: train < 0 ? null : train,
            arcs: Array.from(c.arcs, a => (Number.isNaN(a) ? null : a)),
            closed: c.closed,
            arm: c.arm,
            lit: c.lit >= 0,
          };
        }),
      };
    },
  };

  const heard = trains.map((_, t) => ({
    arc: 0,
    direction: 1 as 1 | -1,
    speed: 0,
    head: { x: 0, y: 0, z: 0 },
    tail: { x: 0, y: 0, z: 0 },
    crossingArcs: crossings.map(c => c.arcs[t]!).filter(a => !Number.isNaN(a)),
  }));
  const places = manifest.crossings.map(({ centre, signals, barriers }) => ({
    x: centre[0],
    y: signals[0]?.y ?? barriers[0]?.y ?? 0,
    z: centre[1],
  }));

  return {
    obstacles,
    update,
    heardTrains() {
      trains.forEach(({ motion, route, station, waiting }, t) => {
        const train = heard[t]!;
        train.arc = motion.arc;
        train.direction = motion.direction;
        train.speed =
          paused || waiting || motion.pause > 0 ? 0 : speedAt(toStop(motion, station?.arc));
        for (const [end, arc] of [
          [train.head, motion.arc],
          [train.tail, motion.arc - motion.direction * TRAIN_LENGTH],
        ] as const) {
          sampleRoute(route, arc, front);
          end.x = front[0]!;
          end.y = front[1]!;
          end.z = front[2]!;
        }
      });
      return heard;
    },
    forEachStandingTrain(visit) {
      trains.forEach((train, t) => {
        if (!isStanding(train)) return;
        standing.train = t;
        standing.call = train.calls;
        standing.side = train.station!.side;
        standing.open = doorsAt(train.motion.pause);
        standing.shutsInS = Math.max(0, train.motion.pause - LEAVE_S);
        standing.doors = openings[t]!.map(door => door.place(train.station!));
        standing.cars = train.cars.map(({ position, rotation }, i) => ({
          x: position.x,
          z: position.z,
          yaw: rotation.y,
          length: CARS[i]! + CAR_GAP,
        }));
        visit(standing);
      });
    },
    forEachCrossing(visit) {
      for (const { index, closed, arm } of crossings) visit(index, places[index]!, closed, arm);
    },
    isClosed: id => crossings.some(c => c.record.id === id && (c.closed || c.arm > 0)),
    forEachMovingTrain: sweeps.forEach,
    debug,
    dispose() {
      sweeps.clear();
      root.dispose(false, true);
      visuals.dispose();
      trainMaterial.dispose();
      doors.dispose();
    },
  };
}

/** Fetches and builds the crossings; null when the package has no (valid) crossings.json. */
export async function loadCrossingDynamics(
  scene: Scene,
  url: string,
  elapsed?: () => number,
): Promise<CrossingDynamics | null> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) return null;
  const manifest = parseCrossingManifest(await res.json());
  if (!manifest) return null;
  // Route search and mesh building run in separate tasks so neither stalls a streaming frame long.
  const routes = chooseCrossingRoutes(manifest);
  await new Promise(resolve => setTimeout(resolve, 0));
  return createCrossingDynamics(scene, manifest, routes, elapsed);
}
