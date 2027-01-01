// The same hand contacts in reverse. Keep the tested landing free for the walker.
import { busEntry } from './bus-entry';
import { easeProgress } from '../game/motion';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  bodyScale,
  handleTarget,
  boardingClip,
  clipOrigin,
  doorAngle,
  doorSpot,
  doorway,
  sceneYaw,
  SEATED_S,
  toWorld,
  type CarPose,
} from '../drive/car-entry';
import type { FleetCar } from '../drive/car-fleet';
import { playsRough } from '../render/avatars/player-wardrobe';
import type { CarDoor } from '../traffic/car-doors';
import type { Session } from './session';

export function exitScene(s: Session, door: CarDoor, car: CarPose) {
  const body = s.playerCamera.body;
  const clip = boardingClip(door, 'car_enter');
  const start = body.placeIn(clip, 0);
  if (!start) body.preload();
  let scale = start ? bodyScale(start.x) : 0.85;
  const spot = doorway(door, doorSpot(door, scale));
  let origin = toWorld(car, doorway(door, clipOrigin(door, scale)));
  let landing = toWorld(car, spot);
  const yaw = car.yaw + sceneYaw(door);
  return {
    spot,
    landing,
    play(parked: FleetCar) {
      const walker = s.walker!,
        fleet = s.fleet!;
      const grown = playsRough(s.look.body);
      const view = toWorld(car, doorway(door, { x: -door.side - 2.7, z: door.end + 2.3 }));
      s.playerCamera.setScene({
        eye: new Vector3(view.x, parked.y + 1.95, view.z),
        aim: new Vector3(landing.x, parked.y + 0.95, landing.z),
      });
      let waited = 0;
      let ready = !!start;
      let t = SEATED_S.car_enter;
      let expected = landing;
      function clear() {
        fleet.setDoor(parked.mesh, 0);
        body.hold(null);
        s.playerCamera.setScene(null);
        s.stage = null;
      }
      function finish() {
        clear();
        walker.place(landing.x, landing.z, yaw - Math.PI / 2, parked.y);
        s.snapToWalker();
      }
      s.stage = {
        skip: finish,
        step(dt) {
          const now = walker.get();
          if (
            !s.onFoot() ||
            s.impacts.kind() ||
            Math.hypot(now.x - expected.x, now.z - expected.z) > 0.02
          ) {
            clear();
            return;
          }
          if (!ready && grown) {
            const first = body.placeIn(clip, 0);
            if (!first) {
              waited += dt;
              if (waited > 1.5) finish();
              return;
            }
            ready = true;
            scale = bodyScale(first.x);
            origin = toWorld(car, doorway(door, clipOrigin(door, scale)));
            landing = toWorld(car, doorway(door, doorSpot(door, scale)));
          }
          t = Math.max(0, t - dt * (grown ? 1.45 : 2));
          if (!t) {
            finish();
            return;
          }
          fleet.setDoor(parked.mesh, doorAngle('car_enter', t));
          if (grown) {
            const seat = busEntry(parked, body, origin, 'car_enter', t);
            body.hold({ clip, timeS: t, seat, target: handleTarget(door, scale, 'car_enter', t) });
            walker.place(seat?.x ?? origin.x, seat?.z ?? origin.z, yaw, parked.y);
          } else {
            const u = easeProgress((t - 1.1) / 1.7);
            const seat = toWorld(car, doorway(door, { x: -0.42, z: 0 }));
            walker.place(
              landing.x + (seat.x - landing.x) * u,
              landing.z + (seat.z - landing.z) * u,
              yaw - Math.PI / 2,
              parked.y,
            );
          }
          expected = walker.get();
          s.snapToWalker();
        },
      };
    },
  };
}
