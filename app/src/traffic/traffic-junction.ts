// Only conflicting paths compete for priority. On equal streets give way to the right,
// then to oncoming traffic when turning left. The driver resolves circular waits.
import { NO_BLOCKER, SIGNAL_BLOCKER, STANDING_MPS, type TrafficCar } from './traffic-car';
import { RIBBON_STEP_M } from './traffic-ribbon';
import { junctionAt, type JunctionAhead } from './traffic-route';

/** A driver starts to look at a junction this far before it, m. */
const APPROACH_M = 34;
/** The nose stops this far before the turning curve, m. */
const STOP_GAP_M = 0.4;
/** Two ways closer than this cannot be driven at once, m. */
const WAY_CLEARANCE_M = 2.6;
/** Braking a driver plans with, and the hardest one before "too late to stop", m/s². */
const PLAN_BRAKE_MPS2 = 3;
const HARD_BRAKE_MPS2 = 5.5;
/** Slowest speed used to estimate arrival times, m/s. */
const ESTIMATE_SPEED_MPS = 4;
/** Time left between two cars that cross, s. */
const GAP_S = 1.2;
/** After this long at the line the driver goes before peers who have not entered, s. */
const PATIENCE_S = 7;
/** Length assumed for a junction the ribbon has not crossed yet, m. */
const UNKNOWN_LENGTH_M = 20;
/** Free road wanted behind the junction before entering it, m. */
const EXIT_ROOM_M = 2;

const exitOf = (junction: JunctionAhead): number =>
  Number.isFinite(junction.exit) ? junction.exit : junction.enter + UNKNOWN_LENGTH_M;

/** True when `a` goes before `b`. */
function goesFirst(
  a: TrafficCar,
  aWay: JunctionAhead,
  b: TrafficCar,
  bWay: JunctionAhead,
  aFirstByIndex: boolean,
): boolean {
  if (aWay.rank !== bWay.rank) return aWay.rank > bWay.rank;
  const aPatient = a.wait < PATIENCE_S;
  if (aPatient !== b.wait < PATIENCE_S) return !aPatient;
  // Sample before the curve. Nearly parallel or opposing approaches use the turn rule.
  const ai = Math.max(a.ribbon.first, Math.floor(aWay.enter / RIBBON_STEP_M));
  const bi = Math.max(b.ribbon.first, Math.floor(bWay.enter / RIBBON_STEP_M));
  const cross = a.ribbon.hx(ai) * b.ribbon.hz(bi) - a.ribbon.hz(ai) * b.ribbon.hx(bi);
  if (Math.abs(cross) > 0.5) return cross > 0;
  const aLeft = aWay.signal < 0;
  if (aLeft !== bWay.signal < 0) return !aLeft;
  if (a.arrival !== b.arrival) return a.arrival < b.arrival;
  return aFirstByIndex;
}

/** Whether two ways over one junction come too close; `behind` cuts what `b` has already driven. */
function waysCross(
  a: TrafficCar,
  aWay: JunctionAhead,
  b: TrafficCar,
  bWay: JunctionAhead,
  behind: number,
): boolean {
  const aEnd = Math.min(Math.ceil(exitOf(aWay) / RIBBON_STEP_M), a.ribbon.end - 1);
  const bEnd = Math.min(Math.ceil(exitOf(bWay) / RIBBON_STEP_M), b.ribbon.end - 1);
  const bStart = Math.max(Math.floor(behind / RIBBON_STEP_M), b.ribbon.first);
  const aStart = Math.max(Math.floor(aWay.enter / RIBBON_STEP_M), a.ribbon.first);
  for (let i = aStart; i <= aEnd; i++) {
    const x = a.ribbon.x(i);
    const z = a.ribbon.z(i);
    for (let k = bStart; k <= bEnd; k++) {
      const dx = b.ribbon.x(k) - x;
      const dz = b.ribbon.z(k) - z;
      if (dx * dx + dz * dz < WAY_CLEARANCE_M * WAY_CLEARANCE_M) return true;
    }
  }
  return false;
}

/** Must `car` let `other` pass at the junction it stands before? */
function mustYield(
  car: TrafficCar,
  index: number,
  way: JunctionAhead,
  clearTime: number,
  other: TrafficCar,
  otherIndex: number,
): boolean {
  if (other.blocker === SIGNAL_BLOCKER) return false;
  const { route } = other;
  for (let k = route.junctionFirst; k < route.junctionEnd; k++) {
    const theirs = junctionAt(route, k);
    if (theirs.zone !== way.zone) continue;
    // Cars of one lane just follow each other.
    if (theirs.edge === way.edge) return false;
    const tail = other.travel - other.length / 2;
    if (tail > exitOf(theirs)) continue;
    if (k >= other.promised) {
      const distance = theirs.enter - (other.travel + other.length / 2);
      const v = other.currentSpeed;
      // A fast car that would have to brake hard is let past, whoever has the right of way.
      const canStop = distance > (v * v) / (2 * PLAN_BRAKE_MPS2);
      if (canStop && !goesFirst(other, theirs, car, way, otherIndex < index)) return false;
      // Standing for another reason, in a queue for example, gives the turn away.
      if (v < STANDING_MPS && !other.yielding && other.blocker !== NO_BLOCKER) return false;
      if (distance > APPROACH_M) return false;
      if (distance / Math.max(v, ESTIMATE_SPEED_MPS) > clearTime) return false;
    }
    return waysCross(car, way, other, theirs, Math.max(theirs.enter, tail));
  }
  return false;
}

/** Why a car waits at a junction. */
export interface JunctionWait {
  /** Metres it may still drive before the stop line (Infinity: go on). */
  room: number;
  /** Body slot it lets past, or NO_BLOCKER. */
  yieldTo: number;
}

/**
 * Finds out whether the car has to wait at its next junction. `standing` is the body slot of the
 * nearest standing car on its way (or NO_BLOCKER), `standingAt` where along the ribbon it begins.
 */
export function readJunction(
  cars: readonly TrafficCar[],
  index: number,
  now: number,
  standing: number,
  standingAt: number,
  out: JunctionWait,
): void {
  out.room = Number.POSITIVE_INFINITY;
  out.yieldTo = NO_BLOCKER;
  const car = cars[index]!;
  const { route } = car;
  const half = car.length / 2;
  while (
    route.junctionFirst < route.junctionEnd &&
    car.travel - half > junctionAt(route, route.junctionFirst).exit
  )
    route.junctionFirst++;
  car.promised = Math.max(car.promised, route.junctionFirst);
  if (car.promised >= route.junctionEnd) return;
  const way = junctionAt(route, car.promised);
  const room = way.enter - STOP_GAP_M - (car.travel + half);
  if (room > APPROACH_M) {
    car.arrival = now;
    return;
  }
  const v = car.currentSpeed;
  if (room < (v * v) / (2 * HARD_BRAKE_MPS2) && v > 1) {
    // Too late to stop: everyone else has to respect it.
    car.promised++;
    return;
  }
  const exit = exitOf(way);
  // Nobody waits in the middle of a junction for a queue behind it.
  if (
    standing !== NO_BLOCKER &&
    standingAt > way.enter &&
    standingAt < exit + car.length + EXIT_ROOM_M
  )
    out.yieldTo = standing;
  const clearTime =
    (Math.max(room, 0) + exit - way.enter + car.length) / Math.max(v, ESTIMATE_SPEED_MPS) + GAP_S;
  for (let i = 0; i < cars.length && out.yieldTo === NO_BLOCKER; i++) {
    const other = cars[i]!;
    if (i === index || !other.active || other.wrecked) continue;
    if (mustYield(car, index, way, clearTime, other, i)) out.yieldTo = i;
  }
  if (out.yieldTo !== NO_BLOCKER) out.room = Math.max(room, 0);
  // The promise is given only when braking would have to begin.
  else if (room < (v * v) / (2 * PLAN_BRAKE_MPS2) + 1) car.promised++;
}
