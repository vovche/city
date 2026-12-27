// Moves the player shows: the panel, its key, and the camera that turns to the face meanwhile.
import type { PlayerInput } from '../game/state';
import { mocking } from '../inspection/intake';
import { lockPointer } from '../input/pointer-lock';
import type { ClipName } from '../render/avatars/people-clips';
import { createEmotesPanel, type Emote } from '../ui/emotes-panel';
import type { Session } from './session';

export interface Emotes {
  toggle(): void;
  /** Shows one move, the camera turned to it; false when this is no moment for it. */
  play(emote: Emote): boolean;
  /** Ends the move that shows. */
  stop(): void;
  /** Called with the clip when a move starts and with null when it stops. */
  setListener(fn: ((clip: ClipName | null) => void) | null): void;
  update(dt: number): void;
  /** The first step ends the move; may change the input of this tick. */
  steer(sample: PlayerInput): void;
}

/** Looks a little down on the player, rad. */
const VIEW_PITCH = -0.16;
/** The view is a little from the side, rad. */
const VIEW_ASIDE = 0.35;
/** How long the body may take to load before the move is given up, s. */
const LATE_S = 2;

export function createEmotes(s: Session): Emotes {
  const { playerCamera } = s;
  let wasLocked = false;
  /** The camera has been turned to the face and must be turned back. */
  let facing = false;
  let shown: Emote | null = null;
  let age = 0;
  let listener: ((clip: ClipName | null) => void) | null = null;

  const available = (): boolean =>
    s.walk &&
    s.current !== null &&
    !s.driveActive &&
    !s.heliActive &&
    !s.editor &&
    !s.stage &&
    (!s.site?.calm || s.law?.inCell() === true);

  const turnBack = (): void => {
    if (!facing) return;
    facing = false;
    if (playerCamera.shown === 'orbit') playerCamera.borrow(null);
    if (playerCamera.mode !== 'orbit' && s.current) s.input.setLook(s.current.yaw, 0);
  };
  const stop = (): void => {
    if (!shown) return;
    if (playerCamera.body.acting() === shown.clip) playerCamera.body.stop();
    shown = null;
    turnBack();
    listener?.(null);
  };

  const show = (emote: Emote): void => {
    if (!available()) return;
    shown = emote;
    age = 0;
    s.stats?.deed('emote');
    playerCamera.body.act(emote.clip, { hold: emote.hold });
    if (playerCamera.mode !== 'orbit' && !facing) {
      facing = true;
      playerCamera.borrow('orbit');
      s.input.setLook(s.current!.yaw + Math.PI + VIEW_ASIDE, VIEW_PITCH);
    }
    listener?.(emote.clip);
  };

  let warned = false;
  const panel = createEmotesPanel({
    warning() {
      warned = s.inspectorWatching?.() ?? false;
      return warned ? mocking : null;
    },
    onChoose(emote) {
      show(emote);
      if (warned && shown === emote && mocking(emote.clip)) s.mockInspector?.();
      if (wasLocked) lockPointer(s.canvas);
    },
    onOpen() {
      wasLocked = document.pointerLockElement === s.canvas;
      playerCamera.body.preload();
      s.setKeyboardOwner('emotes', true);
    },
    onClose: () => s.setKeyboardOwner('emotes', false),
  });
  const toggle = (): void => {
    if (panel.isOpen) panel.close();
    else if (available() && !s.keyboardOwned()) panel.open();
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyE' || event.repeat || event.ctrlKey || event.metaKey) return;
    if (panel.isOpen || available()) toggle();
  };
  addEventListener('keydown', onKeyDown);
  s.onDispose(() => {
    removeEventListener('keydown', onKeyDown);
    panel.dispose();
  });

  return {
    toggle,
    stop,
    setListener(fn) {
      listener = fn;
    },
    play(emote) {
      show(emote);
      return shown === emote;
    },
    update(dt) {
      if (panel.isOpen && !available()) panel.close();
      if (!shown) return;
      age += dt;
      // The player chose another camera: it stays.
      if (facing && playerCamera.shown !== 'orbit') facing = false;
      const done = age > LATE_S && playerCamera.body.acting() !== shown.clip;
      if (done || !available() || s.impacts.kind()) stop();
    },
    steer(sample) {
      if (!shown) return;
      if (sample.forward === 0 && sample.strafe === 0 && sample.buttons === 0) return;
      const turned = facing;
      stop();
      // This one step was still read from the camera in front of the player.
      if (turned && s.current) sample.yaw = s.current.yaw;
    },
  };
}
