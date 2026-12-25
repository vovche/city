// Where the player is, whatever moves them, and jumps to another place in the city.
import type { CameraPose } from '../camera/pose';
import { findSafeLandingSpot } from '../drive/city-places';
import { ensureCityGround } from './city-ground';
import { syncDrivenVisual } from './driving';
import { CAR_LANDING_RADIUS_M } from './player-impacts';
import type { Session } from './session';

/** Free space a person needs to appear in, m. */
const WALKER_LANDING_RADIUS_M = 1;
/** Lowest camera height after an exact jump, m. */
const MIN_FLY_Y_M = 60;

export interface CityTarget {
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
  return Math.max(0, pose.y - s.collision.heightAt(pose.x, pose.z));
}

export async function travelTo(s: Session, target: CityTarget): Promise<void> {
  // The editor has a camera of its own: the player and the free camera are not on screen.
  if (s.editor) {
    s.editor.goTo(target.x, target.z);
    s.refreshStreaming();
    return;
  }
  if (!s.collision) await ensureCityGround(s).catch(() => undefined);
  // A knocked-down player cannot jump away through the map.
  if (s.impacts.kind()) return;
  if (s.schoolActive && s.school?.walker) {
    const state = s.school.walker.get();
    s.schoolActive = false;
    s.walker?.place(state.x, state.z, state.yaw);
    s.snapToWalker();
  }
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
