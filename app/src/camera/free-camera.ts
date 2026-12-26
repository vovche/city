import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { type CameraPose, clampPitch, forwardFromYawPitch, rightFromYaw } from './pose';
import { scaleMouse } from '../input/mouse-look';
import { lockPointer } from '../input/pointer-lock';
import { type FlyMoveInput, flyTouchSpeedMps } from './fly-touch';

const FOV_RAD = (70 * Math.PI) / 180;
const NEAR_M = 0.1;
/** Debug default: slow enough to inspect a model; the fly mode raises it via `setSpeeds`. */
const SPEED_MPS = 4;
const FAST_FACTOR = 3;
const SLOW_KEY = 'KeyC';
const MOUSE_RAD_PER_PX = 0.0022;
const TOUCH_LOOK_RAD_PER_PX = 0.005;

export interface FreeCamera {
  camera: UniversalCamera;
  get(): CameraPose;
  set(pose: CameraPose): void;
  /** Advances keyboard movement by `dt` seconds. */
  update(dt: number): void;
  /** Current movement speed in metres per second (0 while still). */
  getSpeed(): number;
  /** Base and Shift speeds in m/s; the city fly mode uses 200 and 400 km/h, or 50 when slow. */
  setSpeeds(baseMps: number, fastFactor: number, slowMps?: number): void;
  /** Whether C has switched keyboard flight to the slow speed (Shift still doubles it). */
  isSlow(): boolean;
  /** Keeps `update` from taking the camera below `floor(x, z, heightBefore)`; null: no floor. */
  setFloor(floor: ((x: number, z: number, fromY: number) => number) | null): void;
  /** Analogue touch-stick flight input, or null when no finger holds the stick (set every frame). */
  setTouchMove(move: FlyMoveInput | null): void;
  /** Touch cruise and held-boost speeds in m/s; the city uses 40 km/h, x5 while boosting. */
  setTouchSpeeds(baseMps: number, boostFactor: number): void;
  /** Rotates the view by a touch-swipe delta in pixels. */
  addLook(dxPx: number, dyPx: number): void;
  dispose(): void;
}

/**
 * Debug fly camera: WASD, Q/E down/up, Shift faster, C slow; mouse (pointer lock) to look. Touch flight
 * arrives from outside: player-input owns the stick and the right-thumb look swipe, the app
 * shapes them (fly-touch.ts) and feeds them in through `setTouchMove`/`addLook` each frame.
 */
export function createFreeCamera(scene: Scene, canvas: HTMLCanvasElement): FreeCamera {
  const camera = new UniversalCamera('free', Vector3.Zero(), scene);
  camera.inputs.clear();
  camera.fov = FOV_RAD;
  camera.minZ = NEAR_M;
  camera.maxZ = 200;
  scene.activeCamera = camera;
  let yaw = 0;
  let pitch = 0;
  let speed = 0;
  let baseMps = SPEED_MPS;
  let fastFactor = FAST_FACTOR;
  let slowBaseMps = SPEED_MPS;
  let slow = false;
  let floor: ((x: number, z: number, fromY: number) => number) | null = null;
  let touchBaseMps = SPEED_MPS;
  let touchBoostFactor = FAST_FACTOR;
  let touchMove: FlyMoveInput | null = null;
  const keys = new Set<string>();

  const apply = (): void => {
    const f = forwardFromYawPitch(yaw, pitch);
    camera.setTarget(camera.position.add(new Vector3(f[0], f[1], f[2])));
  };
  const move = (forward: number, right: number, up: number): void => {
    const f = forwardFromYawPitch(yaw, pitch);
    const r = rightFromYaw(yaw);
    camera.position.x += f[0] * forward + r[0] * right;
    camera.position.y += f[1] * forward + up;
    camera.position.z += f[2] * forward + r[2] * right;
  };
  const look = (dx: number, dy: number, rate: number): void => {
    yaw -= dx * rate;
    pitch = clampPitch(pitch - dy * rate);
    apply();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      keys.clear();
      return;
    }
    keys.add(e.code);
    const plain = !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.code === SLOW_KEY && plain && scene.activeCamera === camera) slow = !slow;
  };
  const onKeyUp = (e: KeyboardEvent): void => void keys.delete(e.code);
  const onBlur = (): void => keys.clear();
  const onMouseMove = (e: MouseEvent): void => {
    if (document.pointerLockElement === canvas)
      look(...scaleMouse(e.movementX, e.movementY), MOUSE_RAD_PER_PX);
  };
  const onClick = (): void => {
    if (!('ontouchstart' in window)) lockPointer(canvas);
  };
  /** Also on still frames: ground can stream in under a hovering camera. */
  const keepAbove = (fromY: number): void => {
    if (!floor) return;
    const low = floor(camera.position.x, camera.position.z, fromY);
    if (camera.position.y >= low) return;
    camera.position.y = low;
    apply();
  };

  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', onBlur);
  addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  return {
    camera,
    get: () => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw, pitch }),
    getSpeed: () => speed,
    set(pose) {
      camera.position.set(pose.x, pose.y, pose.z);
      yaw = pose.yaw;
      pitch = clampPitch(pose.pitch);
      speed = 0;
      apply();
    },
    update(dt) {
      const axis = (pos: string, neg: string): number =>
        (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);
      const kbFwd = axis('KeyW', 'KeyS');
      const kbSide = axis('KeyD', 'KeyA');
      const kbVert = axis('KeyE', 'KeyQ');
      const kbActive = kbFwd !== 0 || kbSide !== 0 || kbVert !== 0;
      const touchActive =
        touchMove !== null &&
        (touchMove.forward !== 0 || touchMove.right !== 0 || touchMove.up !== 0);
      const fromY = camera.position.y;
      if (!kbActive && !touchActive) {
        speed = 0;
        keepAbove(fromY);
        return;
      }
      // Keyboard keeps its full discrete speed; the stick adds its analogue deflection on top
      // (a phone contributes no keys, so in practice exactly one source drives each frame).
      const clampAxis = (v: number): number => Math.max(-1, Math.min(1, v));
      const fwd = clampAxis(kbFwd + (touchActive ? (touchMove?.forward ?? 0) : 0));
      const side = clampAxis(kbSide + (touchActive ? (touchMove?.right ?? 0) : 0));
      const vert = clampAxis(kbVert + (touchActive ? (touchMove?.up ?? 0) : 0));
      const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? fastFactor : 1;
      const scale = kbActive
        ? (slow ? slowBaseMps : baseMps) * fast
        : flyTouchSpeedMps(touchBaseMps, touchBoostFactor, touchMove?.boost === true);
      const step = scale * dt;
      move(fwd * step, side * step, vert * step);
      // The HUD readout follows the stick: half deflection cruises at half the touch speed,
      // while the keyboard keeps reporting its full discrete speed as before.
      speed = kbActive ? scale : scale * Math.min(1, Math.hypot(fwd, side, vert));
      apply();
      keepAbove(fromY);
    },
    setSpeeds(nextBase, nextFastFactor, nextSlow = nextBase) {
      baseMps = nextBase;
      fastFactor = nextFastFactor;
      slowBaseMps = nextSlow;
    },
    isSlow: () => slow,
    setFloor(next) {
      floor = next;
    },
    setTouchMove(move) {
      touchMove = move;
    },
    setTouchSpeeds(nextBase, nextBoostFactor) {
      touchBaseMps = nextBase;
      touchBoostFactor = nextBoostFactor;
    },
    addLook(dxPx, dyPx) {
      look(dxPx, dyPx, TOUCH_LOOK_RAD_PER_PX);
    },
    dispose() {
      removeEventListener('keydown', onKeyDown);
      removeEventListener('keyup', onKeyUp);
      removeEventListener('blur', onBlur);
      removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('click', onClick);
      camera.dispose();
    },
  };
}
