import type { PostArm } from './arm';
import { local, offset, type Heading, type Place, type Point } from './roadside';

// Traffic indices are non-negative. Buses retain a separate identity for
// their entire visit, including pauses between simulated driving steps.
export const PLAYER = -1;
export const FIRST_COACH = -2;
export const WAIT_AT_WINDOW_S = 2.16;
const SCAN_M = 17;
const ARRIVAL_M = 5.1;
const CARD_REACH_M = 8;
const STILL_DELTA_M = 0.15;
const TAIL_GAP_M = 1.23;
export const STOP_WIDTH_M = 1.72;
const HEIGHT_GAP_M = 1.4;
const ARM_SWEEP_M = 0.46;
const TURN_COS = 0.67;
const HANDOFF_SIDE_M = 0.63;
const LOSS_S = 0.22;

export type Arrival = {
  id: number;
  front: number;
  rear: number;
  at: Point;
  window: Point;
};

/** Measure the nose and tail along the lane. The queue stays on this
 * deck even where a bridge and a path cross. */
export function arrival(
  stop: Place,
  id: number,
  at: Place,
  length: number,
  width: number,
): Arrival | null {
  const { side, ahead } = local(stop, at);
  if (
    Math.abs(side) > STOP_WIDTH_M ||
    Math.abs(ahead) > SCAN_M ||
    Math.abs(at.y - stop.y) > HEIGHT_GAP_M
  )
    return null;
  const heading = at.yaw - stop.yaw;
  const dot = Math.cos(heading);
  if (id !== PLAYER && dot < TURN_COS) return null;
  const extent = 0.5 * (Math.abs(dot) * length + Math.abs(Math.sin(heading)) * width);
  const position: Heading = { x: at.x, z: at.z, yaw: at.yaw };
  // Keep the attendant beside the right window and outside the vehicle's path.
  const forward = id <= FIRST_COACH ? Math.max(0.22, length / 2 - 1.07) : 0.32;
  return {
    id,
    front: ahead + extent,
    rear: ahead - extent,
    at: { x: at.x, z: at.z },
    window: offset(position, width / 2 + HANDOFF_SIDE_M, forward),
  };
}

/** One permit for one lane. Contact with the arm's swept area always
 * prevents lowering. A car waiting behind must earn its own clearance. */
export function createLane(arm: PostArm) {
  let current: Arrival | null = null;
  let admitted: number | null = null;
  let stillFrom = 0,
    stopped = 0,
    missing = 0;
  let blocked = false;
  function step(dt: number, queue: readonly Arrival[], cleared: boolean) {
    let lead: Arrival | null = null;
    let passing: Arrival | null = null;
    let underneath = false;
    for (const car of queue) {
      if (car.front >= -ARM_SWEEP_M && car.rear <= ARM_SWEEP_M) underneath = true;
      if (car.id === admitted) passing = car;
      const reach = car.id === PLAYER && cleared ? CARD_REACH_M : ARRIVAL_M;
      if (car.front <= ARM_SWEEP_M && car.front >= -reach && (!lead || car.front > lead.front))
        lead = car;
    }
    if (admitted !== null) {
      missing = passing ? 0 : missing + dt;
      if (
        missing >= LOSS_S ||
        (passing &&
          (passing.rear > TAIL_GAP_M ||
            passing.front < -(admitted === PLAYER ? CARD_REACH_M + 0.6 : ARRIVAL_M + 2)))
      ) {
        admitted = null;
        current = null;
        stopped = missing = 0;
      } else if (passing) {
        current = passing;
        stopped += dt;
      }
    }
    if (admitted === null) {
      if (!arm.closed) lead = null;
      if (!lead || lead.id !== current?.id || Math.abs(lead.front - stillFrom) > STILL_DELTA_M) {
        stopped = 0;
        stillFrom = lead?.front ?? 0;
      } else stopped += dt;
      current = lead;
      if (lead && (lead.id === PLAYER ? cleared : stopped >= WAIT_AT_WINDOW_S)) admitted = lead.id;
    }
    const opening = admitted !== null;
    const safe = !arm.closed && underneath;
    arm.move(dt, opening || safe, admitted);
    blocked =
      (admitted !== null && admitted !== PLAYER) ||
      (current !== null && current.id !== PLAYER) ||
      (admitted === null && !arm.closed);
  }
  return {
    step,
    get serving() {
      return current;
    },
    get stopped() {
      return stopped;
    },
    get queued() {
      return blocked;
    },
    get permit() {
      return admitted;
    },
    get lift() {
      return arm.raised;
    },
    get light() {
      return admitted !== null && !arm.down ? 'green' : arm.closed ? 'red' : 'amber';
    },
  };
}
export type Lane = ReturnType<typeof createLane>;
