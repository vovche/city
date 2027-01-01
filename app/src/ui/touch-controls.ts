import type { TouchStickState } from '../input/player-input';
import { setTouchAction } from './touch-actions';
import { bindHold, type HoldBinding } from './touch-hold';
import { symbol } from './hud-symbol';
import { STICK_DEAD_ZONE_PX } from '../input/touch-stick';
import { createTouchStickView } from './touch-stick-view';
import { installTouchGestureGuards } from './touch-guards';
import { createTouchFlyHint } from './touch-fly-hint';
import {
  createTouchButton as button,
  paintHoldButton,
  showTouchButton as showButton,
} from './touch-buttons';
import { createTouchPedals } from './touch-pedals';
import { createTouchFlyCluster } from './touch-fly-cluster';
import { mountHud, setHudTouch, unmountHud } from './hud-regions';

export { FLY_TOUCH_HINT_TEXT } from './touch-fly-hint';

export type TouchMode = 'auto' | 'on' | 'off';
type EntryAction =
  | 'enter'
  | 'climb'
  | 'descend'
  | 'photo'
  | 'candle'
  | 'tickets'
  | 'bungee'
  | 'refuse'
  | 'winch'
  | 'kiosk'
  | 'machine'
  | 'quiz'
  | 'water'
  | 'ball'
  | 'arena'
  | 'sky';
export type RoofAction = 'roofClosed' | 'roofOpening' | 'roofOpen' | 'roofClosing';
type CameraMode = 'first' | 'third' | 'orbit' | 'close' | 'wide' | 'cockpit';

const JUMPS = { over: 'climbOver', up: 'climbUp', down: 'climbDown' } as const;

export interface TouchControls {
  /** Show/hide the on-screen controls at runtime (auto = only on coarse pointers). */
  setMode(mode: TouchMode): void;
  /** Fly mode swaps the walking pad for the flight cluster (up/down/boost + one-time hint). */
  setFlyMode(fly: boolean): void;
  /** Whether the pad root is on screen right now (mode + coarse pointer resolved). */
  readonly visible: boolean;
  /** In a car the labels follow the seat: «Вийти», «Нітро». */
  setDriving(driving: boolean): void;
  /** What the folding roof of the driven car does; null in a car without one hides its button. */
  setRoof(action: RoofAction | null): void;
  /** In the helicopter the side holds fly up/down instead of drift/nitro. */
  setHelicopter(helicopter: boolean): void;
  /** On foot, the action within reach shares the G button. */
  setCanEnter(available: boolean, action?: EntryAction): void;
  /** What a jump climbs here; null = an ordinary jump. */
  setJump(way: keyof typeof JUMPS | null): void;
  /** Re-reads the camera mode for its button. */
  refreshCamera(): void;
  /** Positions the floating movement stick on touch down/move/up. */
  updateStick(state: TouchStickState | null): void;
  releaseHolds(): void;
  /** Fraction of the bottom of the view covered by driving controls. */
  drivingInset(): number;
  dispose(): void;
}

export interface TouchControlOptions {
  mode?: TouchMode;
  onJump(): void;
  onView(): void;
  getCameraMode?(): CameraMode;
  onSprint?(down: boolean): void;
  /** Held «Дрифт» button, only in a car. */
  onDrift?(down: boolean): void;
  onPedals?(gas: boolean, brake: boolean): void;
  onSeatChange?(): void;
  /** «Сісти» / «Вийти» in the slot next to the jump button. */
  onVehicle?(): void;
  /** «Рухи»: the panel of moves, only on foot. */
  onEmotes?(): void;
  onRoof?(): void;
  /** Fly mode held buttons: world vertical and the touch speed boost (like Shift). */
  onFlyUp?(down: boolean): void;
  onFlyDown?(down: boolean): void;
  onFlyBoost?(down: boolean): void;
}

export function createTouchControls(options: TouchControlOptions): TouchControls {
  let mode = options.mode ?? 'auto';
  let driving = false;
  let helicopter = false;
  let canEnter = false;
  let roofAction: RoofAction | null = null;
  let entry: EntryAction = 'enter';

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
  // A first-use hint only. The real floating stick still starts anywhere on the left.
  const guide = document.createElement('div');
  guide.className = 'bell-stick-guide';
  guide.setAttribute('aria-hidden', 'true');
  const guideText = document.createTextNode('Проведіть');
  guide.append(symbol('steer'), guideText);
  mountHud(guide, 'left', { order: 99 });
  let moved = false;
  const updateStick = (state: TouchStickState | null): void => {
    stickView.update(state);
    if (moved) return;
    if (
      state?.active &&
      Math.hypot(state.currentX - state.originX, state.currentY - state.originY) >
        STICK_DEAD_ZONE_PX
    )
      moved = true;
    const hide = moved || !!state?.active;
    if (guide.hidden !== hide) guide.hidden = hide;
  };

  // Action buttons under the right thumb (~1.5 cm diameter = 56px): hud-parts.css lays them out.
  const pad = document.createElement('div');
  pad.className = 'bell-touch-pad';
  const buttons = document.createElement('div');
  buttons.className = 'bell-touch-arc';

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

  const pedals = options.onPedals ? createTouchPedals(buttons, options.onPedals) : null;
  if (pedals) holdBindings.push(pedals);
  const jump = button('jump', options.onJump);
  jump.style.gridArea = 'main';
  const cameraButton = button('first', () => {
    options.onView();
    refreshCamera();
  });
  cameraButton.style.gridArea = 'camera';

  const refreshCamera = (): void => {
    const view = options.getCameraMode?.() ?? 'first';
    setTouchAction(cameraButton, driving && view === 'orbit' ? 'carOrbit' : view);
  };
  refreshCamera();

  const keydown = (e: KeyboardEvent): void => {
    if (e.code === 'KeyV' && !e.repeat) refreshCamera();
  };
  addEventListener('keydown', keydown);
  buttons.append(jump, cameraButton);

  // A phone has no G key: the car door is beside the jump button and takes its place in a car.
  const vehicle = options.onVehicle ? button('enter', () => options.onVehicle?.()) : null;
  if (vehicle) {
    vehicle.hidden = true;
    buttons.append(vehicle);
  }

  const emotes = options.onEmotes ? button('moves', () => options.onEmotes?.()) : null;
  if (emotes) {
    emotes.style.gridArea = 'moves';
    emotes.title = 'Показати рух (E)';
    buttons.append(emotes);
  }

  const roof = options.onRoof ? button('roofClosed', () => options.onRoof?.()) : null;
  if (roof) {
    roof.style.gridArea = 'moves';
    buttons.append(roof);
  }

  // Held sprint/nitro: the car burns nitro and a walker runs while a finger keeps it down. The
  // control is above the camera toggle.
  let sprintButton: HTMLButtonElement | null = null;

  if (options.onSprint) {
    const onSprint = options.onSprint;
    sprintButton = button('run');
    const sprint = sprintButton;
    sprint.style.gridArea = 'sprint';
    trackHold(sprint, onSprint, down => paintHoldButton(sprint, down));
    buttons.append(sprint);
  }

  // Held handbrake: steering with it down starts a drift. Beside the door button, in the slot the
  // door leaves when the player sits down.
  let driftButton: HTMLButtonElement | null = null;
  let driftHold: HoldBinding | null = null;
  if (options.onDrift) {
    const drift = button('drift');
    drift.style.gridArea = 'side';
    driftHold = trackHold(drift, options.onDrift, down => paintHoldButton(drift, down));
    driftButton = drift;
    buttons.append(drift);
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
    const showPedals = !!pedals && driving && !helicopter;
    pedals?.show(showPedals);
    guideText.data = showPedals ? 'Кермо' : 'Проведіть';
    showButton(jump, !driving);
    if (emotes) showButton(emotes, !driving);
    if (roof) {
      showButton(roof, driving && roofAction !== null);
      if (roofAction) setTouchAction(roof, roofAction);
    }
    if (vehicle) {
      showButton(vehicle, driving || canEnter);
      vehicle.style.gridArea = driving ? 'main' : 'side';
      setTouchAction(vehicle, driving ? 'exit' : entry);
      if (driving) vehicle.title = helicopter ? 'Вийти з гелікоптера (G)' : 'Вийти з машини (G)';
      else
        vehicle.title =
          entry === 'enter' ? 'Сісти в машину (G)' : vehicle.getAttribute('aria-label')!;
    }
    if (driftButton) {
      showButton(driftButton, driving);
      setTouchAction(driftButton, helicopter ? 'up' : 'drift');
      if (!driving) driftHold?.end();
    }
    if (sprintButton) {
      setTouchAction(sprintButton, helicopter ? 'down' : driving ? 'nitro' : 'run');
    }
  };
  applyMode();

  pad.append(buttons, flyCluster.element);
  mountHud(pad, 'bottom-right', { order: 1 });
  // While the pad is on screen a long-press must not raise the context menu/callout and an
  // iOS pinch must not zoom the page over the game (touch-guards.ts); text fields are exempt.
  const removeGestureGuards = installTouchGestureGuards(
    document,
    () => root.style.display !== 'none',
  );
  const media = matchMedia('(pointer: coarse)');
  const show = (): void => {
    root.style.display = mode === 'on' || (mode === 'auto' && media.matches) ? 'block' : 'none';
    // The speed readout leaves the thumb corner while the pad is visible.
    document.body.classList.toggle('bell--touch', root.style.display !== 'none');
    setHudTouch(root.style.display !== 'none');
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
      buttons.style.display = fly ? 'none' : 'grid';
      flyCluster.element.style.display = fly ? 'flex' : 'none';
      flyHint.setFlyMode(fly);
    },
    setDriving(inCar) {
      if (driving === inCar) return;
      options.onSeatChange?.();
      endAllHolds();
      driving = inCar;
      refreshCamera();
      applyMode();
    },
    setRoof(action) {
      if (roofAction === action) return;
      roofAction = action;
      applyMode();
    },
    setHelicopter(inHeli) {
      if (helicopter === inHeli) return;
      endAllHolds();
      helicopter = inHeli;
      applyMode();
    },
    setCanEnter(available, action = 'enter') {
      if (canEnter === available && entry === action) return;
      canEnter = available;
      entry = action;
      applyMode();
    },
    setJump(way) {
      setTouchAction(jump, way ? JUMPS[way] : 'jump');
    },
    refreshCamera,
    updateStick,
    releaseHolds: endAllHolds,
    drivingInset: pedals?.inset ?? (() => 0),
    dispose() {
      removeGestureGuards();
      stickView.dispose();
      flyHint.dispose();
      flyCluster.dispose();
      for (const binding of holdBindings) binding.dispose();
      media.removeEventListener('change', show);
      removeEventListener('keydown', keydown);
      document.body.classList.remove('bell--touch');
      unmountHud(guide);
      unmountHud(pad);
      root.remove();
    },
  };
}
