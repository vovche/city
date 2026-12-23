// Everything the player touches: keyboard and mouse, on-screen buttons, HUD, settings and the
// appearance editor. Panels that need the map are in `panels.ts`.
import { audioControlsShown } from '../audio/settings';
import { createPlayerInput } from '../input/player-input';
import { loadAppearance, saveAppearance } from '../render/avatars/appearance';
import { playerBodyVariant } from '../render/avatars/people-bodies';
import type { Quality } from '../render/quality-levels';
import { createAppearanceEditor } from '../ui/appearance-editor';
import type { DiagKey, DiagSettings } from '../ui/diag-settings';
import { createFullscreenButton } from '../ui/hud-bar';
import { createHud } from '../ui/hud';
import { createSettings } from '../ui/settings';
import { createTouchControls, type TouchMode } from '../ui/touch-controls';
import { createDriving, type Driving } from './driving';
import { createPanels, type Panels } from './panels';
import { installImpacts } from './player-impacts';
import type { Session } from './session';

/** Picks the walking body shape; changing it changes how every player looks. */
const PLAYER_BODY_ID = 'Гравець';
const TOUCH_KEY = 'bell-touch';

export interface ControlsOptions {
  storage: Storage | null;
  getQuality(): Quality;
  layersReady(): boolean;
  getDiag(): DiagSettings;
  setDiag(key: DiagKey, value: boolean): void;
}

/** `?touch=` wins, else the saved choice, else auto by pointer type. */
function initialTouchMode(s: Session, storage: Storage | null): TouchMode {
  if (new URLSearchParams(location.search).has('touch')) return s.params.touch;
  const saved = storage?.getItem(TOUCH_KEY);
  return saved === 'on' || saved === 'off' || saved === 'auto' ? saved : s.params.touch;
}

export function installControls(
  s: Session,
  options: ControlsOptions,
): { driving: Driving; panels: Panels } {
  const { storage } = options;
  const { playerCamera, params } = s;
  let touchMode = initialTouchMode(s, storage);
  /** The appearance editor shows the own body in third person and restores first person after. */
  let restoreFirstPerson = false;

  const lookAhead = (): void =>
    s.input.setLook(s.current?.yaw ?? s.input.getLook().yaw, s.input.getLook().pitch);
  const toggleCamera = (): void => {
    // A camera chosen while the editor is open is explicit: closing must not overwrite it.
    if (s.owns('appearance')) restoreFirstPerson = false;
    playerCamera.toggle();
    if (playerCamera.mode !== 'orbit') lookAhead();
  };

  s.input = createPlayerInput(s.canvas, toggleCamera, {
    touch: touchMode,
    getCameraMode: () => playerCamera.mode,
    // A driver in any camera keeps signed throttle and steering for the car.
    getVehicle: () => s.driveActive,
    getPlayerYaw: () => s.current?.yaw ?? s.input.getLook().yaw,
    onTouchStick: state => s.touchControls?.updateStick(state),
  });
  installImpacts(s);

  s.hudTop = document.createElement('div');
  s.hudTop.id = 'bell-hud-top';
  s.hudTop.className = 'bell-hud-top';
  s.hudTop.append(createFullscreenButton());
  document.body.append(s.hudTop);
  s.hud = createHud({
    initialMinimal: params.minimal ?? undefined,
    initialSpeedVisible: options.getDiag().speed,
    onHudHiddenChange: hidden => s.diagnostics?.setHudHidden(hidden),
    canToggleHud: () => !s.keyboardOwned(),
  });

  const panels = createPanels(s);
  s.touchControls = createTouchControls({
    mode: touchMode,
    getCameraMode: () => playerCamera.mode,
    onJump: () => s.input.pressJump(),
    onView: toggleCamera,
    onSprint: down => s.input.setSprinting(down),
    onVehicle: () => driving.toggle(),
    onFlyUp: down => (s.flyTouch.up = down),
    onFlyDown: down => (s.flyTouch.down = down),
    onFlyBoost: down => (s.flyTouch.boost = down),
  });
  const driving = createDriving(s, panels.openMap);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'KeyG' && !event.repeat && !s.keyboardOwned()) driving.toggle();
  };
  addEventListener('keydown', onKeyDown);

  let appearance = loadAppearance(storage);
  playerCamera.setBodyId(PLAYER_BODY_ID);
  playerCamera.setAppearance(appearance);
  const appearanceEditor = createAppearanceEditor({
    initial: appearance,
    bodyIndex: playerBodyVariant(PLAYER_BODY_ID),
    onPreview: next => {
      appearance = next;
      playerCamera.setAppearance(next);
      saveAppearance(next, storage);
    },
    onCommit: next => {
      appearance = next;
      saveAppearance(next, storage);
    },
    // The own body is invisible in first person: show it while the editor is open.
    onOpen: () => {
      s.setKeyboardOwner('appearance', true);
      if (playerCamera.mode !== 'first') return;
      restoreFirstPerson = true;
      playerCamera.setMode('third');
      lookAhead();
    },
    onClose: () => {
      s.setKeyboardOwner('appearance', false);
      if (restoreFirstPerson) playerCamera.setMode('first');
      restoreFirstPerson = false;
    },
  });

  s.settings = createSettings({
    mode: params.mode,
    layers: { controls: s.layerControls, isAvailable: options.layersReady },
    getQuality: options.getQuality,
    setQuality: next => s.quality.set(next),
    audio: s.audio,
    audioShown: audioControlsShown(location.search),
    getCameraMode: () => playerCamera.mode,
    cycleCamera: () => {
      toggleCamera();
      return playerCamera.mode;
    },
    getTouchMode: () => touchMode,
    setTouchMode: next => {
      touchMode = next;
      try {
        storage?.setItem(TOUCH_KEY, next);
      } catch {
        // not remembered
      }
      s.touchControls.setMode(next);
      s.input.setTouch(next);
    },
    getMinimal: () => s.hud.minimal,
    setMinimal: value => s.hud.toggleMinimal(value),
    openAppearance: () => appearanceEditor.toggle(),
    onOpenChange: open => s.setKeyboardOwner('settings', open),
    getDiag: options.getDiag,
    setDiag: options.setDiag,
    openCoordinates: panels.openCoordinates,
    hasCoordinates: panels.hasCoordinates,
    buttonParent: s.hudTop,
  });

  s.onDispose(() => {
    removeEventListener('keydown', onKeyDown);
    s.settings.dispose();
    s.hud.dispose();
    s.touchControls.dispose();
    appearanceEditor.dispose();
    s.hudTop.remove();
  });
  return { driving, panels };
}
