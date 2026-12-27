// The driver of one traffic car: how fast to go this step. Keeps a gap to the car in front, waits
// at junctions, level crossings, traffic lights and zebras and for people, slows down for bends, blinks before turning.
// Pure; the step allocates nothing.
import type { ImpactPoint } from '../drive/impact-geometry';
import { createArmScanner, type TrafficObstacles } from './traffic-arms';
import type { BodyAhead, BodyTable } from './traffic-bodies';
import { NO_BLOCKER, OTHER_BLOCKER, STANDING_MPS, type TrafficCar } from './traffic-car';
import { readJunction, type JunctionWait } from './traffic-junction';
import { junctionAt } from './traffic-route';
import { PANIC_RADIUS_M } from '../police/panic';
import { inBumperZone } from './traffic-walker';
import { createYieldLook, type Yield, type YieldView } from './traffic-yield';

const ACCEL_MPS2 = 2.6;
const BUS_ACCEL_MPS2 = 1.5;
const BRAKE_MPS2 = 5;
/** Hardest braking when someone cuts in, m/s². */
const PANIC_BRAKE_MPS2 = 9;
/** Braking the following distance is planned with, and the reaction time in it. */
const FOLLOW_BRAKE_MPS2 = 3.2;
const FOLLOW_REACTION_S = 1.1;
/** Before a stop line; well below the braking that counts as "too late to stop", m/s². */
const JUNCTION_BRAKE_MPS2 = 3;
const JUNCTION_START_ROOM_M = 1;
/** Bumper to bumper in a queue, m; a standing car starts when the gap has grown a little. */
const QUEUE_GAP_M = 2.4;
const QUEUE_START_M = 1;
/** The nose stops this far before a lowered arm, m. */
const ARM_NOSE_GAP_M = 2.25;
/** Below this room a braking car rests instead of creeping forever, m. */
const REST_ROOM_M = 0.05;
/** The indicator starts this far before the junction, m. */
const SIGNAL_AHEAD_M = 38;
/** Slowing down harder than the engine alone would lights the brake lamps, m/s². */
const BRAKE_LAMP_MPS2 = 0.9;
/** In a circle of waiting cars the one at a stop line goes after this long; without such a car
 * one squeezes past the other, s. */
const KNOT_TURN_S = 2;
const KNOT_PATIENCE_S = 4;
const SQUEEZE_S = 5;
const SQUEEZE_MPS = 2;
/** Driving round something in the middle of the street, m/s. */
const PASS_BY_MPS = 9;
/** The same while the car still has to move over by more than this, m. */
const MOVE_OVER_MPS = 5.5;
const ASIDE_M = 0.5;
/** Cars followed when looking for a circle of waiting cars. */
const KNOT_HOPS = 12;

/** Speed from which braking with `brake` still stops within `room`. */
const stopWithin = (room: number, brake: number): number =>
  room < REST_ROOM_M ? 0 : Math.sqrt(2 * brake * room);

/** Speed at which a car put on the road here can still stop at its first junction. */
export function startSpeed(car: TrafficCar): number {
  const { route } = car;
  if (route.junctionEnd === route.junctionFirst) return car.speed;
  const room = junctionAt(route, route.junctionFirst).enter - car.travel - car.length / 2;
  return Math.min(car.speed, stopWithin(room - JUNCTION_START_ROOM_M, JUNCTION_BRAKE_MPS2));
}

/** Highest speed that never needs more than comfortable braking behind a car at `speed`. */
export function followSpeed(gap: number, speed: number): number {
  const lag = FOLLOW_BRAKE_MPS2 * FOLLOW_REACTION_S;
  const room = Math.max(gap - QUEUE_GAP_M, 0);
  if (room < REST_ROOM_M && speed < STANDING_MPS) return 0;
  return Math.sqrt(lag * lag + speed * speed + 2 * FOLLOW_BRAKE_MPS2 * room) - lag;
}

/** Does the chain of cars waiting for each other lead back to `index`? */
function inKnot(cars: readonly TrafficCar[], index: number): boolean {
  let at = cars[index]!.blocker;
  for (let hop = 0; hop < KNOT_HOPS; hop++) {
    if (at === index) return true;
    const car = at >= 0 ? cars[at] : undefined;
    if (!car || car.wrecked || car.currentSpeed > STANDING_MPS) return false;
    at = car.blocker;
  }
  return false;
}

/** Indicator for the first turn within reach, kept on until the car has turned. */
function turnSignal(car: TrafficCar): number {
  const { route } = car;
  const nose = car.travel + car.length / 2;
  for (let k = route.junctionFirst; k < route.junctionEnd; k++) {
    const junction = junctionAt(route, k);
    if (junction.enter - nose > SIGNAL_AHEAD_M) return 0;
    if (junction.signal !== 0) return junction.signal;
  }
  return 0;
}

/** A frightened driver drives this much faster than the street asks. */
const GETAWAY_PACE = 1.5;

export interface DriverWorld extends YieldView {
  cars: readonly TrafficCar[];
  bodies: BodyTable;
  obstacles: TrafficObstacles | null;
  walker: ImpactPoint | null;
  /** Shooting nearby: every other driver stops, the rest get away faster. */
  shooting?: { x: number; z: number } | null;
  /** Traffic clock, s. */
  now: number;
}

export function createDriver() {
  const arms = createArmScanner();
  const ahead: BodyAhead = { slot: -1, gap: 0, speed: 0, shift: 0 };

  const junction: JunctionWait = { room: 0, yieldTo: NO_BLOCKER };
  const look = createYieldLook();
  const give: Yield = { limit: 0, room: 0, blocker: NO_BLOCKER, halted: false };

  const stand = (car: TrafficCar, dt: number, blocker: number, yielding = false): number => {
    car.currentSpeed = 0;
    car.brake = 1;
    car.blocker = blocker;
    car.yielding = yielding;
    car.wait += dt;
    return 0;
  };

  /** Unties cars that wait for each other in a circle. */
  const untie = (cars: readonly TrafficCar[], index: number): void => {
    const car = cars[index]!;
    if (car.blocker < 0 || car.wait < (car.yielding ? KNOT_TURN_S : KNOT_PATIENCE_S)) return;
    if (!inKnot(cars, index)) return;
    if (car.yielding) car.promised++;
    else {
      car.passing = car.blocker;
      car.passingFor = SQUEEZE_S;
    }
    // The circle is open now: nobody else may leave it in the same step.
    car.blocker = NO_BLOCKER;
    car.wait = 0;
  };

  /** Chooses the speed of car `index` and returns the metres it moves in `dt` seconds. */
  return (world: DriverWorld, index: number, dt: number): number => {
    const { cars, bodies, walker } = world;
    const car = cars[index]!;
    car.signal = turnSignal(car);
    if (walker && (car.held || car.currentSpeed === 0) && inBumperZone(car, walker)) {
      car.held = true;
      return stand(car, dt, OTHER_BLOCKER);
    }
    car.held = false;
    const nose = car.travel + car.length / 2;
    car.speed = car.ribbon.limitAt(car.travel);
    let limit = car.speed;
    let blocker = NO_BLOCKER;
    const { shooting } = world;
    if (shooting && Math.hypot(car.x - shooting.x, car.z - shooting.z) <= PANIC_RADIUS_M) {
      if (index % 2 === 0) {
        limit = 0;
        blocker = OTHER_BLOCKER;
      } else limit *= GETAWAY_PACE;
    }
    let contact = Number.POSITIVE_INFINITY;

    if (car.passingFor > 0) {
      car.passingFor -= dt;
      limit = Math.min(limit, SQUEEZE_MPS);
    } else car.passing = NO_BLOCKER;
    bodies.ahead(index, car.ribbon, nose, car.shift, car.passing, ahead);
    car.shiftWanted = ahead.shift;
    if (ahead.shift > car.shift + ASIDE_M) limit = Math.min(limit, MOVE_OVER_MPS);
    else if (ahead.shift > 0) limit = Math.min(limit, PASS_BY_MPS);
    if (ahead.slot >= 0) {
      contact = ahead.gap;
      let follow = followSpeed(ahead.gap, ahead.speed);
      if (car.currentSpeed === 0 && ahead.gap < QUEUE_GAP_M + QUEUE_START_M) follow = 0;
      if (follow < limit) {
        limit = follow;
        blocker = ahead.slot;
      }
    }
    if (world.obstacles) {
      const hx = -Math.sin(car.yaw);
      const hz = -Math.cos(car.yaw);
      const arm = arms.scan(world.obstacles, car.x, car.z, hx, hz);
      const room = Math.max(0, arm - car.length / 2 - ARM_NOSE_GAP_M);
      contact = Math.min(contact, room);
      const stop = stopWithin(room, BRAKE_MPS2);
      if (stop < limit) {
        limit = stop;
        blocker = OTHER_BLOCKER;
      }
    }
    look(car, world, walker, give);
    if (give.limit < limit) {
      limit = give.limit;
      blocker = give.blocker;
    }
    const standing = ahead.slot >= 0 && ahead.speed < STANDING_MPS;
    if (give.halted) junction.room = Number.POSITIVE_INFINITY;
    else
      readJunction(
        cars,
        index,
        world.now,
        standing ? ahead.slot : NO_BLOCKER,
        nose + ahead.gap,
        junction,
      );
    contact = Math.min(contact, give.room, junction.room);
    const turn = stopWithin(junction.room, JUNCTION_BRAKE_MPS2);
    const yielding = turn < limit;
    if (yielding) {
      limit = turn;
      blocker = junction.yieldTo;
    }

    const before = car.currentSpeed;
    const accel = car.route.bus ? BUS_ACCEL_MPS2 : ACCEL_MPS2;
    const brake = blocker >= 0 && !yielding ? PANIC_BRAKE_MPS2 : BRAKE_MPS2 * 2;
    car.currentSpeed =
      limit >= before ? Math.min(limit, before + accel * dt) : Math.max(limit, before - brake * dt);
    if (car.currentSpeed < STANDING_MPS && limit < STANDING_MPS) {
      stand(car, dt, blocker, yielding);
      untie(cars, index);
      return 0;
    }
    car.wait = car.currentSpeed > 1 ? 0 : car.wait;
    car.blocker = blocker;
    car.yielding = yielding;
    car.brake = before - car.currentSpeed > BRAKE_LAMP_MPS2 * dt ? 1 : 0;
    const moved = Math.min(car.currentSpeed * dt, contact);
    // Bumper to bumper there is nowhere to go, whatever the brakes could do.
    if (moved < car.currentSpeed * dt) car.currentSpeed = 0;
    return moved;
  };
}
