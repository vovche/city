// The timetable sets the fastest possible trip. A driver who meets a queue loses
// time on that trip. Every passenger, door and stop display uses the same delayed clock.
import type { PathPose } from './path';
import type { RoadBody } from '../traffic/traffic-bodies';
import type { TrafficPoint } from '../traffic/traffic-roads';
import { advance, canStart, type BusObstacle, type Car, type Coach } from './driver';
import { SHAPES } from './seats';
import type { BusState, Line } from './timetable';

export const ACTIVE_M = 450;
export const KEEP_M = 520;
const FORGET_M = 560;
const RESUME_S = 0.4;
const TURN_NOTICE_M = 50;
const TURN_CLEAR_M = 6;

export interface BusRoad {
  /** No previous step when a bus first enters the simulation. */
  move(bus: Coach, pose: PathPose, next: BusState, dt: number | null): boolean;
  riding(bus: Coach): boolean;
}

export function createDispatch(plans: readonly Line[], road?: BusRoad) {
  const fleet: Coach[] = [];
  let previous = -Infinity;
  let wasHeld = false;
  const lines = plans.map(plan => {
    const delay = new Float64Array(plan.buses);
    const { width, length } = SHAPES[plan.route.kind];
    const start = fleet.length;
    for (let bus = 0; bus < plan.buses; bus++) {
      fleet.push({
        plan,
        bus,
        slot: -1,
        behind: null,
        yielding: null,
        delay,
        state: plan.state(bus, 0),
        active: false,
        s: 0,
        speed: 0,
        x: 0,
        z: 0,
        yaw: 0,
        length,
        width,
      });
    }
    return {
      ...plan,
      state: (i: number, t: number) =>
        t === previous || delay[i] === Infinity
          ? fleet[start + i]!.state
          : plan.state(i, t - delay[i]!),
      nextAt: (index: number, time: number) => plan.nextAt(index, time, delay),
    };
  });

  const near: Coach[] = [];
  function update(
    now: number,
    eye: TrafficPoint,
    cars: readonly Car[],
    player: RoadBody | null,
    walker: TrafficPoint | null,
    isClosed?: (id: string) => boolean,
    others: readonly BusObstacle[] = [],
    held = false,
  ) {
    // Bus time is absolute (possibly from a multiplayer room). Charge the wait to
    // the timetable so neither the vehicle nor its passenger jumps ahead on release.
    const elapsed = now - previous;
    const waiting = (held || wasHeld) && Number.isFinite(previous) && elapsed >= 0;
    const dt = waiting ? 0 : elapsed;
    previous = now;
    wasHeld = held;
    near.length = 0;
    for (const bus of fleet) {
      const { plan, bus: i, delay } = bus;
      if (waiting) delay[i] = delay[i]! + elapsed;
      const late = delay[i]!;
      if (late === Infinity) continue;
      const riding = road?.riding(bus);
      bus.giveWay = -1;
      bus.behind = null;
      bus.yielding = null;
      bus.slot = cars.length + (player ? 1 : 0) + near.length;
      let next = plan.state(i, now - delay[i]!);
      const p = plan.path.at(next.s);
      const distance2 = (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2;
      // A bus waiting at red must not regain its cruising speed if the
      // camera strays just beyond the loading radius for a single frame.
      const radius = bus.active ? KEEP_M : ACTIVE_M;
      if (!riding && distance2 > radius * radius) {
        bus.active = false;
        bus.state = next;
        bus.x = p.x;
        bus.z = p.z;
        if (!held && delay[i] && distance2 > FORGET_M * FORGET_M) {
          const dueState = plan.state(i, now);
          const due = plan.path.at(dueState.s);
          if (Math.hypot(due.x - eye.x, due.z - eye.z) > FORGET_M) {
            delay[i] = 0;
            bus.state = dueState;
            bus.x = due.x;
            bus.z = due.z;
          }
        }
        continue;
      }
      const continuing = bus.active && dt >= 0 && (dt < RESUME_S || riding);
      if (continuing && dt === 0) next = bus.state;
      if (continuing && dt > 0) {
        // A passenger stays with this bus if the tab was inactive. Resume from its
        // old position without sweeping a whole suspended journey through the city.
        if (dt >= RESUME_S) {
          delay[i] = late + dt;
          next = bus.state;
        } else if (next.speed > 0) {
          next = advance(bus, next, now, dt, cars, fleet, player, walker, isClosed, others);
        }
      }
      if (held && next.speed !== 0) next = { ...next, speed: 0 };
      let at = plan.path.pose(next.s);
      if (!continuing && !canStart(bus, at, cars, fleet, player, walker, others)) {
        bus.active = false;
        continue;
      }
      if (road && !road.move(bus, at, next, continuing ? dt : null)) {
        if (!continuing) {
          bus.active = false;
          continue;
        }
        // The hull met a physical obstacle. Do not advance to the next stop or
        // open the doors until the motor actually covers that part of the trip.
        delay[i] = late + dt;
        next = { ...bus.state, speed: 0 };
        at = bus;
      }
      bus.state = next;
      bus.active = true;
      bus.s = next.s;
      bus.speed = next.speed;
      bus.x = at.x;
      bus.z = at.z;
      bus.yaw = at.yaw;
      const velocity = plan.path.reversing(next.s) ? bus.speed : -bus.speed;
      bus.vx = Math.sin(at.yaw) * velocity;
      bus.vz = Math.cos(at.yaw) * velocity;
      const reverse = plan.route.reverse;
      if (reverse) {
        const turning = bus.s >= reverse.from - TURN_NOTICE_M && bus.s <= reverse.to + TURN_CLEAR_M;
        if (turning) {
          if (!bus.reversingInto) {
            const from = plan.path.at(reverse.from);
            const to = plan.path.at(reverse.to);
            bus.reversingInto = {
              reservedBy: bus,
              x: (from.x + to.x) / 2,
              z: (from.z + to.z) / 2,
              yaw: Math.atan2(from.x - to.x, from.z - to.z),
              length: bus.length + reverse.to - reverse.from,
              width: 2 * bus.width,
            };
          }
        } else bus.reversingInto = undefined;
      }
      near.push(bus);
    }
    return near;
  }
  function take(bus: Coach) {
    bus.active = false;
    bus.delay[bus.bus] = Infinity;
    const i = near.indexOf(bus);
    if (i >= 0) near.splice(i, 1);
  }
  return { lines, fleet, update, take };
}
