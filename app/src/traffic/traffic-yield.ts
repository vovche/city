// What makes a driver slow down or stop besides other cars: people on foot, zebras and traffic
// lights. Pure; the look allocates nothing.
import type { ImpactPoint } from '../drive/impact-geometry';
import { ZEBRA_HALF_M } from '../drive/speed-bumps';
import type { Gate, RoadRules } from './road-rules';
import type { GridPerson, PeopleGrid } from './people-grid';
import {
  NO_BLOCKER,
  PERSON_BLOCKER,
  SIGNAL_BLOCKER,
  STANDING_MPS,
  type TrafficCar,
} from './traffic-car';
import { RIBBON_STEP_M } from './traffic-ribbon';
import { WALKER_BRAKE_MPS2, inBumperZone, ribbonDistance, walkerRoom } from './traffic-walker';

/** Farthest a driver looks for people and gates, m. */
const LOOK_MAX_M = 55;
const LOOK_MIN_M = 14;
/** Gap a nose keeps before a zebra, m. */
const ZEBRA_GAP_M = 0.8;
/** Drivers come to an uncontrolled zebra no faster than this, m/s, braking this gently. */
const ZEBRA_MPS = 7;
const ZEBRA_BRAKE_MPS2 = 2;
/** Braking for a red light, and the threshold for committing on amber, m/s². */
const RED_BRAKE_MPS2 = 3;
const AMBER_BRAKE_MPS2 = 2.5;
/** A nose this far over the line still stops there instead of driving on, m. */
const LINE_SLACK_M = 0.5;

export interface YieldView {
  rules: RoadRules | null;
  people: PeopleGrid | null;
}

export interface Yield {
  /** Speed limit from here, m/s. */
  limit: number;
  /** Metres to a mandatory stop, even if the light just changed. */
  room: number;
  blocker: number;
  /** Stopping at a light: the car must not be promised the junction. */
  halted: boolean;
}

const stopWithin = (room: number, brake: number): number =>
  room < 0.05 ? 0 : Math.sqrt(2 * brake * room);

export function createYieldLook() {
  let car: TrafficCar;
  let view: YieldView;
  let found: Yield;
  let gate: Gate;
  let resting = false;

  const lower = (limit: number, blocker: number): void => {
    if (limit >= found.limit) return;
    found.limit = limit;
    found.blocker = blocker;
  };

  const seePerson = (person: GridPerson): boolean => {
    // A car at rest keeps off whoever is at its bumper, as it does for the player.
    if (resting && inBumperZone(car, person)) lower(0, PERSON_BLOCKER);
    else {
      const room = walkerRoom(car.ribbon, car.travel, car, person);
      lower(stopWithin(room, WALKER_BRAKE_MPS2), PERSON_BLOCKER);
    }
    return false;
  };

  const onZebra = (person: GridPerson): boolean => {
    const dx = person.x - gate.x;
    const dz = person.z - gate.z;
    return (
      Math.abs(dx * gate.hx + dz * gate.hz) <= ZEBRA_HALF_M + 0.5 &&
      Math.abs(dz * gate.hx - dx * gate.hz) <= gate.half + person.margin
    );
  };

  const seeGate = (next: Gate): void => {
    gate = next;
    const stopLine = gate.kind === 'stop';
    const distance = ribbonDistance(car.ribbon, car.travel, gate, stopLine);
    if (distance > LOOK_MAX_M) return;
    const v = car.currentSpeed;
    const nose = distance - car.length / 2;
    if (stopLine) {
      const color = view.rules!.color(gate.signal!);
      if (color === 'green' || nose < -LINE_SLACK_M) return;
      if (color === 'amber' && v > 1 && nose < (v * v) / (2 * AMBER_BRAKE_MPS2)) return;
      found.room = Math.min(found.room, Math.max(0, nose));
      found.halted = true;
      lower(stopWithin(nose, RED_BRAKE_MPS2), SIGNAL_BLOCKER);
      return;
    }
    const room = nose - ZEBRA_HALF_M - ZEBRA_GAP_M;
    if (room < -ZEBRA_GAP_M) return;
    const occupied = view.people?.some(gate.x, gate.z, gate.half + 3, onZebra) ?? false;
    if (occupied) {
      found.room = Math.min(found.room, Math.max(0, room));
      lower(stopWithin(Math.max(room, 0), WALKER_BRAKE_MPS2), PERSON_BLOCKER);
    } else if (!gate.signal) {
      lower(Math.sqrt(ZEBRA_MPS ** 2 + 2 * ZEBRA_BRAKE_MPS2 * Math.max(room, 0)), NO_BLOCKER);
    }
  };

  return (next: TrafficCar, world: YieldView, walker: ImpactPoint | null, out: Yield): void => {
    car = next;
    view = world;
    found = out;
    out.limit = Number.POSITIVE_INFINITY;
    out.blocker = NO_BLOCKER;
    out.halted = false;
    out.room = Number.POSITIVE_INFINITY;
    const v = car.currentSpeed;
    resting = v < STANDING_MPS;
    const reach = Math.min(LOOK_MAX_M, LOOK_MIN_M + (v * v) / (2 * AMBER_BRAKE_MPS2));
    // The middle of the look, on the way the car will drive.
    const k = Math.min(car.ribbon.end - 1, Math.floor((car.travel + reach / 2) / RIBBON_STEP_M));
    const x = car.ribbon.x(k);
    const z = car.ribbon.z(k);
    const radius = reach / 2 + 4;
    world.people?.some(x, z, radius, seePerson);
    world.rules?.forNear(x, z, radius + 4, seeGate);
    if (walker) {
      const room = walkerRoom(car.ribbon, car.travel, car, walker);
      lower(stopWithin(room, WALKER_BRAKE_MPS2), PERSON_BLOCKER);
    }
  };
}
