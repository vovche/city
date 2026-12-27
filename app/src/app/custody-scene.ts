// The outside half of a detention. The player and escort walk the same clear
// route. While seated, the walker streams the city and the clip poses the body.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { followShare } from '../game/motion';
import { offset, range, type Heading, type Point } from '../inspection/roadside';
import { BOARD_S, UNLOAD_S, type Phase } from '../police/detention';
import { aroundCar, clearWalk, followSteps, walkRoute } from '../police/escort';
import { turnBy } from '../police/smooth-way';
import type { Officer } from '../render/pedestrian-officers';
import { stationDoor } from '../site/police/site';
import { custodyRide } from './custody-ride';
import type { Session } from './session';

const WALK_MPS = 1.7;
const CAMERA_TURN_PER_S = 3;
const TURN_PER_S = 11;
const FACE_DOOR_RAD = Math.PI / 2;
const face = (a: Point, b: Point) => Math.atan2(a.x - b.x, a.z - b.z);

export type EscortOfficer = Pick<Officer, 'place' | 'remove'> & Partial<Pick<Officer, 'act'>>;
export type CustodyScene = ReturnType<typeof createCustodyScene>;

export function createCustodyScene(s: Session, blink: () => void, arresting?: EscortOfficer) {
  const walker = s.walker!;
  const from = walker.get();
  const door = stationDoor();
  const ride = custodyRide(s, from, door, blink);
  if (ride.available) ride.place(0);
  else ride.car?.mesh.setEnabled(false);
  let actor: Heading = from;
  let officer: EscortOfficer | null = arresting ?? null;
  let timeS = 0,
    clockS = 0;
  let route = ride.pickup;
  let behind = from.yaw;
  const eye = new Vector3();
  const aim = new Vector3();

  const walkable = () => aroundCar(ride.pose, ride.size.length, ride.size.width, ride.free);
  function put(pos: Point, yaw: number) {
    actor = { x: pos.x, z: pos.z, yaw };
    walker.place(pos.x, pos.z, yaw);
    s.snapToWalker();
  }
  const standBehind = (at: Heading) => {
    const spots = [-0.34, 0.34, 0, -0.8, 0.8].map(x => offset(at, x, -0.78));
    return spots.find(walkable()) ?? spots[0]!;
  };
  let guard = standBehind(actor);
  let follow = followSteps(actor, guard);
  function placeOfficer(p: Point, yaw: number) {
    guard = p;
    officer ??= s.pedestrians?.addOfficer(424242, p.x, p.z) ?? null;
    officer?.place(p.x, p.z, yaw);
  }
  function walk(dt: number) {
    const target = route?.[0];
    if (!target) return true;
    const far = range(actor, target);
    const step = Math.min(1, (WALK_MPS * dt) / Math.max(0.0001, far));
    const yaw = actor.yaw + turnBy(actor.yaw, face(actor, target)) * followShare(TURN_PER_S, dt);
    put(
      { x: actor.x + (target.x - actor.x) * step, z: actor.z + (target.z - actor.z) * step },
      yaw,
    );
    if (step === 1) route!.shift();
    const trailing = follow(actor);
    placeOfficer(trailing, trailing.yaw);
    return !route?.length;
  }
  function watch(at: Point, camera: Point, up: number, lookM = 1.03) {
    const y = s.surfaceIndex.heightAt(at.x, at.z) ?? walker.groundAt(at.x, at.z);
    aim.set(at.x, y + lookM, at.z);
    eye.set(camera.x, y + up, camera.z);
    s.playerCamera.setScene({ eye, aim });
  }
  // Prefer one side for a whole shot. At a parked car or wall pick a new
  // sightline before the camera passes into the obstruction.
  let angle = 0;
  function onFoot(at: Heading, dt: number, cuff = false) {
    behind += turnBy(behind, at.yaw) * followShare(CAMERA_TURN_PER_S, dt);
    const target = { ...at, yaw: behind };
    const back = cuff ? 1.17 : 3.85;
    const side = cuff ? 2.85 : 2.22;
    const visible = aroundCar(
      ride.pose,
      ride.size.length,
      ride.size.width,
      p => !!s.collision?.isClear(p.x, p.z, 0.12),
    );
    const view = (n: number) =>
      offset({ ...target, yaw: behind + (n * Math.PI) / 4 }, -side, -back);
    if (!clearWalk(at, view(angle), visible)) {
      angle = [0, 2, -2, 4, 1, -1, 3, -3].find(n => clearWalk(at, view(n), visible)) ?? angle;
    }
    watch(at, view(angle), cuff ? 1.68 : 2.25);
  }
  function beside(unloading: boolean) {
    const car = ride.pose;
    const landing = ride.landing(car);
    if (!unloading && range(landing, actor) > 1) blink();
    put(landing, car.yaw + FACE_DOOR_RAD);
    const at = offset(car, 1.52, -2.36);
    const p = ride.free(at) ? at : standBehind(actor);
    placeOfficer(p, face(p, landing));
    follow = followSteps(actor, p);
  }
  return {
    available: ride.available,
    skipRide: ride.skip,
    enter(phase: Phase) {
      timeS = 0;
      angle = 0;
      officer?.act?.(null, 0);
      if (phase === 'board' || phase === 'unload') beside(phase === 'unload');
      if (phase === 'drive') {
        officer?.remove();
        officer = null;
      }
      if (phase === 'walkIn') {
        ride.seat?.finish();
        const pos = ride.landing(ride.pose);
        put(pos, face(pos, door));
        behind = actor.yaw;
        const free = walkable();
        route = walkRoute(actor, door, free) ?? walkRoute(actor, offset(door, 0, 1.22), free);
      }
    },
    step(phase: Phase, dt: number) {
      timeS += dt;
      clockS += dt;
      ride.car?.flash(clockS);
      if (phase === 'cuff') {
        placeOfficer(guard, face(guard, actor));
        officer?.act?.('talk', timeS);
        onFoot(actor, dt, true);
      } else if (phase === 'escort' || phase === 'walkIn') {
        const done = walk(dt);
        // Keep the frame on the gap as the pair turn into it. Tracking every
        // change of direction would sweep the camera twice through 90 degrees.
        if (phase === 'escort')
          watch(actor, offset({ ...actor, yaw: ride.pose.yaw }, -3.85, -1.62), 3.7);
        else onFoot(actor, dt);
        return done;
      } else if (phase === 'board' || phase === 'unload') {
        const arriving = phase === 'unload';
        const share = Math.min(1, timeS / (arriving ? UNLOAD_S : BOARD_S));
        ride.seat?.show(ride.pose, arriving ? 1 - share : share);
        placeOfficer(guard, face(guard, actor));
        const at = ride.pose;
        const portrait = innerWidth < innerHeight;
        watch(
          offset(at, 0.99, portrait ? -1.57 : -1.03),
          offset(at, portrait ? 5.25 : 4.72, -0.3 + 0.64 * share),
          1.57,
          0.96,
        );
      } else if (phase === 'drive') {
        if (timeS >= 49) ride.skip();
        const arrived = ride.drive(dt);
        const car = ride.pose;
        put(car, car.yaw);
        ride.seat?.show(car, 1);
        if (ride.cut()) behind = car.yaw;
        behind += turnBy(behind, car.yaw) * followShare(CAMERA_TURN_PER_S, dt);
        watch(car, offset({ ...car, yaw: behind }, 0.55, -8.04), 3.51);
        return arrived;
      }
      return false;
    },
    dispose() {
      officer?.remove();
      officer = null;
      ride.dispose();
      s.playerCamera.setHidden(false);
      s.playerCamera.setScene(null);
    },
  };
}
