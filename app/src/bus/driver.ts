// Short-range bus driving on a scheduled route. Only the trip clock can slow down.
import { allowed, BRAKE_MPS2, STILL_MPS, coachLimit } from './spacing';
import { rectangleGap } from '../drive/impact-geometry';
import type { RoadBody } from '../traffic/traffic-bodies';
import { RIBBON_STEP_M } from '../traffic/traffic-ribbon';
import type { TrafficCar } from '../traffic/traffic-car';
import type { TrafficPoint } from '../traffic/traffic-roads';
import { signalColor } from '../traffic/signal-phase';
import type { PathPose } from './path';
import type { BusState, Line } from './timetable';

const REACH_M = 90;

const ACCEL_MPS2 = 1.1;
const LIGHT_M = 1.7;
const AMBER_MPS2 = 3.4;

const REQUEST_COS = 0.85;
const CROSSING_COS = 0.84;
const CROSSING_M = 40;
const YIELD_S = 2;
const CAR_LOOK_M = 5;
const CAR_LOOK_S = 1.6;
const CAR_STEP = 2;
const WALKER_M = 0.8;
/** A checkpoint can make an exception for one bus in the queue. */
export type BusObstacle = RoadBody & { cleared?: Coach };
export interface Coach extends RoadBody {
  plan: Line;
  bus: number;
  state: BusState;
  slot: number;
  behind: Coach | Car | null;
  yielding: Coach | null;
  delay: Float64Array;
  active: boolean;
  s: number;
  speed: number;
}

export type Car = Pick<
  TrafficCar,
  | 'x'
  | 'z'
  | 'yaw'
  | 'length'
  | 'width'
  | 'currentSpeed'
  | 'active'
  | 'ribbon'
  | 'travel'
  | 'blocker'
  | 'wait'
>;

/** Never materialise on top of a driver or someone waiting to cross. */
export function canStart(
  bus: Coach,
  at: PathPose,
  cars: readonly Car[],
  fleet: readonly Coach[],
  player: RoadBody | null,
  walker: TrafficPoint | null,
  others: readonly BusObstacle[],
): boolean {
  const touching = (other: RoadBody) =>
    rectangleGap(other.x - at.x, other.z - at.z, at.yaw, bus, other.yaw, other) < 0;
  if (player && touching(player)) return false;
  if (walker && touching({ ...walker, yaw: at.yaw, width: WALKER_M, length: WALKER_M }))
    return false;
  return (
    !cars.some(car => car.active && touching(car)) &&
    !fleet.some(other => other !== bus && other.active && touching(other)) &&
    !others.some(touching)
  );
}

export function advance(
  bus: Coach,
  next: BusState,
  now: number,
  dt: number,
  cars: readonly Car[],
  buses: readonly Coach[],
  player: RoadBody | null,
  walker: TrafficPoint | null,
  isClosed?: (id: string) => boolean,
  others: readonly BusObstacle[] = [],
): BusState {
  const { plan, delay, s, speed, bus: i } = bus;

  let cap = Math.min(next.speed, speed + ACCEL_MPS2 * dt);
  const sign = plan.path.reversing(s) ? 1 : -1;
  const hx = sign * Math.sin(bus.yaw);
  const hz = sign * Math.cos(bus.yaw);
  for (let k = 0; k < cars.length; k++) {
    const car = cars[k]!;
    if (!car.active || Math.abs(car.x - bus.x) > REACH_M || Math.abs(car.z - bus.z) > REACH_M)
      continue;
    const available = allowed(bus, car, car.currentSpeed, hx, hz, dt);
    if (available < STILL_MPS) bus.behind = car;
    if (
      available < STILL_MPS &&
      car.currentSpeed === 0 &&
      -sign * Math.cos(car.yaw - bus.yaw) < REQUEST_COS
    )
      bus.giveWay = k;
    cap = Math.min(cap, available);
    // Look into the next lane at a crossing. A car already yielding must be
    // allowed to wait outside our path without reserving the junction forever.
    if (
      -sign * Math.cos(car.yaw - bus.yaw) > CROSSING_COS ||
      car.wait > YIELD_S ||
      Math.abs(car.x - bus.x) > CROSSING_M ||
      Math.abs(car.z - bus.z) > CROSSING_M
    )
      continue;
    const k0 = Math.ceil((car.travel + car.length / 2) / RIBBON_STEP_M);
    const k1 = Math.min(
      k0 + Math.ceil((CAR_LOOK_M + car.currentSpeed * CAR_LOOK_S) / RIBBON_STEP_M),
      car.ribbon.end,
    );
    for (let k = k0; k < k1; k += CAR_STEP) {
      const anticipated = {
        x: car.ribbon.x(k),
        z: car.ribbon.z(k),
        yaw: Math.atan2(-car.ribbon.hx(k), -car.ribbon.hz(k)),
        length: car.length,
        width: car.width,
      };
      cap = Math.min(cap, allowed(bus, anticipated, 0, hx, hz, dt));
      if (!cap) break;
    }
  }
  cap = coachLimit(bus, next, cars, buses, hx, hz, dt, cap);
  for (const other of others)
    if (other.cleared !== bus) cap = Math.min(cap, allowed(bus, other, 0, hx, hz, dt));
  if (player) {
    const signed =
      -(player.vx ?? 0) * Math.sin(player.yaw) - (player.vz ?? 0) * Math.cos(player.yaw);
    cap = Math.min(cap, allowed(bus, player, signed, hx, hz, dt));
  }
  if (walker)
    cap = Math.min(
      cap,
      allowed(bus, { ...walker, yaw: bus.yaw, width: WALKER_M, length: WALKER_M }, 0, hx, hz, dt),
    );
  if (isClosed && plan.route.rail)
    for (const crossing of plan.route.rail) {
      const ahead = crossing.s - s;
      // Once the nose is past the barrier, finish clearing the deck.
      if (ahead <= 0 || ahead > REACH_M || !isClosed(crossing.id)) continue;
      const room = Math.max(0, ahead - LIGHT_M);
      cap = Math.min(cap, Math.sqrt(2 * BRAKE_MPS2 * room), room / dt);
    }
  // A delay can put this trip on a different phase from the one in its original plan.
  if (delay[i]! > 0)
    for (const signal of plan.route.signals) {
      const ahead = signal.s - s;
      if (ahead <= 0 || ahead > REACH_M) continue;
      const colour = signalColor(now, signal.offsetS, signal.axis);
      if (colour === 'green' || (colour === 'amber' && ahead < (speed * speed) / (2 * AMBER_MPS2)))
        continue;
      const room = Math.max(0, ahead - LIGHT_M);
      cap = Math.min(cap, Math.sqrt(2 * BRAKE_MPS2 * room), room / dt);
    }
  if (next.speed <= cap) return next;
  delay[i]! += dt * (1 - cap / next.speed);
  const held = plan.state(i, now - delay[i]!);
  held.speed = Math.min(held.speed, cap);
  return held;
}
