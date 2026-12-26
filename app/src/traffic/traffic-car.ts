// State of one traffic car. Pure data; everything a frame touches is preallocated here.
import { Ribbon } from './traffic-ribbon';
import { createRoute, type Route } from './traffic-route';

/** Body size until the traffic layer assigns a model, m. */
const DEFAULT_LENGTH_M = 4.5;
const DEFAULT_WIDTH_M = 1.9;
const DEFAULT_HEIGHT_M = 1.5;

/** Below this speed a car counts as standing, m/s. */
export const STANDING_MPS = 0.2;
/** `blocker` of a car with a clear road. */
export const NO_BLOCKER = -1;
/** `blocker` of a car that waits for a walker or a level-crossing arm. */
export const OTHER_BLOCKER = -2;
/** `blocker` of a car at a red light: it keeps nobody's way at the junction. */
export const SIGNAL_BLOCKER = -3;
/** `blocker` of a car that waits for somebody on foot. */
export const PERSON_BLOCKER = -4;

export interface TrafficCar {
  /** Pose of the body centre on the road; yaw 0 looks to −z. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Speed the driver would like here, m/s. */
  speed: number;
  /** Actual speed, m/s. */
  currentSpeed: number;
  /** 0…TRAFFIC_COLOR_COUNT − 1; traffic.ts maps it to a paint slot. */
  color: number;
  /** Simulated and drawn in the last update. */
  active: boolean;
  cameraDistance: number;
  /** Body size, m; traffic.ts sets the model dimensions. */
  length: number;
  width: number;
  height: number;
  /** Resting until the walker leaves the bumper zone. */
  held: boolean;
  /** Takes no part in traffic: taken by the player, or over the car limit. */
  absent: boolean;
  /** Seconds since it left the road that way. */
  absentFor: number;

  /** Body movement on the springs: nose down while braking, outwards in a bend, rad. */
  dive: number;
  lean: number;
  /** Brake lamps 0…1, indicator −1/0/1, rolled and steered wheel angles, rad. */
  brake: number;
  signal: number;
  wheelSpin: number;
  wheelSteer: number;

  /** The way ahead and the distance driven along it, m. */
  readonly route: Route;
  readonly ribbon: Ribbon;
  travel: number;
  /** Seconds until the wheel heights under the car are read again. */
  settle: number;

  /** Metres to the right of the lane, wanted there, and the angle of the move (tangent). */
  shift: number;
  shiftWanted: number;
  shiftSlope: number;

  /** Junctions of the route below this number are entered or promised to this car. */
  promised: number;
  /** Clock time at which the car came up to its next junction, s. */
  arrival: number;
  /** Seconds spent standing, and what keeps the car there: a body slot or one of the above. */
  wait: number;
  blocker: number;
  /** The blocker is only let past at a junction, it does not stand in the way. */
  yielding: boolean;
  /** Body slot the driver squeezes past, and for how long, s. */
  passing: number;
  passingFor: number;
  /** Clock time from which this driver may honk again, s. */
  quietUntil: number;

  /** 0 new … 1 wrecked. A wreck slides by itself and never drives again. */
  damage: number;
  /** Middle of the last blow in car axes, m. */
  dentX: number | undefined;
  dentZ: number | undefined;
  wrecked: boolean;
  vx: number;
  vz: number;
  /** Yaw rate, rad/s. */
  spin: number;
  /** Seconds the wreck has been out of the player's sight. */
  unseen: number;
}

export function createTrafficCar(seed: number, color: number): TrafficCar {
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    speed: 0,
    currentSpeed: 0,
    color,
    active: false,
    cameraDistance: Number.POSITIVE_INFINITY,
    length: DEFAULT_LENGTH_M,
    width: DEFAULT_WIDTH_M,
    height: DEFAULT_HEIGHT_M,
    held: false,
    absent: false,
    absentFor: 0,
    dive: 0,
    lean: 0,
    brake: 0,
    signal: 0,
    wheelSpin: 0,
    wheelSteer: 0,
    route: createRoute(seed),
    ribbon: new Ribbon(),
    travel: 0,
    settle: 0,
    shift: 0,
    shiftWanted: 0,
    shiftSlope: 0,
    promised: 0,
    arrival: 0,
    wait: 0,
    blocker: NO_BLOCKER,
    yielding: false,
    passing: -1,
    passingFor: 0,
    quietUntil: 0,
    damage: 0,
    dentX: undefined,
    dentZ: undefined,
    wrecked: false,
    vx: 0,
    vz: 0,
    spin: 0,
    unseen: 0,
  };
}

/** Forgets everything that belonged to the place the car was at. */
export function resetTrafficCar(car: TrafficCar): void {
  car.pitch = 0;
  car.roll = 0;
  car.held = false;
  car.absent = false;
  car.absentFor = 0;
  car.dive = 0;
  car.lean = 0;
  car.brake = 0;
  car.signal = 0;
  car.wheelSteer = 0;
  car.settle = 0;
  car.shift = 0;
  car.shiftWanted = 0;
  car.shiftSlope = 0;
  car.promised = 0;
  car.arrival = 0;
  car.wait = 0;
  car.blocker = NO_BLOCKER;
  car.yielding = false;
  car.passing = -1;
  car.passingFor = 0;
  car.damage = 0;
  car.dentX = undefined;
  car.dentZ = undefined;
  car.wrecked = false;
  car.vx = 0;
  car.vz = 0;
  car.spin = 0;
  car.unseen = 0;
}
