// Where the player is, whatever moves them, and jumps to another place in the city.
import type { CameraPose } from '../camera/pose';
import { corridorLanding, inOkhtyrkaMap } from './corridor-navigation';
import { corridorStreets } from './corridor-streets';
import { findSafeLandingSpot, type CityPlace } from '../drive/city-places';
import { ensureCityGround } from './city-ground';
import { syncDrivenVisual } from './driving';
import { CAR_LANDING_RADIUS_M } from './player-impacts';
import type { Session } from './session';
import { leaveSite } from './sites';
import { signedSurveyDistance, surveyPackages } from './survey-catalog';
import { enableSurvey, surveyNear } from './survey-stream';

/** Free space a person needs to appear in, m. */
const WALKER_LANDING_RADIUS_M = 1;
/** Lowest camera height after an exact jump, m. */
const MIN_FLY_Y_M = 60;

export interface CityTarget {
  place?: CityPlace;
  x: number;
  z: number;
  yaw?: number;
  y?: number;
  pitch?: number;
  /** Go exactly there instead of to the nearest safe spot. */
  exactPose?: boolean;
}

export function cityPose(s: Session): CameraPose | null {
  if (s.heliActive && s.helicopter) {
    const { x, y, z, yaw } = s.helicopter.pose();
    return { x, y, z, yaw, pitch: 0 };
  }
  if (s.driveActive && s.drive) {
    const { x, y, z, yaw } = s.drive.pose();
    return { x, y, z, yaw, pitch: 0 };
  }
  if (!s.walk) return s.free.get();
  if (!s.current) return null;
  const { x, y, z, yaw } = s.current;
  return { x, y, z, yaw, pitch: s.input.getLook().pitch };
}

/** Free-flight camera height above the terrain (DEM), metres; null when not flying. */
export function flightAltitude(s: Session): number | null {
  if (s.heliActive && s.helicopter) return s.helicopter.pose().altitude;
  if (s.walk || !s.collision) return null;
  const pose = s.free.get();
  const ground = s.survey?.heightAt(pose.x, pose.z) ?? s.collision.heightAt(pose.x, pose.z);
  return Math.max(0, pose.y - ground);
}

export async function travelTo(s: Session, target: CityTarget): Promise<void> {
  // The editor has a camera of its own: the player and the free camera are not on screen.
  if (s.law?.detained() || s.sinking?.active()) return;
  if (s.editor) {
    s.editor.goTo(target.x, target.z);
    s.refreshStreaming();
    return;
  }
  void corridorStreets.preload(target.x, target.z);
  if (!inOkhtyrkaMap(target.x, target.z)) {
    const landing = target.place ? corridorLanding(target.place) : null;
    const point = landing ?? target;
    const id = landing?.corridor ?? surveyNear(point.x, point.z);
    const pack = id && surveyPackages[id];
    if (id && pack && signedSurveyDistance(pack, point.x, point.z) >= 0) {
      if (s.impacts.kind() || s.friends) return;
      const stream = enableSurvey(s, id);
      const height = await stream.prepare(point.x, point.z);
      if (height === null || s.impacts.kind() || s.law?.detained()) {
        s.economy?.say('Не вдалося підготувати дорогу');
        return;
      }
      const y = s.walk || s.heliActive ? height : (target.y ?? height + MIN_FLY_Y_M);
      target = { ...target, ...point, y, exactPose: true };
    }
  }
  if (!s.collision) await ensureCityGround(s).catch(() => undefined);
  // A knocked-down player cannot jump away through the map.
  if (s.impacts.kind() || s.law?.detained()) return;
  leaveSite(s);
  const { collision } = s;
  if (s.heliActive && s.helicopter) {
    const pose = s.helicopter.pose();
    const land = target.exactPose
      ? { x: target.x, z: target.z, yaw: target.yaw ?? pose.yaw }
      : findSafeLandingSpot(target.x, target.z, collision, CAR_LANDING_RADIUS_M, target.yaw);
    s.helicopter.place(land.x, land.z, land.yaw);
  } else if (s.driveActive && s.drive) {
    const land = target.exactPose
      ? { x: target.x, z: target.z, yaw: target.yaw ?? s.drive.pose().yaw }
      : findSafeLandingSpot(target.x, target.z, collision, CAR_LANDING_RADIUS_M, target.yaw);
    s.drive.place(land.x, land.z, land.yaw);
    syncDrivenVisual(s);
  } else if (!s.walk) {
    if (target.exactPose) {
      s.free.set({
        x: target.x,
        y: Math.max(MIN_FLY_Y_M, target.y ?? 80),
        z: target.z,
        yaw: target.yaw ?? 0,
        pitch: target.pitch ?? -0.38,
      });
    } else {
      const groundY = collision ? collision.walkHeight(target.x, target.z) : 20;
      s.free.set({
        x: target.x,
        y: Math.max(groundY + MIN_FLY_Y_M, 75),
        z: target.z + 65,
        yaw: 0,
        pitch: -0.52,
      });
    }
    s.scene.activeCamera = s.free.camera;
  } else if (s.onFoot() && s.walker) {
    const land = target.exactPose
      ? { x: target.x, z: target.z, yaw: target.yaw ?? s.walker.get().yaw }
      : findSafeLandingSpot(target.x, target.z, collision, WALKER_LANDING_RADIUS_M, target.yaw);
    if (target.exactPose && target.y !== undefined)
      s.walker.teleport(land.x, target.y, land.z, land.yaw);
    else s.walker.place(land.x, land.z, land.yaw);
    s.snapToWalker();
    s.input.setLook(land.yaw, 0);
  }
  s.refreshStreaming();
}
