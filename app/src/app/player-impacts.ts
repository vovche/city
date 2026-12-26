// Road and rail hits on the local player: the knockdown, its camera and the respawn after a train.
import type { Place } from '../camera/thrown-body';
import { createTrainImpactView } from '../camera/train-impact-view';
import { findSafeLandingSpot } from '../drive/city-places';
import { WALKER_RADIUS_M } from '../drive/onfoot';
import { pickRespawnSpot, type Spot } from '../police/respawn-spot';
import { buildCarriagewayIndex } from '../render/carriageway-index';
import { buildSidewalkNetwork } from '../render/pedestrian-network';
import { collectCarriageways, type PedestrianSurface } from '../render/pedestrian-surface';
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

/** A place to wake up after a fight: a pavement away from here and from the police. */
function somewhereElse(s: Session): Spot | null {
  const at = s.walker?.get();
  if (!at || !s.surface || !s.collision) return null;
  const surface = s.surface as PedestrianSurface;
  const onRoad = buildCarriagewayIndex(collectCarriageways(surface));
  return pickRespawnSpot(
    buildSidewalkNetwork(surface).paths,
    at,
    s.law?.state().officers ?? [],
    (x, z) => s.collision!.isClear(x, z, 0.6) && !onRoad(x, z) && s.water?.surfaceAt(x, z) == null,
    Math.random,
  );
}

/** The same car on the driving spawn, or the hero on the foot spawn. */
function respawn(s: Session, there: Spot | null): void {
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
    const spawn = there ?? s.worldSource.json.spawn;
    s.walker.place(spawn.x, spawn.z, spawn.yaw);
    s.snapToWalker();
    yaw = spawn.yaw;
  } else return;
  s.input.setLook(yaw, s.input.getLook().pitch);
  s.refreshStreaming();
}

/** The walker gets up where the clip of the fall has ended, unless something solid is there. */
function walkTo(s: Session, risen: Place | null): void {
  const from = s.walker?.get();
  if (!risen || !from || !s.walker) return;
  if (s.collision?.isClear(risen.x, risen.z, WALKER_RADIUS_M)) {
    s.walker.place(risen.x, risen.z, s.input.getLook().yaw);
    s.snapToWalker();
    s.playerCamera.settleFrom(risen, s.walker.get());
  } else s.playerCamera.settleFrom({ ...risen, x: from.x, z: from.z }, from);
}

export function installImpacts(s: Session): void {
  const overlay = createImpactOverlay();
  const trainView = createTrainImpactView(s.playerCamera.camera);
  /** Where the knocked-out player wakes up; null = the usual spawn. */
  let there: Spot | null = null;
  s.impacts = createCityImpacts({
    view: overlay,
    onDown: (kind, direction) => {
      s.syncInputBlocked();
      if (!s.driveActive) s.playerCamera.knockDown(kind, direction);
      if (kind === 'beaten' || kind === 'drowned') {
        s.playerCamera.borrow('third');
        s.pedestrians?.calm();
        s.law?.forget();
      }
      s.playerCamera.jolt(IMPACT_JOLT_TRAUMA, IMPACT_JOLT_KICK_RAD);
    },
    onTrainHit: travel => {
      const hit = s.driveActive && s.drive ? drivenPose(s.drive) : s.walker?.get();
      if (hit) trainView.start(hit, travel);
    },
    respawn: {
      prepare: kind => {
        trainView.stop();
        there = kind === 'train' ? null : somewhereElse(s);
        const usual = s.driveActive ? s.surface?.spawn : s.worldSource?.json.spawn;
        const spawn = there ?? usual;
        s.respawnFocus = spawn ? { x: spawn.x, z: spawn.z } : null;
      },
      ready: () =>
        !s.respawnFocus || respawnGroundReady(s.nearProbe, s.respawnFocus.x, s.respawnFocus.z),
      place: () => {
        s.playerCamera.standUp();
        s.playerCamera.borrow(null);
        s.playerCamera.setHidden(false);
        respawn(s, there);
        s.respawnFocus = null;
      },
    },
    onUp: () => {
      trainView.stop();
      s.playerCamera.borrow(null);
      s.respawnFocus = null;
      s.syncInputBlocked();
      const risen = s.driveActive ? null : s.playerCamera.risenAt();
      s.playerCamera.standUp();
      walkTo(s, risen);
      s.playerCamera.setHidden(false);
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
