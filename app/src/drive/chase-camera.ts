// The camera behind the driven car. In a drift it swings part of the way towards the travel, so the
// player sees the side of the car and the road it is really sliding along.
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

import type { Cockpit } from './cockpit';
import type { CameraPath } from './camera-path';
import { clearView } from './chase-clearance';
import { followShare } from '../game/motion';

const CLOSE_M = 6.25;
const CLOSE_HEIGHT_M = 2.69;
const WIDE_M = 9.2;
const WIDE_HEIGHT_M = 3.5;
const ORBIT_M = 4.65;
const ORBIT_HEIGHT_M = 1.52;
const THREE_QUARTER_RAD = -0.76;
const MIN_HEIGHT_M = 0.48;
const MAX_HEIGHT_M = 5.5;
const INSPECT_RAD_PER_PX = 0.009;
const INSPECT_M_PER_PX = 0.009;
const SEDAN_LENGTH_M = 4.67;
const SEDAN_HEIGHT_M = 1.46;
/** Keep the rear bumper clear of the HUD as the eye rises on taller vehicles. */
const PULLBACK_PER_HEIGHT_M = 1.5;
const SPEED_PULLBACK_M = 1.65;
/** The rear wheels project around 85% of the way down the close view.
 * Reserve extra room on portrait phones as their pedals reach into that view.
 * Taller bodies need more distance to move their bumper by the same fraction. */
const CLEAR_BOTTOM = 0.15;
const PULLBACK_PER_VIEW_M = 16;
const PULLBACK_PER_VIEW_PER_HEIGHT = 7;
export type CarView = 'close' | 'orbit' | 'wide' | 'cockpit';
/** Lift the view at road speed so the roof leaves more of the next junction visible. */
const ROAD_LIFT_M = 0.85;
const ROAD_SPEED_MPS = 23;
const GROUND_CLEARANCE_M = 0.8;
const AIM_AHEAD_M = 4;
/** Give the straight-down camera a heading even when trapped next to a wall. */
const AIM_MIN_M = 0.06;
const AIM_UP_M = 1.1;
const FOLLOW_PER_S = 6.5;
/** Share of the body angle the view turns by in a drift, and how fast it gets there. */
const DRIFT_VIEW_SHARE = 0.6;
const DRIFT_VIEW_PER_S = 4;
/** The way from the car to the camera is tested for houses in steps, each a circle, m. */
const SIGHT_STEP_M = 0.8;
const SIGHT_HEIGHT_M = 0.9;
/** How far to lift a short camera boom in order to keep the roof inside the frame. */
const LIFT_PER_LOST_M = 1.04;
const MIN_CLEAR_RADIUS_M = 3.75;
const SIGHT_RADIUS_M = 0.5;
/** The camera leaves the car again at this speed when the house is behind it, m/s. */
const EASE_BACK_MPS = 7;

export interface ChaseState {
  view: CarView;
  orbit: number;
  height: number;
}

export interface ChaseCamera {
  snapshot(): ChaseState;
  restore(state: ChaseState): void;
  readonly view: CarView;
  cycle(): void;
  look(dx: number, dy: number): void;
  fit(
    size: { length: number; height: number; width?: number },
    cockpit?: Cockpit,
    bottomInset?: () => number,
  ): void;
  leave(): void;
  /** `drift` is the angle from the nose to the travel, rad, + = to the right; 0 while gripping. */
  apply(
    camera: TargetCamera,
    dt: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    drift: number,
    speedMps?: number,
    throttle?: number,
  ): void;
  /** The next frame starts behind the car instead of gliding there. */
  reset(): void;
}

/**
 * `inHouse` tells whether a circle touches a building: the camera never goes into one, it comes
 * closer and rises above the roof if there is too little space.
 */
export function createChaseCamera(
  heightAt: (x: number, z: number) => number,
  inHouse?: (x: number, z: number, radius: number) => boolean,
  path?: CameraPath,
): ChaseCamera {
  let view: CarView = 'close';
  let cockpit: Cockpit | undefined;
  const select = (next: CarView) => {
    view = next === 'cockpit' && !cockpit ? 'close' : next;
    cockpit?.select(view === 'cockpit');
    if (view === 'cockpit') ready = false;
  };
  let orbit = THREE_QUARTER_RAD;
  let height = ORBIT_HEIGHT_M;
  let inset: (() => number) | undefined;
  let width = 1.86;
  let extraLength = 0;
  let extraHeight = 0;
  let radius = 0;
  let elevation = 0;
  let angle = 0;
  let inspect = 0;
  let turn = 0;
  let ready = false;
  /** How far from the car the camera may be, m. */
  let reach = Infinity;
  /** Free way from the car towards the camera, m; Infinity without a house. */
  const freeWay = (x: number, z: number, dx: number, dz: number, length: number): number => {
    if (inHouse)
      for (let at = SIGHT_STEP_M; at < length + SIGHT_STEP_M; at += SIGHT_STEP_M) {
        const to = Math.min(at, length);
        if (inHouse(x + dx * to, z + dz * to, SIGHT_RADIUS_M)) {
          // Refine the moving edge to 2.5 cm so it doesn't shake the camera.
          let low = at - SIGHT_STEP_M,
            high = to;
          for (let i = 0; i < 5; i++) {
            const mid = (low + high) * 0.5;
            if (inHouse(x + dx * mid, z + dz * mid, SIGHT_RADIUS_M)) high = mid;
            else low = mid;
          }
          return low;
        }
      }
    return Infinity;
  };
  const aim = new Vector3();

  return {
    snapshot: () => ({ view, orbit, height }),
    restore(state) {
      select(state.view);
      orbit = state.orbit;
      height = Math.min(MAX_HEIGHT_M, Math.max(MIN_HEIGHT_M, state.height));
      ready = false;
    },
    get view() {
      return view;
    },
    cycle() {
      select(
        view === 'close'
          ? 'orbit'
          : view === 'orbit'
            ? 'wide'
            : view === 'wide'
              ? 'cockpit'
              : 'close',
      );
      orbit = THREE_QUARTER_RAD;
      height = ORBIT_HEIGHT_M;
    },
    look(dx, dy) {
      if (view === 'cockpit') cockpit?.look(dx, dy);
      if (view !== 'orbit') return;
      orbit -= dx * INSPECT_RAD_PER_PX;
      height = Math.min(MAX_HEIGHT_M, Math.max(MIN_HEIGHT_M, height + dy * INSPECT_M_PER_PX));
    },
    leave() {
      cockpit?.select(false);
      cockpit = undefined;
      inset = undefined;
    },
    fit(size, next, bottomInset) {
      inset = bottomInset;
      cockpit?.select(false);
      cockpit = next;
      select(view);
      width = size.width ?? 1.86;
      extraLength = Math.max(0, size.length - SEDAN_LENGTH_M);
      extraHeight = Math.max(0, size.height - SEDAN_HEIGHT_M);
    },
    apply(camera, dt, x, y, z, yaw, drift, speedMps = 0, throttle = 0) {
      if (view === 'cockpit' && cockpit) {
        cockpit.apply(camera, dt, speedMps, throttle);
        return;
      }
      const wantTurn = -drift * DRIFT_VIEW_SHARE;
      turn = ready ? turn + (wantTurn - turn) * (1 - Math.exp(-dt * DRIFT_VIEW_PER_S)) : 0;
      const speed = Math.min(1, Math.max(0, speedMps / ROAD_SPEED_MPS));
      const k = ready ? followShare(FOLLOW_PER_S, dt) : 1;
      const looking = view === 'orbit';
      const wide = view === 'wide';
      // Fit the whole broadside even in portrait. The same vertical field of view is
      // used on foot and in the car, so a change of seat never changes the lens.
      let distance =
        (wide ? WIDE_M : CLOSE_M + speed * SPEED_PULLBACK_M) +
        extraLength * 0.5 +
        extraHeight * PULLBACK_PER_HEIGHT_M;
      const reserved = looking ? 0 : (inset?.() ?? 0);
      if (reserved > 0) {
        const covered = Math.max(0, reserved - CLEAR_BOTTOM);
        distance += covered * (PULLBACK_PER_VIEW_M + PULLBACK_PER_VIEW_PER_HEIGHT * extraHeight);
      }
      if (looking) {
        const aspect = camera.getEngine().getAspectRatio(camera);
        const halfWidth = 0.5 * (SEDAN_LENGTH_M + extraLength);
        distance = Math.max(
          ORBIT_M + extraLength,
          halfWidth / (0.8 * aspect * Math.tan(camera.fov / 2)),
        );
      }
      const up = looking ? height : (wide ? WIDE_HEIGHT_M : CLOSE_HEIGHT_M) + ROAD_LIFT_M * speed;
      inspect += (Number(looking) - inspect) * k;
      radius += (distance - radius) * k;
      elevation += (up + extraHeight - elevation) * k;
      // Interpolate a polar angle, never a chord through the cabin. Take the short
      // way back to the road even after several complete turns around the car.
      const target = yaw + turn + (looking ? orbit : 0);
      const delta = target - angle;
      angle += Math.atan2(Math.sin(delta), Math.cos(delta)) * k;
      const dx = Math.sin(angle),
        dz = Math.cos(angle);
      const length = radius;
      const wall = Math.max(freeWay(x, z, dx, dz, length), 0);
      const free = path
        ? path(
            x,
            y + SIGHT_HEIGHT_M + extraHeight / 2,
            z,
            dx,
            dz,
            Math.min(wall, length),
            y + elevation,
            dt,
          )
        : wall;
      reach = ready ? Math.min(free, Math.min(reach, length) + EASE_BACK_MPS * dt) : free;
      ready = true;
      const back = Math.min(length, reach);
      const cx = x + dx * back,
        cz = z + dz * back;
      const lost = Math.max(0, MIN_CLEAR_RADIUS_M + extraLength * 0.5 - back);
      const lift = lost > 0 ? SIGHT_HEIGHT_M + extraHeight + lost * LIFT_PER_LOST_M : 0;
      let upM = Math.max(elevation, lift, heightAt(cx, cz) + GROUND_CLEARANCE_M - y);
      // Looking four metres ahead from directly above the roof loses the car below the frame.
      const behind = back - (SEDAN_LENGTH_M + extraLength) / 2;
      const road = Math.min(1, Math.max(0, behind / (CLOSE_M - SEDAN_LENGTH_M / 2)));
      let ahead = Math.max(AIM_MIN_M - back, AIM_AHEAD_M * (1 - inspect) * road);
      const aimY = AIM_UP_M + extraHeight * 0.52 - inspect * 0.36;
      if (!looking && back < length && camera.fov > 0) {
        const aspect = camera.getEngine().getAspectRatio(camera);
        const frame = clearView(
          back,
          upM,
          ahead,
          aimY,
          (SEDAN_LENGTH_M + extraLength) / 2,
          width,
          SEDAN_HEIGHT_M + extraHeight,
          camera.fov,
          aspect,
          reserved,
        );
        upM = frame.up;
        ahead = frame.ahead;
      }
      camera.position.set(cx, y + upM, cz);
      aim.set(x - dx * ahead, y + aimY, z - dz * ahead);
      camera.setTarget(aim);
    },
    reset() {
      ready = false;
    },
  };
}
