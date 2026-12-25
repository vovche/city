// Road and rail hits on the local player: the knockdown, its camera and the respawn after a train.
import { createTrainImpactView } from '../camera/train-impact-view';
import { findSafeLandingSpot } from '../drive/city-places';
import type { ImpactPoint, MovingBody } from '../drive/impact-geometry';
import { createImpactOverlay } from '../ui/city-impact';
import { createCityImpacts, type PedestrianTraffic } from './city-impacts';
import { respawnGroundReady } from './city-respawn';
import { drivenPose, drivenSize, syncDrivenVisual } from './driving';
import type { Session } from './session';

/** Camera shake when a car or the train hits the player. */
const IMPACT_JOLT_TRAUMA = 0.6;
const IMPACT_JOLT_KICK_RAD = 0.05;
/** Free space a respawned car needs, m. */
export const CAR_LANDING_RADIUS_M = 2.2;

/** The same car on the driving spawn, or the hero on the foot spawn. */
function respawn(s: Session): void {
  let yaw: number;
  if (s.driveActive && s.drive && s.surface) {
    const spawn = s.surface.spawn;
    const land = findSafeLandingSpot(
      spawn.x,
      spawn.z,
      s.collision,
      CAR_LANDING_RADIUS_M,
      spawn.yaw,
    );
    s.drive.place(land.x, land.z, land.yaw);
    syncDrivenVisual(s);
    yaw = land.yaw;
  } else if (s.walker && s.worldSource) {
    const spawn = s.worldSource.json.spawn;
    s.walker.place(spawn.x, spawn.z, spawn.yaw);
    s.snapToWalker();
    yaw = spawn.yaw;
  } else return;
  s.input.setLook(yaw, s.input.getLook().pitch);
  s.refreshStreaming();
}

export function installImpacts(s: Session): void {
  const overlay = createImpactOverlay();
  const trainView = createTrainImpactView(s.playerCamera.camera);
  s.impacts = createCityImpacts({
    view: overlay,
    onDown: (kind, direction) => {
      s.syncInputBlocked();
      if (!s.driveActive) s.playerCamera.knockDown(kind, direction);
      s.playerCamera.jolt(IMPACT_JOLT_TRAUMA, IMPACT_JOLT_KICK_RAD);
    },
    onTrainHit: travel => {
      const hit = s.driveActive && s.drive ? drivenPose(s.drive) : s.walker?.get();
      if (hit) trainView.start(hit, travel);
    },
    respawn: {
      prepare: () => {
        trainView.stop();
        const spawn = s.driveActive ? s.surface?.spawn : s.worldSource?.json.spawn;
        s.respawnFocus = spawn ? { x: spawn.x, z: spawn.z } : null;
      },
      ready: () =>
        !s.respawnFocus || respawnGroundReady(s.nearProbe, s.respawnFocus.x, s.respawnFocus.z),
      place: () => {
        s.playerCamera.standUp();
        respawn(s);
        s.respawnFocus = null;
      },
    },
    onUp: () => {
      trainView.stop();
      s.respawnFocus = null;
      s.syncInputBlocked();
      s.playerCamera.standUp();
    },
  });
  s.onDispose(() => {
    s.impacts.dispose();
    overlay.dispose();
  });
}

/** Checks this frame's motion; `walkerFrom` is where the walker stood before it. */
export function updateImpacts(
  s: Session,
  dt: number,
  walkerFrom: ImpactPoint | null,
): PedestrianTraffic {
  // Nobody runs over a player who is getting into a car.
  const walker = s.stage ? null : s.walkerOnRoad();
  let car: MovingBody | null = null;
  if (s.driveActive && s.drive) {
    const pose = drivenPose(s.drive);
    car = { from: pose, to: pose, ...drivenSize(s) };
  }
  return s.impacts.update({
    dt,
    active: s.walker !== null && s.walk && s.editor === null,
    walker: walker ? { from: walkerFrom ?? walker, to: walker } : null,
    car,
    traffic: {
      forEachMovingCar(visit) {
        s.traffic?.forEachMovingCar(visit);
        s.destruction?.forEachMovingCar(visit);
      },
    },
    crossings: s.crossings,
  });
}
