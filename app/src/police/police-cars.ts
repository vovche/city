// The police cars that chase the player.
import type { Scene } from '@babylonjs/core/scene';
import { boxFromPose, type CityCollision } from '../drive/city-collision';
import { frontWheelAngle } from '../drive/hero/hero-car';
import {
  bodiesHit,
  hitsPerson,
  movesForImpact,
  type ImpactPoint,
  type MovingBody,
} from '../drive/impact-geometry';
import { handlingOf } from '../drive/handling';
import { realCarOf, type PhysicsChoice } from '../drive/realistic';
import type { DynamicObstacles } from '../drive/drive-arms';
import { createDriveMode, type DriveMode, type DriveSurface } from '../drive/drive';
import type { SurfaceHeightSource } from '../drive/surface-index';
import type { CarFleet } from '../drive/car-fleet';
import type { CarModelSpec } from '../traffic/car-catalog';
import { createPoliceCar, PATROL_MODELS, type PoliceCar } from './police-car-mesh';
import { clearLine } from './sight';
import { dryLine } from './shore';
import { responseStreet, type Heading } from './response-street';
import {
  STOP_SHORT_M,
  createTrail,
  driveWay,
  roadFrom,
  type Chaser,
  type TrailPoint,
} from './pursuit';
import { turnBy, type Line } from './smooth-way';

/** Full speed by stars, m/s. */
const TOP_MPS = [0, 0, 14, 17, 21, 24] as const;
/** Left this far behind, a car starts again nearer, m. */
const LOST_M = 180;
/** A way by road is looked for again after this long, s. */
const WAY_S = 3;
const DIRECT_S = 0.46;
const STUCK_S = 0.82;
const REVERSE_S = 1.38;
const RESTART_GAP_M = 13;
const RETRY_S = 1.6;
const STAGGER_S = 0.39;
const NEAR_JOIN_M = 53;
const FAR_JOIN_M = 82;
const CAR_SIGHT_M = 86;
const SOLID_ID = -1100;
const CONTACT_REACH_M = 8;

export interface PoliceCarPorts {
  fleet(): CarFleet | null;
  models(): readonly CarModelSpec[];
  surface(): DriveSurface | null;
  collision(): CityCollision | null;
  ground: SurfaceHeightSource;
  physics(): PhysicsChoice;
  obstacles(): DynamicObstacles | null;
  nearbyCars(x: number, z: number, reach: number, visit: (body: MovingBody) => void): void;
  protectedPeople(x: number, z: number, reach: number): readonly ImpactPoint[];
  heading?(): number;
  wet(x: number, z: number): boolean;
  way(from: TrailPoint, to: TrailPoint): TrailPoint[] | null;
}

export interface PoliceCars {
  /** `driving`: the player is in a car; `at` where they are, null when nobody can be followed. */
  update(
    dt: number,
    at: TrailPoint | null,
    driving: boolean,
    count: number,
    stars: number,
    /** The player is on the water: cars drive by road to the bank and wait there. */
    shore?: TrailPoint | null,
  ): void;
  positions(): readonly Car[];
  sees(at: TrailPoint): boolean;
  forEachMovingCar(visit: (body: MovingBody) => void): void;
  clear(): void;
  dispose(): void;
}

type Car = Chaser &
  PoliceCar & {
    motor: DriveMode;
    collision: CityCollision;
    solid: number;
    sweep: MovingBody | null;
    blockers: MovingBody[];
    contacts: { protected: readonly ImpactPoint[] };
    stuckS: number;
    reverseS: number;
    backingSteer: number;
    /** On foot, on a short trail or ashore, follow a road to the last sighting. */
    road?: { line: Line | null; untilS: number };
  };

export function createPoliceCars(scene: Scene, ports: PoliceCarPorts): PoliceCars {
  const trail = createTrail();
  const cars: Car[] = [];
  let timeS = 0;
  let nextSolid = SOLID_ID;
  let nextModel = 0;
  let retryS = 0;

  const build = (place: number, goal: TrailPoint, onTrail: boolean): Car | null => {
    const fleet = ports.fleet();
    const surface = ports.surface();
    const collision = ports.collision();
    if (!fleet || !surface || !collision) return null;
    const preferred = PATROL_MODELS[nextModel % PATROL_MODELS.length];
    const handling = handlingOf(preferred);
    const free = (p: Heading) => {
      const r = handling.radius;
      if (ports.wet(p.x, p.z) || collision.fenced(p.x, p.z, r)) return false;
      for (const d of [-1.23, 0, 1.23])
        if (!collision.isClear(p.x + d * Math.sin(p.yaw), p.z + d * Math.cos(p.yaw), r))
          return false;
      let busy = false;
      ports.nearbyCars(p.x, p.z, CONTACT_REACH_M, body => {
        if (Math.hypot(body.to.x - p.x, body.to.z - p.z) < body.length * 0.5 + 3) busy = true;
      });
      return (
        !busy &&
        !ports
          .protectedPeople(p.x, p.z, 3.8)
          .some(person => Math.hypot(person.x - p.x, person.z - p.z) < 3.8)
      );
    };
    let start = onTrail ? trail.start(place) : null;
    let road: Car['road'];
    if (!start || !free(start)) {
      const yaw = (ports.heading?.() ?? 0) + (place === 0 ? 0 : Math.PI);
      const point = responseStreet(
        surface.roads ?? [],
        { ...goal, yaw },
        free,
        place === 0 ? NEAR_JOIN_M : FAR_JOIN_M,
      );
      if (!point) return null;
      start = { ...point, speed: 0, s: 0 };
      road = { line: null, untilS: 0 };
    }
    const car = createPoliceCar(scene, fleet, ports.models(), 'police', preferred);
    if (!car) return null;
    const { length, width, height } = car.spec;
    nextModel++;
    const blockers: MovingBody[] = [];
    const contacts: Car['contacts'] = { protected: [] };
    const motor: DriveMode = createDriveMode(scene, surface, collision, undefined, ports.ground, {
      hud: false,
      canMove(x, z, yaw) {
        if (ports.wet(x, z)) return false;
        const from = motor.pose();
        const to = { x, y: ports.ground.heightAt(x, z) ?? from.y, z, yaw };
        const body: MovingBody = { from, to, length, width, height };
        const closing = (other: ImpactPoint): boolean =>
          Math.hypot(to.x - other.x, to.z - other.z) <
          Math.hypot(from.x - other.x, from.z - other.z);
        return (
          !blockers.some(other => closing(other.to) && bodiesHit(body, other)) &&
          !contacts.protected.some(person => closing(person) && hitsPerson(body, person, person))
        );
      },
    });
    motor.setHandling(handlingOf(car.spec.id));
    motor.place(start.x, start.z, start.yaw);
    motor.setActive(true);
    const solid = nextSolid--;
    return {
      ...start,
      ...car,
      road,
      stuckS: 0,
      reverseS: 0,
      backingSteer: 0,
      motor,
      collision,
      solid,
      sweep: null,
      blockers,
      contacts,
    };
  };

  const remove = (car: Car): void => {
    car.collision.removeSolid(car.solid);
    car.motor.dispose();
    car.dispose();
  };
  const clear = (): void => {
    for (const car of cars.splice(0)) remove(car);
    retryS = 0;
  };

  return {
    update(dt, at, driving, count, stars, shore = null) {
      timeS += dt;
      if (at && driving && !shore) trail.add(at.x, at.z);
      while (cars.length > count) remove(cars.pop()!);
      for (let i = cars.length - 1; i >= 0; i--)
        if (at && Math.hypot(cars[i]!.x - at.x, cars[i]!.z - at.z) > LOST_M)
          remove(cars.splice(i, 1)[0]!);
      retryS = Math.max(0, retryS - dt);
      if (at && cars.length < count && !retryS) {
        const car = build(cars.length, shore ?? at, driving && !shore);
        retryS = car ? STAGGER_S : RETRY_S;
        if (car) cars.push(car);
      }
      for (const car of cars) {
        const { collision, motor, spec, solid } = car;
        const from = motor.pose();
        collision.removeSolid(solid);
        car.blockers.length = 0;
        ports.nearbyCars(from.x, from.z, CONTACT_REACH_M, body => {
          const pose = { ...body.to };
          car.blockers.push({ ...body, from: pose, to: pose });
        });
        car.contacts.protected = ports.protectedPeople(from.x, from.z, CONTACT_REACH_M);
        motor.setReal(ports.physics() === 'real' ? realCarOf(spec.id, spec.kind) : null);
        motor.setObstacles(ports.obstacles());
        const goal = shore ?? (car.road || !driving ? at : null);
        const far = at ? Math.hypot(car.x - at.x, car.z - at.z) : 0;
        if (!at || shore || far < RESTART_GAP_M) car.reverseS = car.stuckS = 0;
        if (car.reverseS > 0) {
          car.reverseS = Math.max(0, car.reverseS - dt);
          motor.update(dt, car.speed > -3.3 ? -0.79 : 0, car.backingSteer, false, false);
          Object.assign(car, motor.pose());
          if (!car.reverseS) car.road = { line: null, untilS: 0 };
        } else if (goal) {
          if (!car.road || timeS > car.road.untilS) {
            const blocked = (x: number, z: number) =>
              ports.wet(x, z) ||
              collision.fenced(x, z, 0.6) ||
              collision.collideCircle(x, z, 0.65, solid, true, true).hit;
            const direct = dryLine(blocked, car, goal, 1.45);
            const way = direct ? [goal] : (ports.way(car, goal) ?? []);
            car.road = { line: roadFrom(car, way), untilS: timeS + (direct ? DIRECT_S : WAY_S) };
          }
          const gap = Math.hypot(car.x - goal.x, car.z - goal.z);
          driveWay(car, motor, car.road.line, TOP_MPS[stars] ?? 0, dt, gap - STOP_SHORT_M);
        } else if (at && driving) trail.drive(car, motor, at, TOP_MPS[stars] ?? 0, dt);
        else driveWay(car, motor, null, 0, dt);
        const to = motor.pose();
        // If a target has doubled back, a full turn may not fit between kerbs.
        // Apply the same collision and pedestrian checks to the reversing leg.
        if (
          at &&
          !shore &&
          far > RESTART_GAP_M &&
          !car.reverseS &&
          Math.hypot(to.x - from.x, to.z - from.z) < 0.28 * dt
        ) {
          if ((car.stuckS += dt) > STUCK_S) {
            const angle = turnBy(to.yaw, Math.atan2(to.x - at.x, to.z - at.z));
            car.backingSteer = Math.max(-1, Math.min(1, angle * 1.63));
            car.reverseS = REVERSE_S;
            car.stuckS = 0;
          }
        } else car.stuckS = 0;
        const { x, y, z, yaw } = to;
        collision.setSolid(solid, boxFromPose(x, z, yaw, spec.length / 2, spec.width / 2));
        car.sweep = movesForImpact(from, to, spec, dt)
          ? {
              from,
              to,
              length: spec.length,
              width: spec.width,
              height: spec.height,
              police: true,
            }
          : null;
        ports.fleet()?.setPose(car.mesh, x, y, z, yaw, frontWheelAngle(motor.motion()));
        car.flash(timeS);
      }
    },
    positions: () => cars,
    sees(at) {
      return cars.some(
        car =>
          Math.hypot(car.x - at.x, car.z - at.z) <= CAR_SIGHT_M &&
          clearLine(
            (x, z) => car.collision.collideCircle(x, z, 0.1, car.solid, true).hit,
            car.x,
            car.z,
            at.x,
            at.z,
          ),
      );
    },
    forEachMovingCar(visit) {
      for (const car of cars) if (car.sweep) visit(car.sweep);
    },
    clear() {
      clear();
      trail.clear();
    },
    dispose: clear,
  };
}
