// The scene between the G key and the wheel: a moving car is stopped, the player runs round it to
// the driver's door, opens it, pulls the driver out if there is one, and sits down.
import { policeDriver, trafficDriverId } from '../traffic/car-cabin';
import { entrySeat } from './bus-entry';
import { routeBusKind } from '../bus/seats';
import { followShare } from '../game/motion';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  BESIDE_DOOR_S,
  boardingClip,
  sceneYaw,
  doorway,
  bodyScale,
  handleTarget,
  clipOrigin,
  DOOR_OPEN_RAD,
  doorAngle,
  doorSpot,
  SEATED_S,
  toCar,
  toWorld,
  wayRound,
  type CarPoint,
  type EntryClip,
} from '../drive/car-entry';
import type { FleetCar } from '../drive/car-fleet';
import { boxFromPose, carHalfExtents } from '../drive/city-collision';
import { playsRough } from '../render/avatars/player-wardrobe';
import type { Guest } from '../render/pedestrian-guests';
import { OVERHEAD_M } from '../traffic/bridge-height';
import type { CarDoor } from '../traffic/car-doors';
import type { Session } from './session';

/** A scene that moves the player: the keys wait until it is over. */
export interface Stage {
  driver?: number | null;
  step(dt: number): void;
  /** The player does not want to wait. */
  skip(): void;
}

export interface CarEntryOptions {
  npc?: import('../traffic/npc-trip').TownNpc | undefined;
  car: FleetCar;
  door: CarDoor;
  /** Who drives it: the same number is the same person; null in an empty car. */
  driver: number | null;
  /** Speed the car still has, m/s. */
  speed: number;
  /** A patrol officer counters the pull and ends the scene in custody. */
  patrol?: (officer: Guest | null) => boolean;
}

type Phase = 'brake' | 'run' | 'play' | 'wait' | 'step-in' | 'counter';

const BRAKE_MPS2 = 13;
const RUN_MPS = 4.6;
const CHILD_STEP_MPS = 1.9;
const TURN_PER_S = 14;
/** Room somebody needs beside the car, m. */
const BODY_M = 0.3;
const PLAY_SPEED: Record<EntryClip, number> = { carjack_player: 1.25, car_enter: 1.35 };
const DRIVER_ENDS_S = 8.9;
/** By now the driver has been pulled off the seat. */
const OUT_OF_CAR_S = 2.2;
/** Let the officer recover on the pavement before countering. */
const PATROL_PULL_S = 2.85;
const PATROL_COUNTER_S = 1.25;
/** Longest wait for the body and its moves to load, s. */
const PATIENCE_S = 1.5;
/** A child waits this far behind the door until the driver is out, m. */
const ASIDE_M = 1.15;
/** The driver walks off to the left and forwards. */
const ASIDE_TURN_RAD = 1.1;
const ASIDE_WALK_M = 1.5;
const ASIDE_WALK_MPS = 1.7;
const DOOR_S = 0.4;
/** Where a child sits, m to the side of the middle and ahead of the door spot. */
const CHILD_SEAT_M = 0.42;
/** The place the scene is watched from: left of the car and behind the door. */
const EYE = { side: 2.7, up: 1.95, behind: 2.3 };
const AIM_UP_M = 0.95;

/** Drivers who are out of their car already but still on the ground when the player drives off. */
export interface Aftermath {
  step(dt: number): void;
}

export function createAftermath(): Aftermath & { add(play: (dt: number) => boolean): void } {
  const plays: ((dt: number) => boolean)[] = [];
  return {
    add: play => void plays.push(play),
    step(dt) {
      for (let i = plays.length - 1; i >= 0; i--) if (plays[i]!(dt)) plays.splice(i, 1);
    },
  };
}

/**
 * Plays the scene; true = the player sits in the car, false = something broke it off and the car
 * stays where it is. A door that cannot be reached lets the player in at once.
 */
export function playCarEntry(
  s: Session,
  { car, door, driver, npc, speed: speedAtFirst, patrol }: CarEntryOptions,
  aftermath: ReturnType<typeof createAftermath>,
): Promise<boolean> {
  const { body } = s.playerCamera;
  const collision = s.collision!;
  const walker = s.walker!;
  const fleet = s.fleet!;
  const bus = routeBusKind(car.model);
  const seed = driver === null || bus || patrol ? driver : trafficDriverId(driver);
  const box = carHalfExtents(car.kind, car.model);
  const grown = playsRough(s.look.body);
  body.stop();
  body.preload();
  s.playerCamera.borrow(null);

  return new Promise(resolve => {
    let speed = speedAtFirst;
    let phase: Phase | 'over' = 'brake' as Phase;
    let clock = 0;
    let waited = 0;
    let way: CarPoint[] = [];
    let guest: Guest | null = null;
    let guestScale = 1;
    let angle = 0;
    let counterAt = { x: car.x, z: car.z };
    let clip: EntryClip = driver === null ? 'car_enter' : 'carjack_player';
    let { x, z, yaw } = walker.get();
    const eye = new Vector3();
    const aim = new Vector3();

    const world = (pt: CarPoint) => toWorld(car, doorway(door, pt));
    const facing = () => car.yaw + sceneYaw(door);
    const put = (nextX: number, nextZ: number, nextYaw: number): void => {
      x = nextX;
      z = nextZ;
      yaw = nextYaw;
      walker.place(x, z, yaw, walker.get().y);
      s.snapToWalker();
    };
    const swing = (next: number): void => {
      if (next === angle) return;
      angle = next;
      fleet.setDoor(car.mesh, angle);
    };
    const heroScale = (): number | null => {
      const start = body.placeIn('car_enter', 0);
      return start && bodyScale(start.x);
    };

    const end = (seated: boolean, handingOfficer = false): void => {
      if (phase === 'over') return;
      phase = 'over';
      s.stage = null;
      swing(0);
      body.hold(null);
      if (seated) s.playerCamera.cutScene();
      else s.playerCamera.setScene(null);
      if (guest) {
        if (patrol) {
          if (!handingOfficer) guest.remove?.();
        } else finishGuest(guest, seated);
      }
      resolve(seated);
    };

    const arrest = (): void => {
      end(false, true);
      if (!patrol?.(guest)) guest?.remove?.();
    };

    /** The driver goes on with the clip where the scene has left it. */
    const showGuest = (from: Guest, clipName: 'carjack_npc' | 'car_enter', at: number): void => {
      const seat = from.placeIn('car_enter', 0);
      if (seat) guestScale = bodyScale(seat.x);
      const place = world(clipOrigin(door, guestScale));
      const sitting = entrySeat(car, door, from, place, clipName, at);
      const y = sitting ? car.y + (sitting.y - car.y) * sitting.share : car.y;
      from.hold({ ...(sitting ?? place), y, yaw: facing() }, boardingClip(door, clipName), at);
    };
    const finishGuest = (from: Guest, seated: boolean): void => {
      let at = Math.max(clock, OUT_OF_CAR_S);
      if (!seated || !grown) {
        from.release(from.placeIn(boardingClip(door, 'car_enter'), BESIDE_DOOR_S), true);
        return;
      }
      aftermath.add(dt => {
        at += dt * PLAY_SPEED.carjack_player;
        if (at < DRIVER_ENDS_S) {
          showGuest(from, 'carjack_npc', at);
          return false;
        }
        from.release(from.placeIn(boardingClip(door, 'carjack_npc'), DRIVER_ENDS_S), true);
        return true;
      });
    };

    /** The driver goes a few steps out of the way of the child before they complain. */
    const stepAside = (from: Guest): void => {
      const end = from.placeIn(boardingClip(door, 'car_enter'), BESIDE_DOOR_S);
      const origin = clipOrigin(door, guestScale);
      const beside = { x: origin.x - (end?.x ?? 1.4), z: origin.z - (end?.z ?? 0) };
      const heading = facing() + ASIDE_TURN_RAD;
      let gone = 0;
      let walkedS = 0;
      aftermath.add(dt => {
        walkedS += dt;
        gone = Math.min(ASIDE_WALK_M, gone + ASIDE_WALK_MPS * dt);
        const place = world(beside);
        place.x -= Math.sin(heading) * gone;
        place.z -= Math.cos(heading) * gone;
        from.hold({ ...place, y: car.y, yaw: heading }, 'walk', walkedS);
        if (gone < ASIDE_WALK_M) return false;
        from.release(null, true);
        return true;
      });
    };

    const watch = (): void => {
      const at = world({ x: -(door.side + EYE.side), z: door.end + EYE.behind });
      eye.set(at.x, car.y + EYE.up, at.z);
      const middle = world({ x: -door.side - 0.35, z: (door.hinge + door.end) / 2 });
      aim.set(middle.x, car.y + AIM_UP_M, middle.z);
      s.playerCamera.setScene({ eye, aim });
    };

    /** The way to a place beside the car; false when there is none. */
    const findWay = (to: CarPoint): boolean => {
      const free = (at: CarPoint): boolean => {
        const place = toWorld(car, at);
        return collision.isClear(place.x, place.z, BODY_M, car.id);
      };
      const found = wayRound(toCar(car, { x, z }), to, box, free);
      way = found ?? [];
      return found !== null;
    };
    /** One step along the way; true when it is done. */
    const walkOn = (dt: number, mps: number): boolean => {
      let left = mps * dt;
      while (way.length > 0 && left > 0) {
        const to = toWorld(car, way[0]!);
        const far = Math.hypot(to.x - x, to.z - z);
        const share = far > left ? left / far : 1;
        const heading = far > 0.02 ? Math.atan2(x - to.x, z - to.z) : yaw;
        put(
          x + (to.x - x) * share,
          z + (to.z - z) * share,
          turned(heading, Math.min(left, far) / mps),
        );
        left -= far;
        if (share === 1) way.shift();
      }
      return way.length === 0;
    };
    const turned = (to: number, dt: number): number => {
      const by = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw));
      return yaw + by * followShare(TURN_PER_S, dt);
    };
    const faceCar = (dt: number): boolean => {
      const to = facing() - Math.PI / 2;
      put(x, z, turned(to, dt));
      return Math.abs(Math.sin((to - yaw) / 2)) < 0.12;
    };

    const seatGuest = (actor: Guest) =>
      showGuest(actor, grown ? 'carjack_npc' : 'car_enter', grown ? 0 : 4);
    const setOff = (): void => {
      const scale = heroScale() ?? 1;
      const spot = doorSpot(door, scale);
      if (!grown && driver !== null) spot.z += ASIDE_M;
      if (!findWay(doorway(door, spot))) {
        if (patrol) arrest();
        else end(driver === null);
        return;
      }
      watch();
      if (guest) seatGuest(guest);
      else if (driver !== null && !patrol) clip = 'car_enter';
      phase = 'run';
      clock = 0;
    };

    const spotOutside = (gap: number): CarPoint => ({
      x: -door.side - gap,
      z: (door.hinge + door.end) / 2,
    });

    const steps: Record<Phase, (dt: number) => void> = {
      brake(dt) {
        if (speed > 0) {
          // The mean of the speeds at both ends of the step.
          const next = Math.max(0, speed - BRAKE_MPS2 * dt);
          const way = ((speed + next) / 2) * dt;
          speed = next;
          car.x -= Math.sin(car.yaw) * way;
          car.z -= Math.cos(car.yaw) * way;
          car.y = s.surfaceIndex.heightAt(car.x, car.z, car.y + OVERHEAD_M) ?? car.y;
          fleet.setPose(car.mesh, car.x, car.y, car.z, car.yaw, 0);
          if (guest) seatGuest(guest);
          collision.setRuntime(
            car.id,
            boxFromPose(car.x, car.z, car.yaw, box.halfLength, box.halfWidth),
          );
          put(x, z, turned(Math.atan2(x - car.x, z - car.z), dt));
          return;
        }
        setOff();
      },
      run(dt) {
        if (guest) seatGuest(guest);
        const there = walkOn(dt, RUN_MPS);
        if (!there || !faceCar(dt)) return;
        clock = 0;
        if (!grown && patrol) {
          if (guest) showGuest(guest, 'car_enter', BESIDE_DOOR_S);
          counterAt = world(spotOutside(0.7));
          phase = 'counter';
        } else if (!grown) phase = 'wait';
        else if (heroScale() !== null) {
          phase = 'play';
          steps.play(0);
        } else if ((waited += dt) > PATIENCE_S) {
          if (patrol) arrest();
          else end(true);
        }
      },
      play(dt) {
        clock += dt * PLAY_SPEED[clip];
        const place = world(clipOrigin(door, heroScale() ?? 1));
        const seat = entrySeat(car, door, body, place, clip, clock);
        body.hold({
          seat,
          clip: boardingClip(door, clip),
          timeS: clock,
          target: handleTarget(door, heroScale() ?? 1, clip, clock),
        });
        put(seat?.x ?? place.x, seat?.z ?? place.z, facing());
        swing(doorAngle(clip, clock));
        if (guest) showGuest(guest, 'carjack_npc', clock);
        if (patrol && clock >= PATROL_PULL_S) {
          const pulled = guest?.placeIn(boardingClip(door, 'carjack_npc'), clock);
          const origin = clipOrigin(door, guestScale);
          counterAt = pulled
            ? world({ x: origin.x - pulled.x, z: origin.z - pulled.z })
            : world(spotOutside(0.65));
          clock = 0;
          phase = 'counter';
        } else if (clock >= SEATED_S[clip]) end(true);
      },
      counter(dt) {
        clock += dt;
        // Both actors are now clear of the driver's seat: strike, recoil, then restrain.
        const hero = world(spotOutside(1.45));
        const heading = Math.atan2(hero.x - counterAt.x, hero.z - counterAt.z);
        const officerAt = world(spotOutside(0.6));
        const share = Math.min(1, clock / 0.32);
        const x = counterAt.x + (officerAt.x - counterAt.x) * share;
        const z = counterAt.z + (officerAt.z - counterAt.z) * share;
        const y = s.surfaceIndex.heightAt(x, z, car.y + OVERHEAD_M) ?? car.y;
        guest?.hold(
          { x, y, z, yaw: heading + Math.PI },
          grown && clock < 0.72 ? 'punch' : 'guard',
          clock < 0.72 ? clock : 0.2,
        );
        put(hero.x, hero.z, heading);
        body.hold(
          grown && clock < 0.66
            ? { clip: 'hit_body', timeS: Math.max(0, clock - 0.22) }
            : { clip: 'squat', timeS: Math.max(0, Math.min(0.7, clock - 0.66)) },
        );
        if (clock >= PATROL_COUNTER_S) arrest();
      },
      // A child never pulls anybody: the driver gets out alone and leaves.
      wait(dt) {
        clock += dt * PLAY_SPEED.car_enter;
        if (guest) {
          const at = SEATED_S.car_enter + 0.4 - clock;
          if (at > BESIDE_DOOR_S) {
            showGuest(guest, 'car_enter', at);
            swing(doorAngle('car_enter', at));
            return;
          }
          swing(DOOR_OPEN_RAD);
          stepAside(guest);
          guest = null;
        }
        swing(Math.min(DOOR_OPEN_RAD, angle + (DOOR_OPEN_RAD / DOOR_S) * dt));
        if (angle < DOOR_OPEN_RAD) return;
        const spot = doorSpot(door, heroScale() ?? 1);
        way = [spot, { x: -CHILD_SEAT_M, z: spot.z - 0.3 }].map(p => doorway(door, p));
        phase = 'step-in';
      },
      'step-in'(dt) {
        if (!walkOn(dt, CHILD_STEP_MPS)) return;
        swing(Math.max(0, angle - (DOOR_OPEN_RAD / DOOR_S) * dt));
        if (angle === 0) end(true);
      },
    };

    if (seed !== null) {
      const role = patrol || policeDriver(car.model) ? 'patrol' : bus ? 'bus' : undefined;
      guest = s.pedestrians?.addDriver(seed, car.x, car.z, role, npc) ?? null;
      if (guest) seatGuest(guest);
    }
    s.stage = {
      driver: seed,
      step(dt) {
        if (phase === 'over') return;
        const now = s.current;
        // Somebody else has moved the player: the map, the editor, a train.
        if (
          !now ||
          !s.onFoot() ||
          (patrol && !s.scenarios.police) ||
          s.impacts.kind() ||
          Math.hypot(now.x - x, now.z - z) > 0.01
        ) {
          end(false);
          return;
        }
        steps[phase](dt);
      },
      skip: () => {
        if (patrol) arrest();
        else end(true);
      },
    };
  });
}
