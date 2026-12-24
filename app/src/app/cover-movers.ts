// Who presses the grass down: the player on foot or in the car, and cars that left the road.
import type { Press } from '../render/cover/pressed-grass';
import type { TrafficBody } from '../traffic/traffic';
import { drivenSize } from './driving';
import type { Session } from './session';

/** Half of the ground a walker covers, m. */
const FEET_M = 0.28;
/** Only cars this near bend grass that anybody sees, m. */
const CARS_M = 25;

/** Presses everything of this frame. */
export function createMovers(s: Session, press: Press): () => void {
  let car: Session['drivenCar'] = null;
  let halfWidth = 0;
  let halfLength = 0;
  const pressCar = ({ to, width, length }: TrafficBody): void =>
    press(to.x, to.z, to.yaw, width / 2, length / 2);
  return () => {
    if (s.driveActive && s.drive && s.drivenCar) {
      if (car !== s.drivenCar) {
        car = s.drivenCar;
        const { width, length } = drivenSize(s);
        halfWidth = width / 2;
        halfLength = length / 2;
      }
      const { x, z, yaw } = s.drive.pose();
      press(x, z, yaw, halfWidth, halfLength);
    } else if (s.onFoot() && s.current?.grounded)
      press(s.current.x, s.current.z, 0, FEET_M, FEET_M);
    const eye = s.scene.activeCamera?.globalPosition;
    if (eye) s.traffic?.forEachNearbyCar(eye.x, eye.z, CARS_M, pressCar);
  };
}
