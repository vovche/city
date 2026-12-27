import { BUTTON, type PlayerInput } from '../game/state';
import type { PlayerCameraMode } from '../camera/player-camera';
import { scaleMouse } from './mouse-look';
import { lockPointer, releasePointer as releaseMouse } from './pointer-lock';
import { edgeDeadZonePx, isInEdgeDeadZone, measureSafeAreaInsets } from './touch-stick';
import { createTouchMotion, type TouchStickState } from './touch-motion';

export type { TouchStickState } from './touch-motion';

export const MOUSE_RAD_PER_PX = 0.0022;
export const TOUCH_LOOK_RAD_PER_PX = 0.005;

type TouchMode = 'auto' | 'on' | 'off';

export interface PlayerInputOptions {
  touch?: TouchMode;
  getCameraMode?: () => PlayerCameraMode;
  /** Live driving state of the local player; a driver keeps signed throttle and steering. */
  getVehicle?: () => boolean;
  /** A car with pedals exposes its signed speed. Other seats use the normal stick. */
  getCarSpeed?: () => number | undefined;
  canRun?: () => boolean;
  onReleaseHolds?: () => void;
  /** A climber uses the signed vertical axis even when the camera orbits the body. */
  getClimbing?: () => boolean;
  /** A bus rider also wants signed left/right, with Space to stand up. */
  getBusPassenger?: () => boolean;
  carOrbit?: () => { look(dx: number, dy: number): void } | undefined;
  getPlayerYaw?: () => number;
  onTouchStick?: (state: TouchStickState | null) => void;
}

export interface InputSource {
  sampleInput(seq: number): PlayerInput;
  setLook(yaw: number, pitch: number): void;
  getLook(): { yaw: number; pitch: number };
  addLook(dx: number, dy: number): void;
  pressJump(): void;
  /** On-screen sprint/nitro hold; Shift keeps working beside it. Ignored while input is blocked. */
  setSprinting(held: boolean): void;
  /** On-screen drift hold in a car; Space keeps working beside it. Ignored while input is blocked. */
  setHandbrake(held: boolean): void;
  setPedals(gas: boolean, brake: boolean): void;
  releaseTouch(): void;
  /** Re-evaluate touch handling at runtime (on-screen toggle). */
  setTouch(mode: TouchMode): void;
  /**
   * `blocked`: a panel owns the game, so the pointer lock is released. `stunned`: an impact holds
   * the player, so gameplay is ignored but an existing lock stays for mouse look afterwards.
   */
  setBlocked(blocked: boolean, stunned?: boolean): void;
  /** Current left-thumb stick deflection (x right, y up, each -1..1); 0 when no thumb is down. */
  getStick(): { x: number; y: number };
  /**
   * Accumulated right-thumb look-swipe effort in pixels since the last call (and reset).
   * Walking applies it to its own look at once; the free fly camera is fed from here instead.
   */
  takeTouchLookDelta(): { dx: number; dy: number };
  dispose(): void;
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
export const clampStick = (x: number, y: number): [number, number] => {
  const len = Math.hypot(x, y);
  return len > 1 ? [x / len, y / len] : [x, y];
};

export function keyboardInput(
  codes: ReadonlySet<string>,
  seq: number,
  yaw: number,
  pitch: number,
): PlayerInput {
  const axis = (pos: string[], neg: string[]): number =>
    Number(pos.some(k => codes.has(k))) - Number(neg.some(k => codes.has(k)));
  let buttons = 0;
  if (codes.has('Space')) buttons |= BUTTON.JUMP;
  if (codes.has('ShiftLeft') || codes.has('ShiftRight')) buttons |= BUTTON.SPRINT;
  if (codes.has('KeyN')) buttons |= BUTTON.NITRO;
  return {
    seq,
    forward: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']),
    strafe: axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
    yaw,
    pitch,
    buttons,
  };
}

export function createPlayerInput(
  canvas: HTMLCanvasElement,
  onViewToggle: () => void,
  options: PlayerInputOptions = {},
): InputSource {
  if (canvas.tabIndex < 0) canvas.tabIndex = 0;
  const keys = new Set<string>();
  let yaw = 0;
  let pitch = 0;
  const motion = createTouchMotion(options);
  let touchJump = false;
  // A passenger changes places on a press. It may fall wholly between walker ticks.
  const seatTaps = new Set<string>();
  let rightPointer: number | null = null;
  let leftPointer: number | null = null;
  let previous: { x: number; y: number } | null = null;
  let touchLookDx = 0;
  let touchLookDy = 0;
  let lastPointerType = 'mouse';
  let sprintHeld = false;
  let handbrakeHeld = false;
  /** Space went down in a car: until it is released it is no jump, even after getting out. */
  let spaceFromCar = false;
  let touchEnabled = options.touch !== 'off';
  let blocked = false;
  let panelBlocked = false;
  let stunned = false;
  const clampPitch = (v: number): number => clamp(v, -1.45, 1.45);
  const dropPointers = (): void => {
    for (const id of [leftPointer, rightPointer]) {
      if (id !== null && canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
    }
    motion.clear();
    touchJump = sprintHeld = handbrakeHeld = false;
    rightPointer = leftPointer = null;
    previous = null;
    options.onReleaseHolds?.();
  };
  const releaseTouch = () => {
    dropPointers();
    touchLookDx = touchLookDy = 0;
  };
  const clearHeld = (): void => {
    keys.clear();
    seatTaps.clear();
    spaceFromCar = false;
    releaseTouch();
  };
  const clear = (): void => {
    clearHeld();
    releaseMouse();
  };
  const keydown = (e: KeyboardEvent): void => {
    if (blocked) return;
    const target = e.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
    )
      return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code))
      e.preventDefault();
    keys.add(e.code);
    if (!e.repeat && options.getBusPassenger?.()) seatTaps.add(e.code);
    if (e.code === 'KeyV' && !e.repeat) onViewToggle();
  };
  const keyup = (e: KeyboardEvent): void => {
    keys.delete(e.code);
    if (e.code === 'Space') spaceFromCar = false;
  };
  const mouse = (e: MouseEvent): void => {
    if (blocked) return;
    const locked = document.pointerLockElement === canvas;
    const orbit = options.carOrbit?.();
    if (orbit && locked) {
      orbit.look(...scaleMouse(e.movementX, e.movementY));
      return;
    }
    if (locked) {
      const [dx, dy] = scaleMouse(e.movementX, e.movementY);
      yaw -= dx * MOUSE_RAD_PER_PX;
      pitch = clampPitch(pitch - dy * MOUSE_RAD_PER_PX);
    }
  };
  // Capture is a convenience for moves outside the canvas, never a precondition: a pointer the
  // browser no longer recognises must not abort the stick/look setup below (the pad's hold
  // buttons in touch-controls.ts already treat it the same way).
  const capturePointer = (pointerId: number): void => {
    try {
      canvas.setPointerCapture?.(pointerId);
    } catch {
      // No capture: moves still arrive while the finger stays on the canvas.
    }
  };
  const pointerDown = (e: PointerEvent): void => {
    lastPointerType = e.pointerType;
    if (blocked) return;
    if (
      e.pointerType === 'mouse' &&
      e.button === 0 &&
      document.pointerLockElement !== canvas &&
      rightPointer === null &&
      options.carOrbit?.()
    ) {
      rightPointer = e.pointerId;
      capturePointer(e.pointerId);
      previous = { x: e.clientX, y: e.clientY };
      return;
    }
    if (!touchEnabled || e.pointerType !== 'touch') return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // The edge strip belongs to OS gestures (home/back): a stick or look that starts there is
    // stolen mid-flight, so a start inside the strip (max of 24 px and any notch inset) is
    // ignored entirely instead of half-working.
    const margin = edgeDeadZonePx(measureSafeAreaInsets());
    if (isInEdgeDeadZone(x, y, rect.width, rect.height, margin)) return;
    if (x < rect.width * 0.5 && leftPointer === null) {
      leftPointer = e.pointerId;
      capturePointer(e.pointerId);
      motion.start(e.clientX, e.clientY, rect);
    } else if (x >= rect.width * 0.5 && rightPointer === null) {
      rightPointer = e.pointerId;
      capturePointer(e.pointerId);
      previous = { x: e.clientX, y: e.clientY };
    }
  };
  const pointerMove = (e: PointerEvent): void => {
    if (blocked) return;
    if (e.pointerId === rightPointer && previous) {
      const dx = e.clientX - previous.x;
      const dy = e.clientY - previous.y;
      const orbit = options.carOrbit?.();
      if (orbit) {
        orbit.look(dx, dy);
        previous = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.pointerType !== 'touch') return;
      yaw -= dx * TOUCH_LOOK_RAD_PER_PX;
      pitch = clampPitch(pitch - dy * TOUCH_LOOK_RAD_PER_PX);
      // The fly camera rotates from the same swipe, so the raw effort is handed over as well.
      touchLookDx += dx;
      touchLookDy += dy;
      previous = { x: e.clientX, y: e.clientY };
    } else if (e.pointerId === leftPointer && e.pointerType === 'touch') {
      motion.move(e.clientX, e.clientY);
    }
  };
  const releasePointer = (pointerId: number): void => {
    if (pointerId === rightPointer) {
      rightPointer = null;
      previous = null;
    }
    if (pointerId === leftPointer) {
      leftPointer = null;
      motion.lift();
    }
  };
  const pointerUp = (e: PointerEvent): void => {
    releasePointer(e.pointerId);
    if (canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  };
  const lostPointerCapture = (e: PointerEvent): void => {
    releasePointer(e.pointerId);
  };
  const visibility = (): void => {
    if (document.hidden) clear();
  };
  // Some mobile browsers only report a resize on rotation. Address bar
  // resizes that keep the same orientation should not interrupt steering.
  const landscape = () => globalThis.innerWidth > globalThis.innerHeight;
  let wide = landscape();
  const resize = () => {
    if (wide !== landscape()) {
      wide = !wide;
      dropPointers();
    }
  };
  addEventListener('keydown', keydown);
  addEventListener('keyup', keyup);
  addEventListener('blur', clear);
  addEventListener('orientationchange', dropPointers);
  addEventListener('resize', resize);
  addEventListener('mousemove', mouse);
  document.addEventListener('visibilitychange', visibility);
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  // Without capture (refused or unsupported) a finger can leave the canvas and lift
  // there; the window sees that release (same release the pad holds use), while an
  // on-canvas release simply runs releasePointer twice, which is idempotent.
  addEventListener('pointerup', pointerUp);
  addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('lostpointercapture', lostPointerCapture);
  const click = (e: MouseEvent): void => {
    canvas.focus();
    if (options.carOrbit?.()) return;
    // A touch tap that lands on the canvas after an overlay dismissed itself (the fly hint)
    // must not lock the pointer either: the click itself carries its pointer type.
    if (lastPointerType !== 'touch' && (e as PointerEvent).pointerType !== 'touch')
      lockPointer(canvas);
  };
  canvas.addEventListener('click', click);
  return {
    sampleInput(seq) {
      const k = keyboardInput(keys, seq, yaw, pitch);
      const riding = options.getBusPassenger?.() ?? false;
      if (seatTaps.size) {
        if (riding) {
          const tap = keyboardInput(seatTaps, seq, yaw, pitch);
          k.strafe ||= tap.strafe;
          k.buttons |= tap.buttons & BUTTON.JUMP;
        }
        seatTaps.clear();
      }
      const space = keys.has('Space');
      const driving = options.getVehicle?.() ?? false;
      spaceFromCar = space && (driving || spaceFromCar);
      if (spaceFromCar && !riding) k.buttons &= ~BUTTON.JUMP;
      const [sx, sy] = clampStick(motion.x, motion.y);
      const forward = clamp(k.forward + sy, -1, 1);
      const strafe = clamp(k.strafe + sx, -1, 1);
      if (options.getClimbing?.()) {
        k.forward = forward;
        k.strafe = 0;
      } else if (!driving && options.getCameraMode?.() === 'orbit') {
        // Pedestrian orbit: walk along the camera look, turn the body to the input direction.
        const magnitude = Math.min(1, Math.hypot(strafe, forward));
        k.forward = magnitude;
        k.strafe = 0;
        k.yaw =
          magnitude > 0 ? yaw - Math.atan2(strafe, forward) : (options.getPlayerYaw?.() ?? yaw);
      } else {
        // A driver reads forward as throttle/brake and strafe as steering: keep both signs.
        k.forward = forward;
        k.strafe = strafe;
      }
      motion.apply(k);
      if (touchJump) k.buttons |= BUTTON.JUMP;
      touchJump = false;
      // The on-screen hold adds to Shift: a driver gets nitro, a walker gets sprint.
      if (sprintHeld) k.buttons |= BUTTON.SPRINT;
      // Space jumps on foot and pulls the handbrake in a car.
      if (handbrakeHeld || (driving && !riding && space)) k.buttons |= BUTTON.HANDBRAKE;
      if (blocked) {
        k.forward = 0;
        k.strafe = 0;
        k.buttons = 0;
      }
      return k;
    },
    setLook(y, p) {
      yaw = y;
      pitch = clampPitch(p);
    },
    getLook: () => ({ yaw, pitch }),
    addLook(dx, dy) {
      yaw -= dx * MOUSE_RAD_PER_PX;
      pitch = clampPitch(pitch - dy * MOUSE_RAD_PER_PX);
    },
    pressJump() {
      if (!stunned) touchJump = true;
    },
    setSprinting(held) {
      // A blocked panel owns the game: a press that lands on it must not queue a hold that
      // starts sprinting the moment the panel closes.
      if (held && blocked) return;
      sprintHeld = held;
    },
    setHandbrake(held) {
      if (held && blocked) return;
      handbrakeHeld = held;
    },
    setPedals(gas, brake) {
      if (!blocked && touchEnabled) motion.pedals(gas, brake);
    },
    releaseTouch,
    setTouch(mode) {
      touchEnabled = mode !== 'off';
      if (!touchEnabled) releaseTouch();
    },
    setBlocked(panel, impact = false) {
      const wasBlocked = blocked;
      const panelOpened = panel && !panelBlocked;
      panelBlocked = panel;
      stunned = impact;
      blocked = panel || impact;
      if (panelOpened) clear();
      else if (blocked && !wasBlocked) clearHeld();
    },
    getStick: () => ({ x: motion.x, y: motion.y }),
    takeTouchLookDelta() {
      const delta = { dx: touchLookDx, dy: touchLookDy };
      touchLookDx = 0;
      touchLookDy = 0;
      return delta;
    },
    dispose() {
      clear();
      removeEventListener('keydown', keydown);
      removeEventListener('keyup', keyup);
      removeEventListener('blur', clear);
      removeEventListener('orientationchange', dropPointers);
      removeEventListener('resize', resize);
      removeEventListener('mousemove', mouse);
      document.removeEventListener('visibilitychange', visibility);
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointermove', pointerMove);
      canvas.removeEventListener('pointerup', pointerUp);
      canvas.removeEventListener('pointercancel', pointerUp);
      removeEventListener('pointerup', pointerUp);
      removeEventListener('pointercancel', pointerUp);
      canvas.removeEventListener('lostpointercapture', lostPointerCapture);
      canvas.removeEventListener('click', click);
    },
  };
}
