import type { PoliceCarPorts } from '../police/police-cars';
import { PEOPLE_VARIANTS } from '../render/avatars/people-variants';
import { playsRough } from '../render/avatars/player-wardrobe';
import { drivenSize } from './driving';
import type { Session } from './session';

export function policeMotor(
  s: Session,
  wet: PoliceCarPorts['wet'],
  way: PoliceCarPorts['way'],
): PoliceCarPorts {
  return {
    wet,
    way,
    fleet: () => s.fleet,
    models: () => s.carLibrary?.specs ?? [],
    surface: () => s.surface,
    collision: () => s.collision,
    ground: s.surfaceIndex,
    physics: () => s.physics,
    obstacles: () => s.roadObstacles(),
    heading: () => (s.driveActive ? s.drive?.pose().yaw : s.current?.yaw) ?? 0,
    nearbyCars(x, z, reach, visit) {
      s.traffic?.forEachNearbyCar(x, z, reach, visit);
      s.buses?.forEachNearbyBus(x, z, reach, visit);
      const pose = s.driveActive ? s.drive?.pose() : null;
      if (pose && Math.hypot(x - pose.x, z - pose.z) <= reach)
        visit({ from: pose, to: pose, ...drivenSize(s) });
    },
    protectedPeople(x, z, reach) {
      const people = [];
      const walker = s.walkerOnRoad();
      if (walker && !playsRough(s.look.body)) people.push(walker);
      for (const ped of s.pedestrians?.people() ?? []) {
        if (Math.hypot(ped.x - x, ped.z - z) > reach) continue;
        const category = PEOPLE_VARIANTS[ped.variantId]?.category;
        if (ped.officer || category === 'boy' || category === 'girl') people.push(ped);
      }
      return people;
    },
  };
}
