import { BUTTON, type PlayerInput } from '../game/state';
import { clampStickOrigin, stickDeflectionFromDelta, STICK_DEAD_ZONE_PX } from './touch-stick';

export interface TouchStickState {
  active: boolean;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  running?: boolean;
}

interface Options {
  getCarSpeed?: () => number | undefined;
  canRun?: () => boolean;
  onTouchStick?: (state: TouchStickState | null) => void;
}

// Walk at full speed on the ring. A deliberate drag past it starts a run,
// which the thumb can ease back into a walk without toggling at the edge.
const RUN_PX = 94;
const WALK_PX = 73;
const STOPPED_MPS = 0.1;
// Allow for several physics steps with the same input near zero speed.
const HOLD_MPS = 2.1;

/** One thumb still gives both axes. With a pedal down the entire stick travel
 * is steering, until the driver picks that thumb up to start a new gesture. */
export function createTouchMotion(options: Options) {
  let origin: { x: number; y: number; drawX: number; drawY: number } | null = null;
  let dx = 0,
    up = 0;
  let x = 0,
    y = 0;
  let steering = false,
    running = false;
  let gas = false,
    brake = false,
    stopping = false;

  function update() {
    if (!origin) return;
    const driving = options.getCarSpeed?.() !== undefined;
    // Keep an almost-horizontal sweep free of reverse, and a straight pull
    // free of small unintended turns. Walking and flight keep their radial response.
    const side = driving && Math.abs(dx) <= STICK_DEAD_ZONE_PX ? 0 : dx;
    const vertical = steering || (driving && Math.abs(up) <= STICK_DEAD_ZONE_PX) ? 0 : up;
    ({ x, y } = stickDeflectionFromDelta(side, vertical));
    running =
      !driving && Math.hypot(dx, up) >= (running ? WALK_PX : RUN_PX) && !!options.canRun?.();
    options.onTouchStick?.({
      active: true,
      originX: origin.drawX,
      originY: origin.drawY,
      currentX: origin.drawX + side,
      currentY: origin.drawY - vertical,
      ...(running ? { running } : {}),
    });
  }
  function lift() {
    origin = null;
    steering = running = false;
    x = y = 0;
    options.onTouchStick?.(null);
  }
  function clear() {
    gas = brake = stopping = false;
    lift();
  }
  return {
    get x() {
      return x;
    },
    get y() {
      return y;
    },
    start(clientX: number, clientY: number, rect: DOMRect) {
      // Only move the artwork in from the edge. A motionless thumb always reads zero.
      const base = clampStickOrigin(
        clientX - rect.left,
        clientY - rect.top,
        rect.width,
        rect.height,
      );
      origin = { x: clientX, y: clientY, drawX: rect.left + base.x, drawY: rect.top + base.y };
      dx = up = 0;
      steering = gas || brake;
      update();
    },
    move(clientX: number, clientY: number) {
      if (!origin) return;
      dx = clientX - origin.x;
      up = origin.y - clientY;
      update();
    },
    lift,
    clear,
    pedals(accelerating: boolean, braking: boolean) {
      const speed = options.getCarSpeed?.();
      if (speed === undefined) {
        gas = brake = stopping = false;
        return;
      }
      // A fresh press at rest selects reverse. Holding the brake through
      // a stop (including sliding across from the gas) keeps the car still.
      if (braking && !brake) stopping = gas || speed > STOPPED_MPS;
      if (braking && accelerating) stopping = true;
      gas = accelerating;
      brake = braking;
      if (origin && !steering && (gas || brake)) {
        steering = true;
        update();
      }
    },
    apply(input: PlayerInput) {
      if (running) {
        if (options.canRun?.()) input.buttons |= BUTTON.SPRINT;
        else update();
      }
      if (!gas && !brake) return;
      const speed = options.getCarSpeed?.();
      if (speed === undefined) return clear();
      if (brake && stopping) {
        const hold = Math.abs(speed) <= HOLD_MPS;
        input.forward = hold ? 0 : -Math.sign(speed);
        if (hold) input.buttons |= BUTTON.HANDBRAKE;
      } else input.forward = brake ? -1 : 1;
    },
  };
}
