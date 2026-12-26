// On-screen HUD: speed and height readouts, the fly-key line and the minimal/hidden switches.
// Everything else lives in the dashboard. DOM only; App feeds it.
import {
  isMobileOrCoarse,
  readMinimalPreference,
  resolveMinimalSetting,
  writeMinimalPreference,
} from './minimal-setting';
import { mountHud, unmountHud } from './hud-regions';
import { createSpeedometer } from './speedometer';

export type HudCameraMode = 'first' | 'third' | 'orbit';
/** One-line keyboard cheat for the free fly camera, shown on screen while flying on desktop. */
export const FLY_KEYBOARD_HINT =
  'WASD — рух · Q/E — вниз/вгору · Shift — швидше · C — повільно · миша — огляд після кліку по грі';

/** A fine (mouse/trackpad-class) primary pointer: the device has a keyboard-class input path. */
export function hasFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches;
  } catch {
    return false;
  }
}

/**
 * The desktop fly key line is due only when a keyboard can actually fly the camera:
 * the touch pad hidden does NOT imply one (touch=off on a coarse phone hides the pad
 * and disables canvas touch in the same switch). A visible pad never needs the line.
 */
export function flyKeyboardHintVisible(input: {
  flyActive: boolean;
  touchPadVisible: boolean;
  finePointer: boolean;
}): boolean {
  return input.flyActive && !input.touchPadVisible && input.finePointer;
}

export interface HudOptions {
  initialMinimal?: boolean;
  initialSpeedVisible?: boolean;
  onMinimalChange?(minimal: boolean): void;
  /** H toggles the whole HUD; the app pauses diagnostics while hidden. */
  onHudHiddenChange?(hidden: boolean): void;
  /** False while a panel owns the keyboard (settings, appearance, map). */
  canToggleHud?(): boolean;
}

export interface Hud {
  /** City drive/fly speed in km/h; null hides the readout. */
  setSpeed(kmh: number | null): void;
  /** Flight height above the ground in metres; null hides it (walking, driving). */
  setAltitude(metres: number | null): void;
  /** Desktop free-fly keyboard line; touch flight shows its own buttons and hint instead. */
  setFlyControlsHint(show: boolean): void;
  /** A line under the speed gauge naming a special speed mode; null hides it. */
  setSpeedMode(text: string | null): void;
  /** Whether the minimal screen HUD is active. */
  readonly minimal: boolean;
  toggleMinimal(force?: boolean): void;
  /** Speed readout toggle («Швидкість» in diagnostics settings). */
  setSpeedVisible(visible: boolean): void;
  /** Whether the whole HUD is hidden with H. */
  readonly hudHidden: boolean;
  dispose(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function createHud(options: HudOptions): Hud {
  let minimal =
    options.initialMinimal ??
    resolveMinimalSetting(null, readMinimalPreference(), isMobileOrCoarse());
  document.body.classList.toggle('bell--minimal', minimal);

  const speed = createSpeedometer(options.initialSpeedVisible ?? true);

  // Free-fly keys on desktop, shown only while the free camera owns the view.
  const flyHintLine = element('div', 'bell-chip bell-fly-hint', FLY_KEYBOARD_HINT);
  flyHintLine.hidden = true;
  let flyHintShown = false;
  flyHintLine.setAttribute('role', 'status');
  mountHud(speed.element, 'bottom-right', { touch: 'left' });
  mountHud(flyHintLine, 'bottom');

  const toggleMinimal = (force?: boolean): void => {
    minimal = force ?? !minimal;
    writeMinimalPreference(minimal);
    document.body.classList.toggle('bell--minimal', minimal);
    options.onMinimalChange?.(minimal);
  };

  let hudHidden = false;
  const toggleHudHidden = (force?: boolean): void => {
    const next = force ?? !hudHidden;
    if (next === hudHidden) return;
    hudHidden = next;
    document.body.classList.toggle('bell--hud-hidden', hudHidden);
    options.onHudHiddenChange?.(hudHidden);
  };

  const keydown = (e: KeyboardEvent): void => {
    const target = e.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
    )
      return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === 'KeyU') toggleMinimal();
    else if (e.code === 'KeyH' && (options.canToggleHud?.() ?? true)) toggleHudHidden();
  };
  addEventListener('keydown', keydown);

  return {
    get minimal() {
      return minimal;
    },
    toggleMinimal,
    get hudHidden() {
      return hudHidden;
    },
    setSpeedVisible(visible) {
      speed.setVisible(visible);
    },
    setSpeed(kmh) {
      speed.setSpeed(kmh);
    },
    setSpeedMode(text) {
      speed.setMode(text);
    },
    setAltitude(metres) {
      speed.setAltitude(metres);
    },
    setFlyControlsHint(show) {
      if (show === flyHintShown) return;
      flyHintShown = show;
      flyHintLine.hidden = !show;
    },
    dispose() {
      removeEventListener('keydown', keydown);
      document.body.classList.remove('bell--minimal', 'bell--hud-hidden');
      unmountHud(speed.element);
      unmountHud(flyHintLine);
    },
  };
}
