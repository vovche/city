// The police cars that chase the player.
import type { Scene } from '@babylonjs/core/scene';
import { type CityCollision } from '../drive/city-collision';
import { frontWheelAngle } from '../drive/hero/hero-car';
import { type ImpactPoint, type MovingBody } from '../drive/impact-geometry';
import { handlingOf } from '../drive/handling';
import { type PhysicsChoice } from '../drive/realistic';
import type { DynamicObstacles } from '../drive/drive-arms';
import { type DriveSurface } from '../drive/drive';
import type { SurfaceHeightSource } from '../drive/surface-index';
import type { CarFleet } from '../drive/car-fleet';
import type { CarModelSpec } from '../traffic/car-catalog';
import { createPoliceCar, PATROL_MODELS, type PoliceCar } from './police-car-mesh';
import { clearLine } from './sight';
import { responseStreet, type Heading } from './response-street';
import { createTrail, type TrailPoint } from './pursuit';
import { chaseCar, updateChaser, CONTACT_REACH_M, type ChaseCar } from './chase-driver';

/** Full speed by stars, m/s. */
const TOP_MPS = [0, 0, 14, 17, 21, 24] as const;
/** Left this far behind, a car starts again nearer, m. */
const LOST_M = 180;
const RETRY_S = 1.6;
const STAGGER_S = 0.39;
const NEAR_JOIN_M = 53;
const FAR_JOIN_M = 82;
const CAR_SIGHT_M = 86;
const SOLID_ID = -1100;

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

type Car = ChaseCar & PoliceCar;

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
    nextModel++;
    return {
      ...car,
      ...chaseCar(scene, ports, surface, collision, start, car.spec, nextSolid--, road),
      spec: car.spec,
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
        const to = updateChaser(
          car,
          ports,
          dt,
          timeS,
          at,
          shore,
          TOP_MPS[stars] ?? 0,
          driving,
          trail,
        );
        const { x, y, z, yaw } = to;
        const { motor } = car;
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
