// Road and rail impacts on the local player in solo Okhtyrka: who is hit, for how long the player
// is down, and which vehicles the pedestrians must see. No Babylon and no DOM.
import { CAR_TOPPLE_S } from '../camera/player-knockdown';
import {
  bodiesHit,
  hitsPerson,
  MIN_IMPACT_SPEED_MPS,
  type ImpactPoint,
  type ImpactPose,
  type MovingBody,
} from '../drive/impact-geometry';

/** `beaten`: passers-by have knocked the player out; `drowned`: the car went down with the player. */
export type ImpactKind = 'car' | 'train' | 'beaten' | 'drowned';

/** Unit horizontal direction the hitting car or train was moving in. */
export interface ImpactDirection {
  x: number;
  z: number;
}

/** Knockdown after a car contact, s. */
export const CAR_DOWN_S = CAR_TOPPLE_S;
/** Knockout after a train hit, s. */
export const WASTED_S = 5;
/** Time after getting up in which the same danger cannot hit again, s. */
export const RECOVERY_GRACE_S = 2.5;
/** Last part of the knockout under an opaque cover, in which the destination is streamed in, s. */
export const PREPARE_S = 2;
/** Longest wait for the destination after the countdown before respawning anyway, s. */
export const RESPAWN_TIMEOUT_S = 15;
/** Updates between placing the player and revealing the world, so the new place gets drawn. */
export const SETTLE_FRAMES = 3;
/** Bounds the driven motion kept between two frames (debug stepping without a render loop). */
const MAX_DRIVE_SWEEPS = 64;

type BodySize = Pick<MovingBody, 'length' | 'width' | 'height'>;
type Visit = (body: MovingBody) => void;
/** Only moving vehicles hit people. A stationary car still blocks walking and standing up. */
export interface PedestrianTraffic {
  moving: readonly MovingBody[];
  stoppedCar: MovingBody | null;
}
const NO_VEHICLES: PedestrianTraffic = { moving: [], stoppedCar: null };

export interface ImpactFrame {
  dt: number;
  /** False outside solo city play (editor, free camera, online): nobody can be hit. */
  active: boolean;
  /** Feet of the player on foot before and after this frame; null in a car. */
  walker: { from: ImpactPoint; to: ImpactPoint } | null;
  /** The driven car where it stands now; null on foot. */
  car: MovingBody | null;
  traffic: { forEachMovingCar(visit: Visit): void } | null;
  crossings: { forEachMovingTrain(visit: Visit): void } | null;
}

export interface CityImpactsOptions {
  view: {
    /** `loading` asks for the opaque cover: the world behind it is being replaced. */
    show(kind: ImpactKind, secondsLeft: number, loading: boolean): void;
    hide(): void;
  };
  /** The move back to the spawn after a train knockout; without it the player gets up in place. */
  respawn?: {
    /** The cover is up: start streaming the destination. */
    prepare(kind: ImpactKind): void;
    /** The ground of the destination can be shown. */
    ready(): boolean;
    /** Moves the player there; called once per knockout. */
    place(): void;
  };
  /** The player went down (again with `train` when a train finds a knocked-down player). */
  onDown(kind: ImpactKind, direction?: ImpactDirection): void;
  /** A train hit, after `onDown`: where the hitting train is heading. */
  onTrainHit?(travel: ImpactDirection): void;
  /** The impact state ended: release what it holds. `respawned` after a train knockout run out. */
  onUp(respawned: boolean): void;
}

export interface CityImpacts {
  kind(): ImpactKind | null;
  /** Records one real movement step of the driven car (never a teleport). */
  recordDrive(from: ImpactPose, to: ImpactPose, size: BodySize, dt: number): void;
  /** Resolves one frame and returns the vehicles for the pedestrians. */
  update(frame: ImpactFrame): PedestrianTraffic;
  /** The passers-by have knocked the player out; `direction` is where they fall. */
  beat(direction: ImpactDirection): void;
  /** The river has the player and the car. */
  drown(): void;
  dispose(): void;
}

const copyBody = (body: MovingBody): MovingBody => ({
  from: { ...body.from },
  to: { ...body.to },
  length: body.length,
  width: body.width,
  height: body.height,
});

/** Undefined for a body that did not travel (a turn on the spot). */
function directionOf({ from, to }: MovingBody): ImpactDirection | undefined {
  const x = to.x - from.x;
  const z = to.z - from.z;
  const length = Math.hypot(x, z);
  return length > 1e-6 ? { x: x / length, z: z / length } : undefined;
}

export function createCityImpacts(options: CityImpactsOptions): CityImpacts {
  let kind: ImpactKind | null = null;
  let left = 0;
  let shownKey = '';
  let preparing = false;
  /** Updates left before the reveal; 0 until the player has been moved. */
  let settling = 0;
  let carGrace = 0;
  let trainGrace = 0;
  let sweeps: MovingBody[] = [];

  const show = (): void => {
    const seconds = Math.max(0, Math.ceil(left - 1e-6));
    const key = `${kind}:${seconds}:${preparing}`;
    if (!kind || key === shownKey) return;
    shownKey = key;
    options.view.show(kind, seconds, preparing);
  };
  const up = (respawned: boolean): void => {
    kind = null;
    left = 0;
    shownKey = '';
    preparing = false;
    settling = 0;
    options.view.hide();
    options.onUp(respawned);
  };
  /** One knockout step: countdown, prefetch, wait for the ground, move, then reveal. */
  const recover = (dt: number): void => {
    if (settling > 0) {
      if (--settling > 0) return;
      carGrace = RECOVERY_GRACE_S;
      trainGrace = RECOVERY_GRACE_S;
      up(true);
      return;
    }
    left -= dt;
    if (!preparing && left <= PREPARE_S) {
      preparing = true;
      options.respawn?.prepare(kind!);
    }
    show();
    if (left > 1e-6 || (options.respawn?.ready() === false && -left < RESPAWN_TIMEOUT_S)) return;
    settling = SETTLE_FRAMES;
    options.respawn?.place();
  };
  const down = (next: ImpactKind, direction?: ImpactDirection): void => {
    kind = next;
    left = next === 'car' ? CAR_DOWN_S : WASTED_S;
    shownKey = '';
    options.onDown(next, direction);
    show();
  };
  const reset = (): void => {
    carGrace = 0;
    trainGrace = 0;
    if (kind) up(false);
  };

  return {
    kind: () => kind,
    recordDrive(from, to, size, dt) {
      if (!(dt > 0)) return;
      const least = MIN_IMPACT_SPEED_MPS * dt;
      const turn = to.yaw - from.yaw;
      // Vertical settlement is not motion; a turn counts by the travel of the footprint corners.
      const corner = Math.hypot(size.length, size.width) / 2;
      const moved =
        Math.hypot(to.x - from.x, to.z - from.z) >= least ||
        Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * corner >= least;
      if (!moved) return;
      sweeps.push({ from: { ...from }, to: { ...to }, ...size });
      if (sweeps.length > MAX_DRIVE_SWEEPS) sweeps.shift();
    },
    update({ dt, active, walker, car, traffic, crossings }) {
      if (!active) {
        sweeps.length = 0;
        reset();
        return NO_VEHICLES;
      }
      const cars: MovingBody[] = [];
      const trains: MovingBody[] = [];
      // Producers may reuse their visit object: keep copies.
      traffic?.forEachMovingCar(body => cars.push(copyBody(body)));
      crossings?.forEachMovingTrain(body => trains.push(copyBody(body)));
      const driven = sweeps;
      sweeps = [];
      const vehicles = {
        moving: [...cars, ...trains, ...driven],
        stoppedCar: driven.length === 0 ? car : null,
      };
      carGrace = Math.max(0, carGrace - dt);
      trainGrace = Math.max(0, trainGrace - dt);
      if (kind && kind !== 'car') {
        // Nothing can hit a knocked-out player, also not on the frame that reveals the spawn.
        recover(dt);
        return vehicles;
      }
      if (kind) {
        left -= dt;
        if (left <= 1e-6) {
          carGrace = RECOVERY_GRACE_S;
          up(false);
        } else show();
      }
      const hittingTrain =
        trainGrace === 0
          ? trains.find(
              train =>
                (walker !== null && hitsPerson(train, walker.from, walker.to)) ||
                // A moving car meets the train in relative motion only: its final pose is not
                // where it was for the whole step.
                (car !== null &&
                  (driven.length > 0
                    ? driven.some(body => bodiesHit(train, body))
                    : bodiesHit(train, car))),
            )
          : undefined;
      if (hittingTrain) {
        down('train');
        const travel = directionOf(hittingTrain);
        if (travel) options.onTrainHit?.(travel);
      } else if (!kind && carGrace === 0 && walker !== null) {
        const hitter = cars.find(body => hitsPerson(body, walker.from, walker.to));
        if (hitter) down('car', directionOf(hitter));
      }
      return vehicles;
    },
    beat(direction) {
      if (kind === null || kind === 'car') down('beaten', direction);
    },
    drown() {
      if (kind === null || kind === 'car') down('drowned');
    },
    dispose() {
      sweeps = [];
      reset();
    },
  };
}
