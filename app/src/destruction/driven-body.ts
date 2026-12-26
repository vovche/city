// The driven car as a rigid body for one contact: its velocity in the world and back again.
import { worldVelocity, type VehicleState } from '../drive/vehicle-dynamics';
import { boxFromPose, type GroundBox } from '../drive/city-collision';
import { carMass, setMass, type CrashBody } from './impulse';

/** A knock turns the car at most this fast, rad/s: it must stay drivable. */
const MAX_KNOCK_SPIN = 2.6;
/** Sideways speed that breaks the grip fully, m/s: the car slides off a hard side hit. */
const FULL_SLIDE_MPS = 7;

export interface DrivenBody extends CrashBody {
  length: number;
  width: number;
  box: GroundBox;
  /** Share of a broken thing's usual toll on the speed: less for a heavy car. */
  toll: number;
}

const velocity = { x: 0, z: 0 };

export function createDrivenBody(length: number, width: number): DrivenBody {
  const body: DrivenBody = {
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    spin: 0,
    invMass: 0,
    invInertia: 0,
    length,
    width,
    box: boxFromPose(0, 0, 0, length / 2, width / 2),
    toll: 1,
  };
  setMass(body, carMass(length, width), length, width);
  return body;
}

/** Where the car is after a push; its speed stays. */
export function moveBody(body: DrivenBody, x: number, z: number): void {
  body.x = body.box.cx = x;
  body.z = body.box.cz = z;
}

export function readDriven(
  body: DrivenBody,
  at: { x: number; z: number },
  car: VehicleState,
): void {
  worldVelocity(car, velocity);
  body.vx = velocity.x;
  body.vz = velocity.z;
  body.spin = car.yawRate;
  const sin = Math.sin(car.yaw);
  const cos = Math.cos(car.yaw);
  const { box } = body;
  box.ux = -sin;
  box.uz = -cos;
  box.vx = cos;
  box.vz = -sin;
  moveBody(body, at.x, at.z);
}

/** Gives the car the speed the body has after a hit. */
export function writeDriven(
  body: DrivenBody,
  at: { x: number; z: number },
  car: VehicleState,
): void {
  at.x = body.x;
  at.z = body.z;
  const sin = Math.sin(car.yaw);
  const cos = Math.cos(car.yaw);
  const slip = cos * body.vx - sin * body.vz;
  const knocked = Math.min(1, Math.abs(slip - car.slip) / FULL_SLIDE_MPS);
  car.slide = Math.max(car.slide, knocked);
  car.speed = -sin * body.vx - cos * body.vz;
  car.slip = slip;
  car.yawRate = Math.min(Math.max(body.spin, -MAX_KNOCK_SPIN), MAX_KNOCK_SPIN);
}
