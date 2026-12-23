import type { TouchStickState } from '../input/player-input';
import { bindHold, type HoldBinding } from './touch-hold';
import { createTouchStickView } from './touch-stick-view';
import { installTouchGestureGuards } from './touch-guards';
import { createTouchFlyHint } from './touch-fly-hint';
import {
  createTouchButton as button,
  paintHoldButton,
  showTouchButton as showButton,
} from './touch-buttons';
import { createTouchFlyCluster } from './touch-fly-cluster';

export { FLY_TOUCH_HINT_TEXT } from './touch-fly-hint';

export type TouchMode = 'auto' | 'on' | 'off';
type CameraMode = 'first' | 'third' | 'orbit';

const CAMERA_LABEL: Record<CameraMode, string> = {
  first: '1-а',
  third: '3-я',
  orbit: 'орб',
};

export interface TouchControls {
  /** Show/hide the on-screen controls at runtime (auto = only on coarse pointers). */
  setMode(mode: TouchMode): void;
  /** Fly mode swaps the walking pad for the flight cluster (up/down/boost + one-time hint). */
  setFlyMode(fly: boolean): void;
  /** Whether the pad root is on screen right now (mode + coarse pointer resolved). */
  readonly visible: boolean;
  /** In a car the labels follow the seat: «Вийти», «Нітро». */
  setDriving(driving: boolean): void;
  /** On foot: whether a car is within reach, so the «Сісти» button is shown. */
  setCanEnter(available: boolean): void;
  /** Positions the floating movement stick on touch down/move/up. */
  updateStick(state: TouchStickState | null): void;
  dispose(): void;
}

export interface TouchControlOptions {
  mode?: TouchMode;
  onJump(): void;
  onView(): void;
  getCameraMode?(): CameraMode;
  onSprint?(down: boolean): void;
  /** «Сісти» / «Вийти» in the slot next to the jump button. */
  onVehicle?(): void;
  /** Fly mode held buttons: world vertical and the touch speed boost (like Shift). */
  onFlyUp?(down: boolean): void;
  onFlyDown?(down: boolean): void;
  onFlyBoost?(down: boolean): void;
}

export function createTouchControls(options: TouchControlOptions): TouchControls {
  let mode = options.mode ?? 'auto';
  let driving = false;
  let canEnter = false;

  const root = document.createElement('div');
  root.className = 'bell-touch-root';
  root.setAttribute('aria-label', 'Сенсорне керування');
  Object.assign(root.style, {
    position: 'fixed',
    inset: '0',
    display: 'none',
    zIndex: '10',
    pointerEvents: 'none',
    userSelect: 'none',
  });
  // Long-press on a held thumb must never raise the iOS callout or the Android highlight.
  root.style.setProperty('-webkit-touch-callout', 'none');
  root.style.setProperty('-webkit-tap-highlight-color', 'transparent');

  // Floating movement joystick: appears where the left thumb touches down. Its travel, base
  // size and dead zone come from touch-stick.ts, the same geometry the input logic uses.
  const stickView = createTouchStickView(root);
  const updateStick = (state: TouchStickState | null): void => stickView.update(state);

  // Action buttons arranged in an ergonomic arc under the right thumb (~1.5 cm diameter = 56px).
  const buttons = document.createElement('div');
  Object.assign(buttons.style, {
    position: 'fixed',
    // The whole arc shifts out of the notch/home-indicator insets; the buttons inside keep
    // their pixel offsets from the arc's corner.
    right: 'env(safe-area-inset-right, 0px)',
    bottom: 'env(safe-area-inset-bottom, 0px)',
    width: '180px',
    height: '180px',
    pointerEvents: 'none',
  });

  // Every held pad control (sprint/nitro, fly up/down/boost) shares the bindHold ownership
  // rule from touch-hold.ts; this list only exists so mode switches can end them all at once.
  const holdBindings: HoldBinding[] = [];
  const trackHold = (
    el: HTMLButtonElement,
    onChange: (down: boolean) => void,
    paint: (down: boolean) => void,
  ): HoldBinding => {
    const binding = bindHold(el, onChange, paint);
    holdBindings.push(binding);
    return binding;
  };
  const endAllHolds = (): void => {
    for (const binding of holdBindings) binding.end();
    flyCluster.endHolds();
  };

  // Arc layout: Jump at natural rest, Camera above it.
  const jump = button('Стрибок', options.onJump, 18, 18);
  const cameraButton = button(
    '',
    () => {
      options.onView();
      refreshCamera();
    },
    18,
    86,
  );

  const refreshCamera = (): void => {
    cameraButton.textContent = `Вид: ${CAMERA_LABEL[options.getCameraMode?.() ?? 'first']}`;
  };
  refreshCamera();

  const keydown = (e: KeyboardEvent): void => {
    if (e.code === 'KeyV' && !e.repeat) refreshCamera();
  };
  addEventListener('keydown', keydown);
  buttons.append(jump, cameraButton);

  // A phone has no G key: the car door shares the jump slot, on foot only next to a car.
  const vehicle = options.onVehicle ? button('Сісти', () => options.onVehicle?.(), 18, 18) : null;
  if (vehicle) {
    vehicle.hidden = true;
    buttons.append(vehicle);
  }

  // Held sprint/nitro: the car burns nitro and a walker runs while a finger keeps it down. The
  // control is above the camera toggle, on the pad's outer arc, clear of the bottom row.
  let sprintButton: HTMLButtonElement | null = null;

  if (options.onSprint) {
    const onSprint = options.onSprint;
    sprintButton = button('Нітро / Біг', () => undefined, 18, 154);
    const sprint = sprintButton;
    sprint.onclick = null;
    sprint.setAttribute('aria-pressed', 'false');
    trackHold(sprint, onSprint, down => paintHoldButton(sprint, down));
    buttons.append(sprint);
  }

  // Fly cluster (touch-fly-cluster.ts): held up/down/boost under the right thumb.
  let flying = false;
  const flyCluster = createTouchFlyCluster({
    onFlyUp: options.onFlyUp,
    onFlyDown: options.onFlyDown,
    onFlyBoost: options.onFlyBoost,
  });

  // One-time hint for the first touch flight (touch-fly-hint.ts): leaving fly mode hides it
  // without marking it seen, so it comes back next entry until actually dismissed.
  const flyHint = createTouchFlyHint();

  const applyMode = (): void => {
    showButton(jump, !driving);
    if (vehicle) {
      showButton(vehicle, driving || canEnter);
      vehicle.textContent = driving ? 'Вийти' : 'Сісти';
      vehicle.title = driving ? 'Вийти з машини (G)' : 'Сісти в машину (G)';
    }
    if (sprintButton) sprintButton.textContent = driving ? 'Нітро' : 'Нітро / Біг';
  };
  applyMode();

  root.append(buttons, flyCluster.element, flyHint.element);
  // While the pad is on screen a long-press must not raise the context menu/callout and an
  // iOS pinch must not zoom the page over the game (touch-guards.ts); text fields are exempt.
  const removeGestureGuards = installTouchGestureGuards(
    document,
    () => root.style.display !== 'none',
  );
  const media = matchMedia('(pointer: coarse)');
  const show = (): void => {
    root.style.display = mode === 'on' || (mode === 'auto' && media.matches) ? 'block' : 'none';
    // CSS moves the speed readout clear of the bottom touch controls while the pad is visible.
    document.body.classList.toggle('bell--touch', root.style.display !== 'none');
    // Controls that are not on screen cannot be held.
    if (root.style.display === 'none') endAllHolds();
  };
  media.addEventListener('change', show);
  show();
  document.body.append(root);

  return {
    get visible() {
      return root.style.display !== 'none';
    },
    setMode(next) {
      mode = next;
      show();
    },
    setFlyMode(fly) {
      if (flying === fly) return;
      flying = fly;
      endAllHolds();
      buttons.style.display = fly ? 'none' : 'block';
      flyCluster.element.style.display = fly ? 'flex' : 'none';
      flyHint.setFlyMode(fly);
    },
    setDriving(inCar) {
      if (driving === inCar) return;
      driving = inCar;
      applyMode();
    },
    setCanEnter(available) {
      if (canEnter === available) return;
      canEnter = available;
      applyMode();
    },
    updateStick,
    dispose() {
      removeGestureGuards();
      stickView.dispose();
      flyHint.dispose();
      flyCluster.dispose();
      for (const binding of holdBindings) binding.dispose();
      media.removeEventListener('change', show);
      removeEventListener('keydown', keydown);
      document.body.classList.remove('bell--touch');
      root.remove();
    },
  };
}
