import {
  bodyScale,
  boardingClip,
  clipOrigin,
  doorAngle,
  doorSpot,
  SEATED_S,
  toWorld,
} from '../drive/car-entry';
import { easeProgress } from '../game/motion';
import type { Heading, Place } from '../inspection/roadside';
import type { PoliceCar } from '../police/police-car-mesh';
import { CAR_CABINS, carDriverSeat } from '../traffic/car-cabin';
import { carRenderer } from '../traffic/car-renderer';
import { patrolDoor } from '../traffic/car-doors';
import { latch } from './service-latch';
import type { Session } from './session';

const STEP_IN_S = 1.52;
const ON_SEAT_S = 2.85;
const STOP_AT = SEATED_S.car_enter;

/** Keep the passenger in the rear seat for the ride. The driver has a separate rig. */
export function rearSeat(s: Session, car: PoliceCar) {
  const door = patrolDoor(car.spec.id);
  const cabin = CAR_CABINS[car.spec.id];
  const clip = door && boardingClip(door, 'car_enter');
  const { body } = s.playerCamera;
  const scale = () => {
    const hip = clip && body.placeIn(clip, 0);
    return hip ? bodyScale(hip.x) : 1;
  };
  // Fleet widths include the mirrors. Stop far enough from that box for
  // a walkable approach, then lean back to the handle as the clip starts.
  const approach = (x: number) => Math.max(0, car.spec.width * 0.5 + 0.43 - x);
  const landing = (pose: Heading) => {
    const spot = door ? doorSpot(door, scale()) : { x: -1.6, z: 1.28 };
    return toWorld(pose, { x: -spot.x + approach(-spot.x), z: spot.z });
  };
  let open = false;
  function show(carAt: Place, progress: number) {
    const t = STOP_AT * progress;
    const angle = doorAngle('car_enter', t);
    const isOpen = angle > 0.025;
    if (isOpen !== open) {
      open = isOpen;
      latch(s, !open);
    }
    const hip = clip && body.placeIn(clip, STOP_AT);
    if (!hip || !door || !clip || !cabin?.rear || !carRenderer(s.scene).hollowBodies) {
      s.playerCamera.setHidden(progress > 0.5);
      return;
    }
    s.fleet?.setDoor(car.mesh, -angle);
    const factor = scale();
    const origin = clipOrigin(door, factor);
    const reach = approach(-doorSpot(door, factor).x) * (1 - easeProgress(t / 0.55));
    const seat = carDriverSeat(cabin);
    const share = easeProgress((t - STEP_IN_S) / (ON_SEAT_S - STEP_IN_S));
    // The exported body faces +Z. Turning it to the -Z nose and mirroring for the
    // right door reverses the longitudinal pelvis offset but preserves its X.
    const base = toWorld(carAt, {
      x: -origin.x + reach + (cabin.x - hip.x + origin.x) * share,
      z: origin.z + (cabin.rear + hip.z - origin.z) * share,
    });
    const seatY = carAt.y + seat.y - hip.y - (hip.hipM ?? 0.97);
    body.hold({ clip, timeS: t, mirrorX: true, seat: { y: seatY, share } });
    s.previous = s.current = {
      ...s.walker!.get(),
      ...base,
      y: carAt.y,
      yaw: carAt.yaw,
      grounded: true,
      vy: 0,
    };
  }
  function finish() {
    s.fleet?.setDoor(car.mesh, 0);
    s.playerCamera.setHidden(false);
    body.hold(null);
  }
  return { landing, show, finish };
}
