// Drives one step towards a walker so that the car ends it exactly where it touches the person.
// Pure; allocates nothing after creation.
import { MIN_IMPACT_SPEED_MPS, type ImpactPoint, type MovingBody } from '../drive/impact-geometry';
import { OTHER_BLOCKER, type TrafficCar } from './traffic-car';
import { poseOnRibbon } from './traffic-pose';
import { contactShare } from './traffic-walker';

export function createContactStep() {
  const sweep: MovingBody = {
    from: { x: 0, y: 0, z: 0, yaw: 0 },
    to: { x: 0, y: 0, z: 0, yaw: 0 },
    length: 0,
    width: 0,
    height: 0,
  };
  const writePose = (car: TrafficCar, out: MovingBody['to']): void => {
    out.x = car.x;
    out.y = car.y;
    out.z = car.z;
    out.yaw = car.yaw;
  };
  let swept: TrafficCar | null = null;
  let sweptFrom = 0;
  let sweptLength = 0;
  const poseAtShare = (share: number): void => {
    if (!swept) return;
    swept.travel = sweptFrom + sweptLength * share;
    poseOnRibbon(swept);
    writePose(swept, sweep.to);
  };
  /**
   * Drives the step, but ends it where the body first touches the walker. The short sweep still
   * reports the hit, then the car rests.
   */
  return (car: TrafficCar, moved: number, dt: number, walker: ImpactPoint): void => {
    writePose(car, sweep.from);
    sweep.length = car.length;
    sweep.width = car.width;
    sweep.height = car.height;
    swept = car;
    sweptFrom = car.travel;
    sweptLength = moved;
    poseAtShare(1);
    const share = contactShare(sweep, walker, poseAtShare);
    if (share === null) return;
    // A real impact must stay long enough to count as a moving body.
    poseAtShare(Math.max(share, Math.min(moved, MIN_IMPACT_SPEED_MPS * dt) / moved));
    car.currentSpeed = 0;
    car.held = true;
    car.blocker = OTHER_BLOCKER;
  };
}
