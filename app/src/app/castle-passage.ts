import { boxContact, createContact } from '../destruction/box-contact';
import { boxDistance, boxFromPose, type CityCollision } from '../drive/city-collision';
import { atGate, GATE, KIOSK, LEAF, OUT, WICKET } from '../site/castle-gate/plan';
import { drivenSize } from './driving';
import type { Session } from './session';

const YAW = Math.atan2(-OUT.x, -OUT.z);
const THICKNESS_M = 0.3;
const WALKER_M = 0.5;
const SEARCH_M = 6;
const KIOSK_YAW = Math.atan2(-KIOSK.dx, -KIOSK.dz);
const KIOSK_BOX = boxFromPose(KIOSK.x, KIOSK.z, KIOSK_YAW, KIOSK.half, KIOSK.half);
export const kioskDistance = (x: number, z: number) => boxDistance(KIOSK_BOX, x, z);

function slab(from: number, to: number) {
  const { x, z } = atGate(-LEAF.inset, (from + to) / 2);
  return boxFromPose(x, z, YAW, THICKNESS_M / 2, (to - from) / 2);
}
const SOUTH = slab(0, LEAF.hinge);
const NORTH = slab(-LEAF.hinge, -WICKET.to);
const DOOR = slab(-WICKET.to, -WICKET.from);

// Room for the whole swing, from 3 m inside to 1.4 m outside.
const middle = atGate(-0.8, 0);
const WAY = boxFromPose(middle.x, middle.z, YAW, 2.2, 1.9);
// Behind the shut leaves only: whoever waits in front of them is not in the passage.
const behind = atGate(-2.025, 0);
const BEHIND = boxFromPose(behind.x, behind.z, YAW, 0.975, 1.9);

export function createPassage(s: Session) {
  const contact = createContact();
  let city: CityCollision | null = null;
  let solidLeaves = false;
  let solidWicket = false;

  function clear() {
    if (solidLeaves) {
      city!.removeSolid(900_100);
      city!.removeSolid(900_101);
    }
    if (solidWicket) city!.removeSolid(900_102);
    solidLeaves = solidWicket = false;
    city = null;
  }

  return {
    clear,
    occupied(shut: boolean) {
      const way = shut ? BEHIND : WAY;
      if (s.driveActive && s.drive) {
        const { x, z, yaw } = s.drive.pose();
        const { length, width } = drivenSize(s);
        const car = boxFromPose(x, z, yaw, length / 2, width / 2);
        if (boxContact(way, car, 0, 0, contact)) return true;
      } else if (s.walker && !s.heliActive && !s.site) {
        const { x, z } = s.walker.get();
        if (boxDistance(way, x, z) <= WALKER_M) return true;
      }
      let blocked = false;
      s.collision?.forEachCar(GATE.x, GATE.z, SEARCH_M, (_source, _id, box) => {
        blocked ||= boxContact(way, box, 0, 0, contact);
      });
      return blocked;
    },
    sync(leaves: number, wicket: number) {
      if (s.collision !== city) clear();
      city = s.collision;
      if (!city) return;
      const shut = leaves <= 0.85;
      const latched = shut && wicket <= 0.7;
      if (shut !== solidLeaves) {
        if (shut) {
          city.setSolid(900_100, SOUTH);
          city.setSolid(900_101, NORTH);
        } else {
          city.removeSolid(900_100);
          city.removeSolid(900_101);
        }
        solidLeaves = shut;
      }
      if (latched !== solidWicket) {
        if (latched) city.setSolid(900_102, DOOR);
        else city.removeSolid(900_102);
        solidWicket = latched;
      }
    },
  };
}
