// Police patrols and the checkpoint van use the same car physics, turning,
// pedestrian protection and visibility-limited road pursuit.
import type { Scene } from '@babylonjs/core/scene';
import { boxFromPose, type CityCollision } from '../drive/city-collision';
import {
  bodiesHit,
  hitsPerson,
  movesForImpact,
  type ImpactPoint,
  type MovingBody,
} from '../drive/impact-geometry';
import { handlingOf } from '../drive/handling';
import { realCarOf } from '../drive/realistic';
import { createDriveMode, type DriveMode, type DriveSurface } from '../drive/drive';
import type { CarModelSpec } from '../traffic/car-catalog';
import type { PoliceCarPorts } from './police-cars';
import { dryLine } from './shore';
import {
  STOP_SHORT_M,
  driveWay,
  roadFrom,
  type Chaser,
  type TrailPoint,
  type Trail,
} from './pursuit';
import { turnBy, type Line } from './smooth-way';

export const CONTACT_REACH_M = 8;
/** A way by road is looked for again after this long, s. */
const WAY_S = 3;
const DIRECT_S = 0.46;
const STUCK_S = 0.82;
const REVERSE_S = 1.38;
const RESTART_GAP_M = 13;
export type ChaseSpec = Pick<CarModelSpec, 'id' | 'kind' | 'length' | 'width' | 'height'>;
export type ChaseCar = Chaser & {
  spec: ChaseSpec;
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

export function chaseCar(
  scene: Scene,
  ports: PoliceCarPorts,
  surface: DriveSurface,
  collision: CityCollision,
  start: Chaser,
  spec: ChaseSpec,
  solid: number,
  road: ChaseCar['road'],
): ChaseCar {
  const { length, width, height } = spec;
  const blockers: MovingBody[] = [];
  const contacts: ChaseCar['contacts'] = { protected: [] };
  const motor: DriveMode = createDriveMode(scene, surface, collision, undefined, ports.ground, {
    hud: false,
    canMove(x, z, yaw) {
      if (ports.wet(x, z)) return false;
      const from = motor.pose();
      const to = { x, y: ports.ground.heightAt(x, z) ?? from.y, z, yaw };
      const body: MovingBody = { from, to, length, width, height };
      const closing = (other: ImpactPoint): boolean =>
        Math.hypot(to.x - other.x, to.z - other.z) < Math.hypot(from.x - other.x, from.z - other.z);
      return (
        !blockers.some(other => closing(other.to) && bodiesHit(body, other)) &&
        !contacts.protected.some(person => closing(person) && hitsPerson(body, person, person))
      );
    },
  });
  motor.setHandling(handlingOf(spec.id));
  motor.setLongBody(length, width, false);
  motor.place(start.x, start.z, start.yaw);
  motor.setActive(true);
  return {
    ...start,
    spec,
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
}

export function updateChaser(
  car: ChaseCar,
  ports: PoliceCarPorts,
  dt: number,
  timeS: number,
  at: TrailPoint | null,
  shore: TrailPoint | null,
  limit: number,
  driving = false,
  trail?: Trail,
) {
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
    driveWay(car, motor, car.road.line, limit, dt, gap - STOP_SHORT_M);
  } else if (at && driving && trail) trail.drive(car, motor, at, limit, dt);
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
  const { x, z, yaw } = to;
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
  return to;
}
