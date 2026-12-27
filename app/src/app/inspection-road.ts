import { boxFromPose } from '../drive/city-collision';
import { rectangleGap, type MovingBody } from '../drive/impact-geometry';
import { createPostArm, RETURN } from '../inspection/arm';
import { createDemand } from '../inspection/demand';
import { newEncounter } from '../inspection/encounter';
import {
  local,
  offset,
  VAN_LENGTH_M,
  VAN_WIDTH_M,
  type Post,
  type Place,
} from '../inspection/roadside';
import { createPoliceCar } from '../police/police-car-mesh';
import { createPostModel } from '../render/inspection/post';
import type { Officer } from '../render/pedestrian-officers';
import { createLanes } from './inspection-lanes';
import type { Session } from './session';

export const VAN_ID = 900_002;
const PATROL_ID = 900_006;
const WALK_BACK_M = 9.6;
const SIDE_GAP_M = 0.17;
const BRAKING_M = 24;
const BEHIND_M = 3.6;
const PARKED = { length: VAN_LENGTH_M, width: VAN_WIDTH_M };

export function busy(s: Session, post: Post) {
  let occupied = false;
  const { stop, kind, opposite } = post;
  const check = (body: MovingBody) => {
    const { to, length } = body;
    if (occupied || Math.abs(to.y - stop.y) > 1.45) return;
    const overlap = (at: Place) =>
      rectangleGap(at.x - to.x, at.z - to.z, to.yaw, body, at.yaw, PARKED) < 0.62;
    if (overlap(post.van) || (opposite?.patrol && overlap(opposite.patrol))) {
      occupied = true;
      return;
    }
    if (kind !== 'gate') return;
    const { side, ahead } = local(stop, to);
    // Require braking room on approach. A departing car only needs to
    // have cleared its own lane, otherwise busy streets have no sites.
    const facing = Math.cos(to.yaw - stop.yaw);
    const leaving = Math.abs(facing) > 0.67 && facing * ahead > 0;
    const reserve = leaving ? BEHIND_M : BRAKING_M;
    if (side > -5.28 && side < 1.91 && Math.abs(ahead) < reserve + length / 2) occupied = true;
  };
  s.traffic?.forEachNearbyCar(stop.x, stop.z, BRAKING_M + 8, check);
  s.buses?.forEachNearbyBus(stop.x, stop.z, BRAKING_M + 8, check);
  return occupied;
}

function parkedPatrol(s: Session, post: Post) {
  const spot = post.opposite?.patrol;
  if (!spot || !s.fleet || !s.carLibrary) return null;
  const car = createPoliceCar(s.scene, s.fleet, s.carLibrary.specs);
  if (!car) return null;
  const { x, y, z, yaw, pitch, roll } = spot;
  const { length, width } = car.spec;
  s.fleet.setPose(car.mesh, x, y, z, yaw);
  car.mesh.rotation.x = pitch;
  car.mesh.rotation.z = roll;
  s.collision!.setSolid(PATROL_ID, boxFromPose(x, z, yaw, length / 2, width / 2));
  s.patrolArea = { x, z, yaw, length, width };
  return car;
}

export function install(s: Session, post: Post, officer: Officer, serial: number) {
  const other = post.opposite;
  const police = other
    ? s.pedestrians!.addOfficer(19531 + serial, other.guard.x, other.guard.z)
    : null;
  if (other && !police) {
    officer.remove();
    return null;
  }
  if (other && police) police.place(other.guard.x, other.guard.z, other.guard.yaw);
  const view = createPostModel(s.scene, post);
  s.vanDriver = view.driver;
  const { van, stop } = post;
  const collision = s.collision!;
  collision.setSolid(VAN_ID, boxFromPose(van.x, van.z, van.yaw, VAN_LENGTH_M / 2, VAN_WIDTH_M / 2));
  // Keep the walk from the van to the window clear, even after the
  // arm lifts. This is a yield area for AI drivers, not a solid wall.
  s.postArea = {
    ...offset(van, 0, -WALK_BACK_M / 2),
    yaw: van.yaw,
    length: VAN_LENGTH_M + WALK_BACK_M,
    width: VAN_WIDTH_M + 2 * SIDE_GAP_M,
  };
  officer.place(post.guard.x, post.guard.z, post.guard.yaw);
  const arm = other ? createPostArm(stop) : null;
  const reverse = other ? createPostArm(other.stop, RETURN) : null;
  const patrol = parkedPatrol(s, post);
  const lanes = arm && reverse && police ? createLanes(s, post, arm, reverse, police) : null;
  const apply = () => {
    const source = s.roadObstacles();
    s.traffic?.setObstacles(source);
    s.drive?.setObstacles(source);
  };
  if (arm) {
    s.postArm = arm;
    s.returnArm = reverse;
    apply();
  }
  const openRoad = () => {
    if (arm && arm === s.postArm) {
      s.postArm = s.returnArm = null;
      apply();
    }
  };
  let withdrawn = false;
  function withdraw() {
    if (withdrawn) return;
    withdrawn = true;
    openRoad();
    s.vanDriver = null;
    s.postArea = s.patrolArea = null;
    collision.removeSolid(VAN_ID);
    if (patrol) collision.removeSolid(PATROL_ID);
    patrol?.dispose();
    police?.remove();
    officer.remove();
    view.withdraw();
  }
  return {
    openRoad,
    withdraw,
    get withdrawn() {
      return withdrawn;
    },
    officer,
    view,
    post,
    arm,
    reverse,
    lanes,
    police,
    patrol,
    demand: createDemand(),
    state: newEncounter(),
    collision,
    people: s.pedestrians,
    dropFrom: stop,
    approved: false,
    served: false,
    hudIn: 0,
    clock: 0,
    retry: 0,
    dispose() {
      withdraw();
      view.dispose();
    },
  };
}
