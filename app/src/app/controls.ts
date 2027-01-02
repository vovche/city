// Everything the player touches: keyboard and mouse, on-screen buttons, HUD, settings and the
// appearance editor. Panels that need the map are in `panels.ts`.
import { createPlayerInput } from '../input/player-input';
import { steers } from '../input/steering';
import { loadLook, saveLook } from '../render/avatars/player-look';
import { createAppearanceEditor } from '../ui/appearance-editor';
import type { DiagKey, DiagSettings } from '../ui/diag-settings';
import { createFullscreenButton } from '../ui/hud-bar';
import { createHud } from '../ui/hud';
import { readTouchChoice } from '../ui/dashboard/settings-port';
import { mountHud, unmountHud } from '../ui/hud-regions';
import { loadPreferences, type CameraChoice } from '../ui/preferences';
import { createTouchControls, type TouchMode } from '../ui/touch-controls';
import { createBrawl } from './brawl';
import { createCarRadio, type CarRadio } from './car-radio';
import { createDriving, type Driving } from './driving';
import { createEconomy } from './economy';
import { createEmotes } from './emotes';
import { createGameDashboard } from './game-dashboard';
import { createGameSettings, dropLaunchOption } from './game-settings';
import { createCompassFeed } from './compass';
import { createAirRace } from './air-race';
import { createHoliday } from './holiday';
import { createDrivingExam } from './driving-exam';
import { createOrders } from './orders';
import { createLaw } from './law';
import { createRescue } from './rescue';
import { createStadiumKicks } from './stadium-kicks';
import { createArena } from './arena';
import { createPanels, type Panels } from './panels';
import { createReplays } from './replays';
import { installImpacts } from './player-impacts';
import type { Session } from './session';
import { AT_HOME, TOWN } from './town';

export interface ControlsOptions {
  storage: Storage | null;
  coarsePointer: boolean;
  layersReady(): boolean;
  getDiag(): DiagSettings;
  setDiag(key: DiagKey, value: boolean): void;
}

/** `?touch=` wins, else the saved choice, else auto by pointer type. */
function initialTouchMode(s: Session, storage: Storage | null): TouchMode {
  if (new URLSearchParams(location.search).has('touch')) return s.params.touch;
  return readTouchChoice(storage) ?? s.params.touch;
}

export function installControls(
  s: Session,
  options: ControlsOptions,
): {
  driving: Driving;
  panels: Panels;
  carRadio: CarRadio;
  port: ReturnType<typeof createGameSettings>;
} {
  const { storage } = options;
  const { playerCamera, params } = s;
  let touchMode = initialTouchMode(s, storage);
  /** The appearance editor shows the own body in third person and restores first person after. */
  let restoreFirstPerson = false;

  const lookAhead = (): void =>
    s.input.setLook(s.current?.yaw ?? s.input.getLook().yaw, s.input.getLook().pitch);
  const changeCamera = (change: () => void): void => {
    // A camera chosen while the editor is open is explicit: closing must not overwrite it.
    if (s.owns('appearance')) restoreFirstPerson = false;
    change();
    if (playerCamera.mode !== 'orbit') lookAhead();
  };
  const carCamera = () => (s.driveActive ? s.drive?.chase : undefined);
  const toggleCamera = (): void => {
    const chase = carCamera();
    if (chase) chase.cycle();
    else changeCamera(playerCamera.toggle);
  };
  const setCamera = (mode: CameraChoice): void => {
    changeCamera(() => playerCamera.setMode(mode));
    s.touchControls.refreshCamera();
  };

  s.input = createPlayerInput(s.canvas, toggleCamera, {
    touch: touchMode,
    getCameraMode: () => playerCamera.shown,
    carOrbit: () => {
      const chase = carCamera();
      return chase?.view === 'orbit' || chase?.view === 'cockpit' ? chase : undefined;
    },
    // A driver or a rower in any camera keeps signed throttle and steering.
    getVehicle: () => steers(s),
    getCarSpeed: () => (s.driveActive ? s.drive?.pose().speed : undefined),
    canRun: () => !!s.walkerOnRoad() && !steers(s) && !s.walker?.climbing(),
    onReleaseHolds: () => s.touchControls?.releaseHolds(),
    getClimbing: () => s.walker?.climbing() ?? false,
    getBusPassenger: () => s.buses?.aboard() ?? false,
    isAiming: () => s.kicks?.state() != null,
    getPlayerYaw: () => s.current?.yaw ?? s.input.getLook().yaw,
    onTouchStick: state => s.touchControls?.updateStick(state),
  });
  installImpacts(s);

  s.hudTop = document.createElement('div');
  s.hudTop.id = 'bell-hud-top';
  s.hudTop.className = 'bell-hud-top';
  s.hudTop.append(createFullscreenButton());
  mountHud(s.hudTop, 'top-right');
  s.hud = createHud({
    initialMinimal: params.minimal ?? undefined,
    onMinimalChange: () => dropLaunchOption('minimal'),
    initialSpeedVisible: options.getDiag().speed,
    onHudHiddenChange: hidden => s.diagnostics?.setHudHidden(hidden),
    canToggleHud: () => !s.keyboardOwned(),
  });

  const carRadio = createCarRadio(
    s,
    storage,
    () => loadPreferences(storage),
    () => panels.closeCoordinates(),
  );
  const panels = createPanels(s, carRadio.closePanel);
  s.touchControls = createTouchControls({
    mode: touchMode,
    getCameraMode: () => carCamera()?.view ?? playerCamera.mode,
    onJump: () => s.input.pressJump(),
    onView: toggleCamera,
    onSprint: down => s.input.setSprinting(down),
    onDrift: down => s.input.setHandbrake(down),
    onPedals: (gas, brake) => s.input.setPedals(gas, brake),
    onSeatChange: () => s.input.releaseTouch(),
    onVehicle: () => driving.toggle(),
    onEmotes: () => s.emotes?.toggle(),
    onRoof: () => driving.toggleRoof(),
    onFlyUp: down => (s.flyTouch.up = down),
    onFlyDown: down => (s.flyTouch.down = down),
    onFlyBoost: down => (s.flyTouch.boost = down),
  });
  s.economy = createEconomy(s, storage);
  s.holiday = createHoliday(s, storage);
  if (AT_HOME && s.params.mode !== 'build') {
    s.orders = createOrders(s);
    s.exam = createDrivingExam(s, storage);
    s.kicks = createStadiumKicks(s, storage);
    s.arena = createArena(s, storage);
  }
  if (TOWN.id === 'kamianets' && s.params.mode !== 'build') s.race = createAirRace(s, storage);
  const driving = createDriving(s, { onCar: carRadio.setCar, storage });
  s.emotes = createEmotes(s);
  s.brawl = createBrawl(s);
  // The police live in the station of Okhtyrka.
  if (AT_HOME) s.law = createLaw(s, () => driving);
  if (s.params.mode !== 'build') createCompassFeed(s);
  s.replays = createReplays(s);
  s.rescue = createRescue(s);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'KeyG' && !event.repeat && !s.keyboardOwned()) driving.toggle();
  };
  addEventListener('keydown', onKeyDown);

  const look = loadLook(storage);
  playerCamera.setLook(look);
  s.look = look;
  const appearanceEditor = createAppearanceEditor({
    initial: look,
    onChange: next => {
      playerCamera.setLook(next);
      s.look = next;
      saveLook(next, storage);
    },
    // First person shows the own body without a head: show it whole while the editor is open.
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

  const port = createGameSettings(s, {
    storage,
    coarsePointer: options.coarsePointer,
    getDiag: options.getDiag,
    setDiag: options.setDiag,
    getTouch: () => touchMode,
    setTouch(next) {
      touchMode = next;
      s.touchControls.setMode(next);
      s.input.setTouch(next);
    },
    setCamera,
    carRadio,
  });
  s.settings = createGameDashboard(s, {
    port,
    getDiag: options.getDiag,
    setDiag: options.setDiag,
    layersReady: options.layersReady,
    openAppearance: appearanceEditor.open,
    openCoordinates: panels.openCoordinates,
    hasCoordinates: panels.hasCoordinates,
  });

  s.onDispose(() => {
    removeEventListener('keydown', onKeyDown);
    s.settings.dispose();
    s.hud.dispose();
    s.touchControls.dispose();
    appearanceEditor.dispose();
    unmountHud(s.hudTop);
  });
  return { driving, panels, carRadio, port };
}
