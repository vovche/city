// RTS camera of the city editor: altitude above ground is the main axis (B0b). The tilt follows
// `tiltForAltitude` plus a manual offset, wheel zoom changes the altitude, and a bookmark fade
// animates it over ~0.4 s. A clearance solver keeps the camera at least 5 m above the terrain and
// buildings under it. The keyboard state is read by the editor; this module only moves the camera.
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
// Register scene.createPickingRay even when the editor runs without the player camera.
import '@babylonjs/core/Culling/ray';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { groundHit } from './geometry';
import {
  ALTITUDE_MAX_M,
  ALTITUDE_MIN_M,
  BOOKMARK_FADE_S,
  START_ALTITUDE_M,
  TARGET_LIFT_M,
  TILT_MAX_RAD,
  TILT_MIN_RAD,
  clampAltitude,
  clampTilt,
  easedAltitude,
  resolveAltitude,
  tiltForAltitude,
  zoomedAltitude,
} from './city-camera';

export {
  ALTITUDE_MAX_M,
  ALTITUDE_MIN_M,
  BOOKMARK_FADE_S,
  START_ALTITUDE_M,
  TILT_MAX_RAD,
  TILT_MIN_RAD,
};

const FOV_RAD = (55 * Math.PI) / 180;
/** Pan speed per second as a fraction of the orbit distance. */
const PAN_PER_SECOND = 1.1;
const ROTATE_RAD_PER_SECOND = 1.1;
/** Vertical drag of the full viewport height swings the manual tilt offset over 2.5 ranges. */
const TILT_RAD_PER_PX = ((TILT_MAX_RAD - TILT_MIN_RAD) * 2.5) / 720;
const ROTATE_RAD_PER_PX = (Math.PI * 2) / 1400;
const GROUND_LIFT_M = TARGET_LIFT_M;

export interface RtsState {
  /** camera-relative axes, -1..1; `turn` is radians per second */
  panX: number;
  panZ: number;
  turn: number;
}

export interface RtsCamera {
  camera: FreeCamera;
  /** Ground point the camera orbits, world metres. */
  target: Vector3;
  /** yaw of the camera around the target, radians */
  alpha: number;
  /** tilt from vertical, radians (automatic curve + manual offset) */
  beta: number;
  /** distance to the target, metres */
  radius: number;
  /** effective camera height above the ground under the target, metres */
  altitude: number;
  /** Height of the ground under a point; the target follows the terrain. */
  setHeightAt(heightAt: (x: number, z: number) => number): void;
  /** Highest terrain/building top under a point (for the 5 m clearance bound). */
  setTopAt(topAt: (x: number, z: number) => number): void;
  focus(x: number, z: number, altitudeM?: number): void;
  setAltitude(altitudeM: number): void;
  /** Smoothly moves to an altitude; duration 0 jumps at once. */
  goAltitude(altitudeM: number, durationS?: number): void;
  update(dt: number, input: RtsState): void;
  /** Middle- or right-drag in pixels. */
  dragPan(dxPx: number, dyPx: number): void;
  /** Horizontal drag turns the camera, vertical drag offsets the automatic tilt curve. */
  dragTilt(dxPx: number, dyPx: number): void;
  zoom(notches: number, clientX?: number, clientY?: number): void;
  /** The ground point under a viewport pixel, or null when the ray misses the ground. */
  groundPoint(clientX: number, clientY: number): { x: number; z: number } | null;
  dispose(): void;
}

interface Transition {
  from: number;
  to: number;
  elapsed: number;
  duration: number;
}

export function createRtsCamera(scene: Scene, canvas: HTMLCanvasElement): RtsCamera {
  // A bare FreeCamera without inputs: the position and the target are set here every frame.
  const camera = new FreeCamera('edit-rts', Vector3.Zero(), scene);
  camera.inputs.clear();
  camera.fov = FOV_RAD;
  camera.minZ = 0.5;
  camera.maxZ = 20000;
  camera.upVector = new Vector3(0, 1, 0);

  const state = {
    target: new Vector3(0, 0, 0),
    alpha: 0,
    beta: tiltForAltitude(START_ALTITUDE_M),
    radius: 1,
    altitude: START_ALTITUDE_M,
    requestedAltitude: START_ALTITUDE_M,
    tiltOffset: 0,
    transition: null as Transition | null,
    heightAt: (_x: number, _z: number): number => 0,
    topAt: (x: number, z: number): number => state.heightAt(x, z),
  };

  const place = (): void => {
    const base = state.heightAt(state.target.x, state.target.z);
    state.target.y = base + GROUND_LIFT_M;
    const requested = state.transition
      ? easedAltitude(
          state.transition.from,
          state.transition.to,
          state.transition.elapsed,
          state.transition.duration,
        )
      : state.requestedAltitude;
    const altitude = resolveAltitude({
      requestedM: requested,
      targetX: state.target.x,
      targetZ: state.target.z,
      targetGroundM: base,
      alpha: state.alpha,
      tiltOffset: state.tiltOffset,
      topAt: state.topAt,
    });
    const beta = clampTilt(tiltForAltitude(altitude) + state.tiltOffset);
    const radius = Math.max(1e-3, (altitude - GROUND_LIFT_M) / Math.max(0.05, Math.cos(beta)));
    state.altitude = altitude;
    state.beta = beta;
    state.radius = radius;
    const horizontal = Math.sin(beta) * radius;
    camera.position.set(
      state.target.x + Math.cos(state.alpha) * horizontal,
      state.target.y + Math.cos(beta) * radius,
      state.target.z + Math.sin(state.alpha) * horizontal,
    );
    camera.setTarget(state.target);
  };

  /** Shifts the target over the ground, metres. */
  const pan = (mx: number, mz: number): void => {
    state.target.x += mx;
    state.target.z += mz;
    place();
  };

  const advanceTransition = (step: number): void => {
    const transition = state.transition;
    if (!transition) return;
    transition.elapsed += step;
    if (transition.elapsed >= transition.duration) {
      state.requestedAltitude = transition.to;
      state.transition = null;
    }
  };

  const rts: RtsCamera = {
    camera,
    get target() {
      return state.target;
    },
    get alpha() {
      return state.alpha;
    },
    get beta() {
      return state.beta;
    },
    get radius() {
      return state.radius;
    },
    get altitude() {
      return state.altitude;
    },
    setHeightAt(heightAt) {
      state.heightAt = heightAt;
      place();
    },
    setTopAt(topAt) {
      state.topAt = topAt;
      place();
    },
    focus(x, z, altitudeM) {
      state.target.x = x;
      state.target.z = z;
      if (altitudeM !== undefined) {
        state.transition = null;
        state.requestedAltitude = clampAltitude(altitudeM);
      }
      place();
    },
    setAltitude(altitudeM) {
      state.transition = null;
      state.requestedAltitude = clampAltitude(altitudeM);
      place();
    },
    goAltitude(altitudeM, durationS = BOOKMARK_FADE_S) {
      const to = clampAltitude(altitudeM);
      if (durationS <= 0) {
        state.transition = null;
        state.requestedAltitude = to;
        place();
        return;
      }
      state.requestedAltitude = to;
      state.transition = { from: state.altitude, to, elapsed: 0, duration: durationS };
      place();
    },
    update(dt, input) {
      const step = Math.min(dt, 0.1);
      advanceTransition(step);
      state.alpha += input.turn * ROTATE_RAD_PER_SECOND * step;
      // Screen-up is the direction from the camera to the target; right = forward × up.
      const forwardX = -Math.cos(state.alpha);
      const forwardZ = -Math.sin(state.alpha);
      const speed = state.radius * PAN_PER_SECOND * step;
      pan(
        (forwardX * -input.panZ + -forwardZ * input.panX) * speed,
        (forwardZ * -input.panZ + forwardX * input.panX) * speed,
      );
    },
    dragPan(dxPx, dyPx) {
      // The view spans 2·tan(fov/2)·distance over the viewport height; the tilt foreshortens
      // the ground along the screen-up axis.
      const height = Math.max(1, scene.getEngine().getRenderHeight());
      const metresPerPx = (2 * Math.tan(FOV_RAD / 2) * state.radius) / height;
      const metresY = (-dyPx * metresPerPx) / Math.max(0.2, Math.sin(state.beta));
      const forwardX = -Math.cos(state.alpha);
      const forwardZ = -Math.sin(state.alpha);
      pan(
        -forwardZ * dxPx * metresPerPx + forwardX * metresY,
        forwardX * dxPx * metresPerPx + forwardZ * metresY,
      );
    },
    dragTilt(dxPx, dyPx) {
      state.alpha -= dxPx * ROTATE_RAD_PER_PX;
      const curve = tiltForAltitude(state.altitude);
      state.tiltOffset = clamp(
        state.tiltOffset + dyPx * TILT_RAD_PER_PX,
        TILT_MIN_RAD - curve,
        TILT_MAX_RAD - curve,
      );
      place();
    },
    zoom(notches, clientX, clientY) {
      if (!Number.isFinite(notches) || notches === 0) return;
      const beforeRadius = state.radius;
      const oldX = state.target.x;
      const oldZ = state.target.z;
      const anchor =
        clientX === undefined || clientY === undefined ? null : rts.groundPoint(clientX, clientY);
      state.transition = null;
      state.requestedAltitude = zoomedAltitude(state.altitude, notches);
      place();
      // Zoom towards the cursor: the ground point under it stays put.
      if (anchor) {
        const k = state.radius / Math.max(beforeRadius, 1e-6);
        state.target.x = anchor.x + (oldX - anchor.x) * k;
        state.target.z = anchor.z + (oldZ - anchor.z) * k;
        place();
      }
    },
    groundPoint(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      // createPickingRay takes canvas pixels, not normalised device coordinates.
      const ray = scene.createPickingRay(
        clientX - rect.left,
        clientY - rect.top,
        Matrix.Identity(),
        camera,
      );
      const hit = groundHit(
        {
          origin: [ray.origin.x, ray.origin.y, ray.origin.z],
          dir: [ray.direction.x, ray.direction.y, ray.direction.z],
        },
        state.heightAt,
      );
      return hit ? { x: hit[0], z: hit[1] } : null;
    },
    dispose() {
      camera.dispose();
    },
  };
  return rts;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
