// The part of a detention in the town: handcuffs, the walk to the police car, the ride to the
// station and the walk in. The player, the officer and the car are moved; the camera watches.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Phase } from '../police/detention';
import { stationDoor } from '../site/police/site';
import { createPoliceCar, type PoliceCar } from '../police/police-car-mesh';
import {
  lanePose,
  lengthOf,
  lineOf,
  routeBetween,
  shownStretches,
  type Point,
  type RoadRow,
} from '../police/route';
import { cornerSpeed, turnBy } from '../police/smooth-way';
import type { Officer } from '../render/pedestrian-officers';
import type { Session } from './session';

const WALK_MPS = 1.7;
const DRIVE_MPS = 13;
const DRIVE_ACCEL_MPS2 = 4;
const CAR_DOOR_M = 1.5;
/** The camera of the ride comes round after the car at this rate, 1/s. */
const CAMERA_TURN_PER_S = 3;

export interface CustodyScene {
  /** One step of the stage; true when its action is over. */
  step(phase: Phase, dt: number): boolean;
  /** A new stage begins. */
  enter(phase: Phase): void;
  dispose(): void;
}

export function createCustodyScene(s: Session, blink: () => void): CustodyScene {
  const walker = s.walker!;
  const from = walker.get();
  let { x, z, yaw } = from;
  let officer: Officer | null = null;
  let car: PoliceCar | null = null;
  let timeS = 0;
  const DOOR = stationDoor();
  const way = routeBetween((s.surface?.roads ?? []) as unknown as RoadRow[], from, DOOR) ?? [
    { x: from.x, z: from.z },
    DOOR,
  ];
  const stretches = shownStretches(lengthOf(way));
  let stretch = 0;
  let driven = 0;
  let speed = 0;
  /** Where the camera of the ride looks; null: straight behind the car at once. */
  let behind: number | null = null;
  const eye = new Vector3();
  const aim = new Vector3();

  const ground = (at: Point): number =>
    s.surfaceIndex.heightAt(at.x, at.z) ?? walker.groundAt(at.x, at.z);

  const carAt = (m: number): { x: number; z: number; yaw: number } => lanePose(way, m);
  const parkCar = (m: number): { x: number; z: number; yaw: number } => {
    const pose = carAt(m);
    car ??= s.fleet && createPoliceCar(s.scene, s.fleet, s.carLibrary?.specs ?? []);
    if (car) s.fleet!.setPose(car.mesh, pose.x, ground(pose), pose.z, pose.yaw);
    return pose;
  };
  /** Beside the back door of a car, on the kerb side. */
  const doorOfCar = (pose: { x: number; z: number; yaw: number }): Point => ({
    x: pose.x + Math.cos(pose.yaw) * CAR_DOOR_M,
    z: pose.z - Math.sin(pose.yaw) * CAR_DOOR_M,
  });

  const put = (nx: number, nz: number, heading: number): void => {
    [x, z, yaw] = [nx, nz, heading];
    walker.place(x, z, yaw);
    s.snapToWalker();
  };
  /** The officer a step behind and to the side of the player. */
  const escort = (): void => {
    officer?.place(
      x + Math.sin(yaw) * 0.6 + Math.cos(yaw) * 0.65,
      z + Math.cos(yaw) * 0.6 - Math.sin(yaw) * 0.65,
      yaw,
    );
  };
  const call = (): void => {
    officer ??= s.pedestrians?.addOfficer(424242, x, z) ?? null;
    escort();
  };
  const walk = (to: Point, dt: number): boolean => {
    const far = Math.hypot(to.x - x, to.z - z);
    if (far > 0.15) {
      const step = Math.min(far, WALK_MPS * dt);
      put(
        x + ((to.x - x) / far) * step,
        z + ((to.z - z) / far) * step,
        Math.atan2(x - to.x, z - to.z),
      );
    }
    escort();
    return far <= 0.15;
  };
  const watch = (at: Point, heading: number, back: number, side: number, up: number): void => {
    const y = ground(at);
    eye.set(
      at.x + Math.sin(heading) * back - Math.cos(heading) * side,
      y + up,
      at.z + Math.cos(heading) * back + Math.sin(heading) * side,
    );
    aim.set(at.x, y + 0.9, at.z);
    s.playerCamera.setScene({ eye, aim });
  };

  const hideInCar = (inside: boolean): void => {
    s.playerCamera.setHidden(inside);
    if (!inside) return;
    officer?.remove();
    officer = null;
  };

  return {
    enter(phase) {
      if (phase === 'board') {
        const pose = carAt(0);
        const door = doorOfCar(pose);
        // Too far to walk within the time: the dark covers the rest.
        if (Math.hypot(door.x - x, door.z - z) > 1) blink();
        put(door.x, door.z, pose.yaw + Math.PI / 2);
        escort();
      } else if (phase === 'drive') hideInCar(true);
      else if (phase === 'unload') {
        const pose = parkCar(lengthOf(way));
        const door = doorOfCar(pose);
        put(door.x, door.z, pose.yaw - Math.PI / 2);
        hideInCar(false);
        call();
      }
    },
    step(phase, dt) {
      timeS += dt;
      car?.flash(timeS);
      if (phase === 'cuff') {
        call();
        watch({ x, z }, yaw, 2.1, 1, 1.7);
        return false;
      }
      if (phase === 'escort') {
        const pose = parkCar(0);
        watch({ x, z }, yaw, 3.2, 1.6, 2.2);
        return walk(doorOfCar(pose), dt);
      }
      if (phase === 'board' || phase === 'unload') {
        const pose = carAt(phase === 'board' ? 0 : lengthOf(way));
        watch({ x, z }, pose.yaw, 4, -2.2, 2.2);
        return false;
      }
      if (phase === 'drive') {
        const [, end] = stretches[stretch]!;
        const room = Math.max(0, end - driven);
        const last = stretch === stretches.length - 1;
        const top = last ? Math.sqrt(2 * DRIVE_ACCEL_MPS2 * room) + 0.5 : DRIVE_MPS;
        const turn = cornerSpeed(lineOf(way), driven, DRIVE_MPS);
        speed = Math.min(turn, top, speed + DRIVE_ACCEL_MPS2 * dt);
        driven = Math.min(end, driven + speed * dt);
        const pose = parkCar(driven);
        // The town streams in round the player, who rides along.
        put(pose.x, pose.z, pose.yaw);
        const share = Math.min(1, dt * CAMERA_TURN_PER_S);
        behind = behind === null ? pose.yaw : behind + turnBy(behind, pose.yaw) * share;
        watch(pose, behind, 9, 0, 4);
        if (driven < end) return false;
        if (last) return true;
        driven = stretches[++stretch]![0];
        behind = null;
        blink();
        return false;
      }
      if (phase === 'walkIn') {
        watch({ x, z }, yaw, 3.5, 2, 2.4);
        return walk(DOOR, dt);
      }
      return false;
    },
    dispose() {
      officer?.remove();
      officer = null;
      car?.dispose();
      car = null;
      s.playerCamera.setHidden(false);
      s.playerCamera.setScene(null);
    },
  };
}
