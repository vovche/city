import type { MovingBody } from '../drive/impact-geometry';
import type { PostArm } from '../inspection/arm';
import {
  arrival,
  createLane,
  FIRST_COACH,
  PLAYER,
  WAIT_AT_WINDOW_S,
  type Arrival,
  type Lane,
} from '../inspection/lane';
import { offset, range, type Place, type Post } from '../inspection/roadside';
import type { Officer } from '../render/pedestrian-officers';
import { drivenSize } from './driving';
import type { Session } from './session';

const LOOK_M = 22;
const SAMPLE_S = 0.068;
const WALK_MPS = 2.06;
const DOOR_M = 0.52;
const RETURN_S = 0.36;

/** One arm per stream, each with a separate queue. The player's lane is
 * staffed by the inspector and the other by a uniformed police officer. */
export function createLanes(
  s: Session,
  post: Post,
  arm: PostArm,
  reverse: PostArm,
  police: Officer,
) {
  const other = post.opposite!;
  const outbound = createLane(arm),
    inbound = createLane(reverse);
  const out: Arrival[] = [],
    back: Arrival[] = [];
  const gaze = offset(other.stop, 0, -12);
  let sampleIn = 0;
  function add(body: MovingBody, id: number) {
    if (body.wrecked) return;
    const { to, length, width } = body;
    const a = arrival(post.stop, id, to, length, width);
    if (a) out.push(a);
    else {
      const b = arrival(other.stop, id, to, length, width);
      if (b) back.push(b);
    }
  }
  function scan() {
    out.length = back.length = 0;
    const { x, z } = post.stop;
    // Traffic reuses a single body while visiting. Store only measured positions.
    s.traffic?.forEachNearbyCar(x, z, LOOK_M, body => {
      if (body.index !== undefined) add(body, body.index);
    });
    s.buses?.forEachNearbyBus(x, z, LOOK_M, (body, index) => add(body, FIRST_COACH - index));
  }
  function step(dt: number, player: Place, passed: boolean) {
    if ((sampleIn -= dt) <= 0) {
      scan();
      sampleIn = SAMPLE_S;
    }
    const size = s.driveActive ? drivenSize(s) : null;
    const driver = arrival(post.stop, PLAYER, player, size?.length ?? 0, size?.width ?? 0);
    if (driver) out.push(driver);
    outbound.step(dt, out, passed);
    if (driver) out.pop();
    inbound.step(dt, back, false);
  }
  return {
    outbound,
    inbound,
    step,
    attend(dt: number, clock: number, officer: Officer) {
      if (!police.down()) direct(police, inbound, other.guard, gaze, dt, clock + 0.88);
      if (!outbound.queued) return false;
      direct(officer, outbound, post.guard, post.stop, dt, clock);
      return true;
    },
  };
}

function direct(
  officer: Officer,
  lane: Lane,
  guard: Place,
  gaze: { x: number; z: number },
  dt: number,
  clock: number,
) {
  const car = lane.serving;
  const clear = lane.permit !== null;
  const end = car && !clear && lane.stopped > RETURN_S ? car.window : guard;
  if (range(officer, end) > DOOR_M) {
    officer.act(null, 0);
    officer.walkTo(end.x, end.z, WALK_MPS, dt);
    return;
  }
  const face = car?.at ?? gaze;
  officer.stand(face.x, face.z, dt);
  if (clear) officer.act('point', (lane.stopped - WAIT_AT_WINDOW_S) % 1.65);
  else if (car) officer.act(lane.stopped > 1.68 ? 'nod_yes' : 'talk', lane.stopped % 1.65);
  else officer.act(clock % 6 < 1.53 ? 'wave' : null, clock % 6);
}
