// The parked sightseeing helicopter: its model on the pad, boarding state, flight step, crash and
// return to the pad, chase camera and the hints. Flight physics lives in helicopter-flight.ts, what
// it lands on in helicopter-obstacles.ts.
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { CrashEffectsOptions } from '../destruction/crash-effects';
import type { PlayerInput } from '../game/state';
import { groundShades } from '../render/light/page-light-state';
import { mountHud, unmountHud } from '../ui/hud-regions';
import type { HelicopterFlightState } from './helicopter-flight';
import { helicopterInput, isHelicopterLanded, stepHelicopterFlight } from './helicopter-flight';
import { createHelicopterModel, type HelicopterModel } from './helicopter-model';
import type { HelicopterWorld, SurfaceKind } from './helicopter-obstacles';
import { createHelicopterRotors } from './helicopter-rotors';
import { HELIPAD } from './helicopter-site';
import { createHelicopterWreck } from './helicopter-wreck';

const BEHIND_M = 14;
const ABOVE_M = 6;
const AIM_AHEAD_M = 4;
const AIM_UP_M = 1.6;
const CAMERA_GROUND_CLEARANCE_M = 2;
const FOLLOW_PER_S = 4.5;
const SHAKE_M = 0.7;
const SHAKE_DECAY_PER_S = 1.6;
const NOTICE_S = 4;
const SHADE_SIZE = { width: 2.2, length: 5.5, height: 2.4 } as const;

export interface HelicopterPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  /** Height of the skids above the ground, m. */
  altitude: number;
  grounded: boolean;
  /** What is under the skids: only the ground and a bridge deck are places to get out. */
  on: SurfaceKind;
}

export interface Helicopter {
  readonly root: HelicopterModel['root'];
  readonly site: { x: number; z: number; yaw: number };
  /** What it lands on; the walker on a roof reads the same. */
  readonly world: HelicopterWorld;
  readonly active: boolean;
  /** Broken and on the way back to the pad. */
  readonly wrecked: boolean;
  board(): void;
  leave(): void;
  landed(): boolean;
  /** Shows a short message to the player. */
  notice(text: string): void;
  /** True once after a crash is over and the helicopter stands on its pad again. */
  takeRespawn(): boolean;
  update(dt: number, input: PlayerInput | null): void;
  applyCamera(camera: TargetCamera, dt: number): void;
  pose(): HelicopterPose;
  /** `altitude` above the ground leaves it flying, for tests and scripted runs. */
  place(x: number, z: number, yaw: number, altitude?: number): void;
  dispose(): void;
}

export interface HelicopterOptions {
  world: HelicopterWorld;
  effects: Omit<CrashEffectsOptions, 'jolt'>;
}

export function createHelicopter(scene: Scene, options: HelicopterOptions): Helicopter {
  const model = createHelicopterModel(scene);
  const rotors = createHelicopterRotors(model);
  const { world } = options;
  let shake = 0;
  const wreck = createHelicopterWreck(scene, model, {
    ...options.effects,
    jolt: trauma => (shake = Math.max(shake, trauma)),
  });
  const state: HelicopterFlightState = {
    x: HELIPAD.x,
    y: world.groundAt(HELIPAD.x, HELIPAD.z),
    z: HELIPAD.z,
    yaw: HELIPAD.yaw,
    speed: 0,
    vy: 0,
    grounded: true,
    on: 'ground',
  };
  let inside = false;
  let respawned = false;
  let noticeFor = 0;
  let shadeLinked = false;
  const cam = { x: 0, y: 0, z: 0, ready: false };

  const hud = (id: string, className: string, text: string): HTMLDivElement => {
    const element = document.createElement('div');
    element.id = id;
    element.className = className;
    element.textContent = text;
    element.style.display = 'none';
    mountHud(element, 'bottom');
    return element;
  };
  const hint = hud(
    'bell-heli-hint',
    'bell-chip',
    'W/S — вперед і назад · A/D — поворот · Пробіл — вгору · Shift — вниз · G — вийти',
  );
  const message = hud('bell-heli-notice', 'bell-heli-notice', '');

  const syncRoot = (): void => {
    model.root.position.set(state.x, state.y, state.z);
    model.root.rotation.y = state.yaw;
  };
  model.pad.position.set(HELIPAD.x, world.groundAt(HELIPAD.x, HELIPAD.z) + 0.025, HELIPAD.z);
  model.pad.rotation.y = HELIPAD.yaw;
  syncRoot();

  const notice = (text: string): void => {
    message.textContent = text;
    message.style.display = '';
    noticeFor = NOTICE_S;
  };

  /** The dark patch belongs to a helicopter that stands on the ground, never to a flying one. */
  const linkShade = (): void => {
    model.shadeAnchor.setEnabled(state.grounded && state.on === 'ground' && !wreck.active);
    if (shadeLinked) return;
    const shades = groundShades(scene);
    if (!shades) return;
    shades.follow(model.shadeAnchor, SHADE_SIZE);
    shadeLinked = true;
  };

  const resetCamera = (): void => {
    cam.ready = false;
  };

  const place = (x: number, z: number, yaw: number, altitude = 0): void => {
    wreck.repair();
    state.x = x;
    state.z = z;
    state.yaw = yaw;
    state.y = world.groundAt(x, z) + altitude;
    state.speed = 0;
    state.vy = 0;
    state.grounded = altitude <= 0;
    state.on = 'ground';
    syncRoot();
    resetCamera();
  };

  const floorY = (): number => world.floorAt(state.x, state.z, state.yaw, state.y).height;

  return {
    root: model.root,
    site: HELIPAD,
    world,
    get active() {
      return inside;
    },
    get wrecked() {
      return wreck.active;
    },
    board() {
      inside = true;
      state.speed = 0;
      state.vy = 0;
      hint.style.display = '';
      model.pilot.setEnabled(true);
      resetCamera();
    },
    leave() {
      inside = false;
      state.speed = 0;
      state.vy = 0;
      hint.style.display = 'none';
      model.pilot.setEnabled(false);
    },
    landed() {
      return !wreck.active && isHelicopterLanded(state, floorY());
    },
    notice,
    takeRespawn() {
      const due = respawned;
      respawned = false;
      return due;
    },
    update(dt, input) {
      const step = Math.max(0, Math.min(dt, 0.1));
      if (wreck.active) {
        if (wreck.update(step, state, world)) {
          place(HELIPAD.x, HELIPAD.z, HELIPAD.yaw);
          respawned = true;
        }
      } else {
        wreck.update(step, state, world);
        if (inside && input) {
          const hit = stepHelicopterFlight(state, helicopterInput(input), step, world);
          if (hit) {
            wreck.start(state, hit);
            notice('Ой, аварія! Усі цілі — зараз повернемось на майданчик.');
          }
        }
        if (!wreck.active) rotors.update(step, inside);
      }
      syncRoot();
      linkShade();
      if (noticeFor > 0 && (noticeFor -= step) <= 0) message.style.display = 'none';
    },
    applyCamera(camera, dt) {
      if (!inside) return;
      const step = Math.max(0, Math.min(dt, 0.1));
      const fx = -Math.sin(state.yaw);
      const fz = -Math.cos(state.yaw);
      const wantX = state.x - fx * BEHIND_M;
      const wantZ = state.z - fz * BEHIND_M;
      // Over whatever stands behind: the camera does not sit inside a house.
      const under = world.floorAt(wantX, wantZ, state.yaw, state.y + ABOVE_M).height;
      const wantY = Math.max(state.y + ABOVE_M, under + CAMERA_GROUND_CLEARANCE_M);
      const k = cam.ready ? 1 - Math.exp(-step * FOLLOW_PER_S) : 1;
      cam.x += (wantX - cam.x) * k;
      cam.y += (wantY - cam.y) * k;
      cam.z += (wantZ - cam.z) * k;
      cam.ready = true;
      shake = Math.max(0, shake - step * SHAKE_DECAY_PER_S);
      const jitter = (): number => (Math.random() - 0.5) * shake * SHAKE_M;
      camera.position.set(cam.x + jitter(), cam.y + jitter(), cam.z + jitter());
      camera.setTarget(
        new Vector3(state.x + fx * AIM_AHEAD_M, state.y + AIM_UP_M, state.z + fz * AIM_AHEAD_M),
      );
    },
    pose() {
      return {
        x: state.x,
        y: state.y,
        z: state.z,
        yaw: state.yaw,
        speed: state.speed,
        altitude: Math.max(0, state.y - world.groundAt(state.x, state.z)),
        grounded: state.grounded,
        on: state.on,
      };
    },
    place,
    dispose() {
      for (const element of [hint, message]) {
        element.style.display = 'none';
        unmountHud(element);
      }
      wreck.dispose();
      model.dispose();
    },
  };
}
