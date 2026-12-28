// Pure Okhtyrka traffic: cars that live on the street network round the player. No Babylon
// imports: driving, junctions, wrecks, level crossings and stops for people are testable alone.
import { streetCars, type StreetCars } from './street-cars';
import { roomWord } from '../net/room-time';
import type { SurfaceHeightSource } from '../drive/surface-index';
import type { ImpactPoint } from '../drive/impact-geometry';
import type { TrafficObstacles } from './traffic-arms';
import { createBusYield } from './bus-yield';
import { BodyTable, type RoadBody } from './traffic-bodies';
import { createPeopleGrid, type AddPerson } from './people-grid';
import type { RoadRules } from './road-rules';
import { PERSON_BLOCKER, createTrafficCar, resetTrafficCar, type TrafficCar } from './traffic-car';
import { createContactStep } from './traffic-contact';
import { createDriver, startSpeed, type DriverWorld } from './traffic-driver';
import { buildTrafficGraph, type TrafficGraph } from './traffic-graph';
import { createRoadHeight } from './traffic-height';
import { createTrafficPool, VISIBLE_RADIUS_M, type TrafficViewer } from './traffic-pool';
import {
  moveBody,
  poseOnRibbon,
  probeRibbon,
  settleOnRibbon,
  settleWreck,
  steerAside,
} from './traffic-pose';
import { RIBBON_AHEAD, RIBBON_STEP_M } from './traffic-ribbon';
import { nextRandom, type Seeded } from './traffic-roads';
import { createPen } from './traffic-pen';
import { weightedIndex } from './traffic-spots';
import type { TrafficTerrain } from './traffic-terrain';
import {
  pushOthers,
  slideWreck,
  startWreck,
  type CollideCircle,
  type TrafficHit,
} from './traffic-wreck';

export type { TrafficObstacles } from './traffic-arms';
export type { TrafficCar } from './traffic-car';
export const TRAFFIC_CAR_COUNT = 48;
export { VISIBLE_RADIUS_M };
/** Paint slots; traffic.ts maps them to the paints of the car catalogue. */
export const TRAFFIC_COLOR_COUNT = 3;
/** Drivers may cruise this far below the speed of a street. */
const PACE_SPREAD = 0.12;
/** Ribbon drawn behind a new car, so that its rear wheels stand on it, m. */
const BEHIND_M = 4.5;
/** Cars left or shoved onto the road by the player that others must see. */
export const EXTRA_BODIES = 24;
/** All scheduled buses and space to turn, even if a queue brings them together. */
const TRANSIT_BODIES = 48;
/** Tries to find a free place for a car at the start, and the room it wants, m. */
const START_TRIES = 24;
const START_CLEAR_M = 9;
/** A driver honks after waiting this long for the player or a wreck, then keeps quiet, s. */
const HORN_WAIT_S = 3.5;
const HORN_REST_S = 9;
const HORN_REACH_M = 55;
/** After this long a driver who cannot get past turns round, s. */
const TURN_BACK_S = 13;
/** And one who waits this long for somebody who will not get out of the road, s. */
const PERSON_PATIENCE_S = 30;
/** The player on foot counts on a zebra this far beside the road, m. */
const WALKER_MARGIN_M = 0.8;
/** Fixed so every client and every test builds the same streets, speeds and colours. */
const SEED = 0x57a3c1;

/** The slice of `drive.json` traffic needs; `roads` stays unknown until it is parsed. */
export interface TrafficSurface {
  terrain: TrafficTerrain;
  /** Outer 15.6 km region DEM, used outside the city terrain rectangle. */
  regionTerrain?: TrafficTerrain;
  /** [kind, [[x,z], …]][] from the package and the OSM way of each row; absent in older ones. */
  roads?: unknown;
  roadIds?: unknown;
  /** Low-detail outer-region roads, same shape as `roads`. */
  regionRoads?: unknown;
  /** `drive.json` bridge decks `[halfWidth, x, z, h, …][]`; traffic rides on top of them. */
  bridges?: unknown;
}

export interface TrafficPathOptions {
  roomSeed?: number | undefined;
  /** Rendered ground surface; absent falls back to DEM + ROAD_LIFT_M. */
  surface?: SurfaceHeightSource | null;
  /** Walls for sliding wrecks. */
  collide?: CollideCircle | null;
  /** A driver lost patience at (x, z). */
  onHorn?: (x: number, z: number, index: number) => void;
}

export interface TrafficPath {
  street: StreetCars;
  readonly graph: TrafficGraph;
  readonly cars: readonly TrafficCar[];
  /** Advances visible cars; dt in seconds. Cars stop for `walker` and for `player`, a car. */
  update(
    dt: number,
    viewer: TrafficViewer,
    walker?: ImpactPoint | null,
    player?: RoadBody | null,
    buses?: readonly RoadBody[],
  ): void;
  /** Brings cars left behind back to the streets round the viewer. */
  populate(dt: number, viewer: TrafficViewer, buses?: readonly RoadBody[]): void;
  /** Lowered level-crossing arms the cars must stop for; null clears them. */
  setObstacles(obstacles: TrafficObstacles | null): void;
  /** Shooting at `at`: drivers round it stop or speed away; null when it is over. */
  panic(at: { x: number; z: number } | null): void;
  /** Zebras and traffic lights the drivers obey; null: none. */
  setRules(rules: RoadRules | null): void;
  /** Whoever is on foot; asked once a step. */
  setPeople(visit: ((add: AddPerson) => void) | null): void;
  /** Visits standing cars the player left on the road. */
  setParked(visit: ((add: (body: RoadBody) => void) => void) | null): void;
  /** Cars allowed on the road; the others leave when nobody looks. */
  setLimit(count: number): void;
  /** Puts a car on a street at `distance` metres from its first point. */
  place(index: number, edge: number, distance: number, direction?: 1 | -1): void;
  crash(index: number, hit: TrafficHit): void;
}

export function createTrafficPath(
  source: TrafficSurface,
  count = TRAFFIC_CAR_COUNT,
  options: TrafficPathOptions = {},
): TrafficPath {
  const graph = buildTrafficGraph(source);
  const seed = options.roomSeed === undefined ? SEED : roomWord(options.roomSeed, 3);
  const heightAt = createRoadHeight(source, options.surface ?? null);
  const pen = createPen(graph);
  const drive = createDriver();
  const collide = options.collide ?? null;
  const total = graph.edges.length > 0 ? count : 0;
  const cars = Array.from({ length: total }, (_, index) =>
    createTrafficCar(seed + index * 7919, index % TRAFFIC_COLOR_COUNT),
  );
  const bodies = new BodyTable(total + 1 + EXTRA_BODIES + TRANSIT_BODIES);
  const people = createPeopleGrid();
  const { leaveRoom, reset } = createBusYield(total, bodies, people);
  const world: DriverWorld = {
    cars,
    bodies,
    obstacles: null,
    walker: null,
    now: 0,
    rules: null,
    people,
  };
  let visitPeople: ((add: AddPerson) => void) | null = null;
  let limit = total;
  let transit: readonly RoadBody[] | undefined;
  let visitParked: ((add: (body: RoadBody) => void) => void) | null = null;

  const place = (index: number, edge: number, distance: number, direction: 1 | -1 = 1): void => {
    const car = cars[index]!;
    resetTrafficCar(car);
    reset(index);
    const { route, ribbon } = car;
    route.pace = 1 - nextRandom(route) * PACE_SPREAD;
    car.travel = pen.place(route, ribbon, edge, distance, direction, BEHIND_M);
    for (let k = ribbon.first; k < ribbon.end; k++) probeRibbon(ribbon, k, heightAt);
    car.speed = ribbon.limitAt(car.travel);
    car.currentSpeed = startSpeed(car);
    poseOnRibbon(car);
  };

  const scatter = (): void => {
    const random: Seeded = { seed };
    let length = 0;
    const sums = graph.edges.map(edge => (length += edge.length));
    for (let i = 0; i < cars.length; i++) {
      for (let attempt = 0; attempt < START_TRIES; attempt++) {
        const at = nextRandom(random) * length;
        const edge = weightedIndex(sums, at);
        const road = graph.edges[edge]!;
        const direction = road.oneWay || nextRandom(random) < 0.5 ? 1 : -1;
        place(i, edge, sums[edge]! - at, direction);
        const { x, z } = cars[i]!;
        const near = (other: TrafficCar): boolean =>
          Math.hypot(other.x - x, other.z - z) < START_CLEAR_M &&
          Math.cos(other.yaw - cars[i]!.yaw) > 0;
        if (!cars.slice(0, i).some(near)) break;
      }
    }
  };
  scatter();

  const driveToContact = createContactStep();

  const extend = (car: TrafficCar): void => {
    const { ribbon, route } = car;
    while ((ribbon.end - 1) * RIBBON_STEP_M < car.travel + RIBBON_AHEAD * RIBBON_STEP_M) {
      pen.extend(route, ribbon);
      probeRibbon(ribbon, ribbon.end - 1, heightAt);
    }
  };

  /** A driver who cannot get past the player or a wreck turns round in the end. */
  const turnBack = (car: TrafficCar): void => {
    if (car.route.bus || car.yielding) return;
    if (car.blocker === PERSON_BLOCKER) {
      if (car.wait < PERSON_PATIENCE_S * car.route.pace) return;
    } else if (car.wait < TURN_BACK_S * car.route.pace || bodies.loose[car.blocker] !== 1) return;
    car.wait = 0;
    const index = Math.floor(car.travel / RIBBON_STEP_M);
    if (!pen.turnBack(car.route, car.ribbon, index)) return;
    car.promised = Math.min(car.promised, car.route.junctionEnd);
    extend(car);
  };

  const honk = (car: TrafficCar, index: number): void => {
    if (car.wait < HORN_WAIT_S || world.now < car.quietUntil) return;
    if (car.cameraDistance > HORN_REACH_M) return;
    const inTheWay =
      car.held || car.blocker >= cars.length || (cars[car.blocker]?.wrecked ?? false);
    if (!inTheWay) return;
    // Whether the listener heard a horn cannot change the next turn.
    const jitter =
      options.roomSeed === undefined
        ? nextRandom(car.route)
        : roomWord(car.route.seed, 6, index) / 2 ** 32;
    car.quietUntil = world.now + HORN_REST_S * (1 + jitter);
    options.onHorn?.(car.x, car.z, index);
  };

  const stepCar = (car: TrafficCar, index: number, dt: number): void => {
    const before = car.currentSpeed;
    const at = car.travel;
    let moved = drive(world, index, dt);
    if (transit?.length && leaveRoom(car, index, dt, world.obstacles)) {
      moved = car.travel - at;
      car.currentSpeed = 0;
      car.brake = 1;
    }
    if (moved > 0) {
      if (world.walker) driveToContact(car, moved, dt, world.walker);
      else car.travel += moved;
      extend(car);
    }
    settleOnRibbon(car, dt, heightAt);
    steerAside(car, Math.max(0, moved));
    moveBody(car, moved, (car.currentSpeed - before) / dt, dt);
    poseOnRibbon(car);
    honk(car, index);
    turnBack(car);
  };

  const stepWreck = (car: TrafficCar, index: number, dt: number): void => {
    const sliding = slideWreck(car, dt, collide);
    settleWreck(car, dt, sliding, heightAt);
    if (sliding) {
      bodies.set(index, car);
      pushOthers(cars, index, bodies);
    }
  };

  const street = streetCars(cars, graph, (index, edge, along, dir, seed, pace, travel) => {
    const car = cars[index]!;
    resetTrafficCar(car);
    reset(index);
    const { route, ribbon } = car;
    route.seed = seed;
    route.pace = pace;
    pen.place(route, ribbon, edge, along, dir, 0);
    car.travel = travel;
    for (let k = ribbon.first; k < ribbon.end; k++) probeRibbon(ribbon, k, heightAt);
    extend(car);
    car.speed = ribbon.limitAt(travel);
  });
  const pool = createTrafficPool(
    graph,
    cars,
    place,
    options.roomSeed === undefined ? undefined : roomWord(options.roomSeed, 4),
  );
  const measure = (car: TrafficCar, viewer: TrafficViewer): void => {
    car.cameraDistance = Math.hypot(car.x - viewer.x, car.z - viewer.z);
  };

  return {
    graph,
    street,
    cars,
    setObstacles(next) {
      world.obstacles = next;
    },
    panic(at) {
      world.shooting = at;
    },
    setRules(rules) {
      world.rules = rules;
    },
    setPeople(visit) {
      visitPeople = visit;
    },
    setParked(visit) {
      visitParked = visit;
    },
    setLimit(next) {
      limit = Math.min(Math.max(0, Math.floor(next)), cars.length);
    },
    place,
    crash(index, hit) {
      const car = cars[index];
      if (car && !car.absent) startWreck(car, hit);
    },
    populate(dt, viewer, buses) {
      transit = buses;
      pool.update(viewer, limit, dt, world.rules, transit);
    },
    update(dt, viewer, walker = null, player = null, buses) {
      const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
      if (buses) transit = buses;
      world.walker = walker;
      world.now += step;
      for (const car of cars) {
        measure(car, viewer);
        car.active = !car.absent && car.cameraDistance <= VISIBLE_RADIUS_M;
      }
      if (step === 0) return;
      bodies.fill(cars, VISIBLE_RADIUS_M, player, buses ?? transit, visitParked);
      people.clear();
      visitPeople?.(people.add);
      if (walker) people.add(walker.x, walker.y, walker.z, WALKER_MARGIN_M);
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i]!;
        if (!car.active) continue;
        if (car.wrecked) stepWreck(car, i, step);
        else stepCar(car, i, step);
        measure(car, viewer);
      }
    },
  };
}
