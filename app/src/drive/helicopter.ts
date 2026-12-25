// The parked sightseeing helicopter: its model on the pad, boarding state, flight step, chase
// camera and the board/exit hint. Flight physics lives in helicopter-flight.ts.
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { PlayerInput } from '../game/state';
import { mountHud, unmountHud } from '../ui/hud-regions';
import type { HelicopterCollider, HelicopterFlightState } from './helicopter-flight';
import { helicopterInput, isHelicopterLanded, stepHelicopterFlight } from './helicopter-flight';
import { createHelicopterModel, type HelicopterModel } from './helicopter-model';
import { HELIPAD } from './helicopter-site';
import { groundShades } from '../render/light/page-light-state';

const BEHIND_M = 14;
const ABOVE_M = 6;
const AIM_AHEAD_M = 4;
const AIM_UP_M = 1.6;
const CAMERA_GROUND_CLEARANCE_M = 2;
const FOLLOW_PER_S = 4.5;
const MAX_IDLE_ROTOR_RAD_S = 0.35;
const MAX_ACTIVE_ROTOR_RAD_S = 22;
const ROTOR_SPOOL_PER_S = 4;
const SHADE_SIZE = { width: 2.4, length: 7.5, height: 2.6 } as const;

export interface HelicopterPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  /** Height of the skids above the ground, m. */
  altitude: number;
  grounded: boolean;
}

export interface Helicopter {
  readonly root: HelicopterModel['root'];
  readonly site: { x: number; z: number; yaw: number };
  readonly active: boolean;
  board(): void;
  leave(): void;
  landed(): boolean;
  update(dt: number, input: PlayerInput | null): void;
  applyCamera(camera: TargetCamera, dt: number): void;
  pose(): HelicopterPose;
  place(x: number, z: number, yaw: number): void;
  dispose(): void;
}

export interface HelicopterOptions {
  groundAt: (x: number, z: number) => number;
  collider?: HelicopterCollider;
}

export function createHelicopter(scene: Scene, options: HelicopterOptions): Helicopter {
  const model = createHelicopterModel(scene);
  const { groundAt, collider } = options;
  const state: HelicopterFlightState = {
    x: HELIPAD.x,
    y: groundAt(HELIPAD.x, HELIPAD.z),
    z: HELIPAD.z,
    yaw: HELIPAD.yaw,
    speed: 0,
    vy: 0,
    grounded: true,
  };
  let inside = false;
  let rotorAngle = 0;
  let rotorSpeed = 0;
  let shadeLinked = false;
  let camX = 0;
  let camY = 0;
  let camZ = 0;
  let camReady = false;

  const hint = document.createElement('div');
  hint.id = 'bell-heli-hint';
  hint.className = 'bell-chip';
  hint.textContent =
    'W/S — вперед і назад · A/D — поворот · Пробіл — вгору · Shift — вниз · G — вийти';
  hint.style.display = 'none';
  mountHud(hint, 'bottom');

  const syncRoot = (): void => {
    model.root.position.set(state.x, state.y, state.z);
    model.root.rotation.y = state.yaw;
  };
  model.pad.position.set(HELIPAD.x, groundAt(HELIPAD.x, HELIPAD.z) + 0.025, HELIPAD.z);
  model.pad.rotation.y = HELIPAD.yaw;
  syncRoot();

  const linkShade = (): void => {
    if (shadeLinked) return;
    const shades = groundShades(scene);
    if (!shades) return;
    shades.follow(model.body, SHADE_SIZE);
    shadeLinked = true;
  };

  const resetCamera = (): void => {
    camReady = false;
    camX = state.x + Math.sin(state.yaw) * BEHIND_M;
    camZ = state.z + Math.cos(state.yaw) * BEHIND_M;
    camY = state.y + ABOVE_M;
  };

  return {
    root: model.root,
    site: HELIPAD,
    get active() {
      return inside;
    },
    board() {
      inside = true;
      state.speed = 0;
      state.vy = 0;
      hint.style.display = '';
      resetCamera();
    },
    leave() {
      inside = false;
      state.speed = 0;
      state.vy = 0;
      hint.style.display = 'none';
    },
    landed() {
      return isHelicopterLanded(state, groundAt(state.x, state.z));
    },
    update(dt, input) {
      const step = Math.max(0, Math.min(dt, 0.1));
      if (inside && input) {
        stepHelicopterFlight(state, helicopterInput(input), step, groundAt, collider);
      }
      const targetRotor = inside ? MAX_ACTIVE_ROTOR_RAD_S : 0;
      rotorSpeed += (targetRotor - rotorSpeed) * Math.min(1, step * ROTOR_SPOOL_PER_S);
      if (!inside && rotorSpeed < MAX_IDLE_ROTOR_RAD_S) rotorSpeed = MAX_IDLE_ROTOR_RAD_S;
      rotorAngle += rotorSpeed * step;
      model.mainRotor.rotation.y = rotorAngle;
      model.tailRotor.rotation.x = rotorAngle * 1.7;
      syncRoot();
      linkShade();
    },
    applyCamera(camera, dt) {
      if (!inside) return;
      const step = Math.max(0, Math.min(dt, 0.1));
      const fx = -Math.sin(state.yaw);
      const fz = -Math.cos(state.yaw);
      const wantX = state.x - fx * BEHIND_M;
      const wantZ = state.z - fz * BEHIND_M;
      const wantY = Math.max(state.y + ABOVE_M, groundAt(wantX, wantZ) + CAMERA_GROUND_CLEARANCE_M);
      const k = camReady ? 1 - Math.exp(-step * FOLLOW_PER_S) : 1;
      camX += (wantX - camX) * k;
      camY += (wantY - camY) * k;
      camZ += (wantZ - camZ) * k;
      camReady = true;
      camera.position.set(camX, camY, camZ);
      camera.setTarget(
        new Vector3(state.x + fx * AIM_AHEAD_M, state.y + AIM_UP_M, state.z + fz * AIM_AHEAD_M),
      );
    },
    pose() {
      const groundY = groundAt(state.x, state.z);
      return {
        x: state.x,
        y: state.y,
        z: state.z,
        yaw: state.yaw,
        speed: state.speed,
        altitude: Math.max(0, state.y - groundY),
        grounded: state.grounded,
      };
    },
    place(x, z, yaw) {
      state.x = x;
      state.z = z;
      state.yaw = yaw;
      state.y = groundAt(x, z);
      state.speed = 0;
      state.vy = 0;
      state.grounded = true;
      syncRoot();
      resetCamera();
    },
    dispose() {
      hint.style.display = 'none';
      unmountHud(hint);
      model.dispose();
    },
  };
}
