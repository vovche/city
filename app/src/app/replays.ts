// Replays in the running game: records while the player plays, offers a fresh moment, and switches
// between the game and the replay of a clip. See docs/replays.md.
import { registerBuiltinKinds } from '../replay/builtin-kinds';
import { SHOTS, type ShotName } from '../replay/camera';
import type { Cut } from '../replay/timeline';
import { pushEscapeLayer } from '../ui/escape';
import { createReplayBar, type ReplayBar } from '../ui/replay-bar';
import { createReplayOffer } from '../ui/replay-offer';
import { createReplayPanel } from '../ui/replay-panel';
import { createLibrary, type Library } from './replay-library';
import { createReplayPlayer, type ReplayPlayer } from './replay-player';
import { createRecorder, type Recorder } from './replay-recorder';
import type { Session } from './session';

export interface Replays {
  /** True: the game stands still and `play` runs instead of it. */
  readonly playing: boolean;
  /** One frame of the game. */
  record(dt: number): void;
  /** One frame of the replay. */
  play(dt: number): void;
  open(): void;
  watch(id: string): Promise<boolean>;
  stop(): void;
  /** Saves the last seconds now. */
  saveLast(): Promise<boolean>;
  library: Library;
  stats(): ReturnType<Recorder['stats']> & { saved: ReturnType<Library['lastSaved']> };
}

export function createReplays(s: Session): Replays {
  registerBuiltinKinds();
  const library = createLibrary(s);
  const recorder = createRecorder(s);
  let player: ReplayPlayer | null = null;
  let bar: ReplayBar | null = null;
  let starting = false;
  /** Recording has failed once: the game goes on without it. */
  let broken = false;
  let releaseEscape: (() => void) | null = null;

  /** Scenes, knockouts and indoor places own the picture: no replay over them. */
  const busy = (): boolean =>
    !!(s.stage || s.impacts.kind() || s.law?.detained() || s.site || s.editor || !s.walk);

  const save = async (cut: Cut, offered: boolean): Promise<boolean> => {
    try {
      const meta = await library.save(cut);
      if (!meta) offer.note('Реплеї заповнені зірочками: зніми кілька, щоб зберігати нові');
      else if (offered) offer.show(meta.title, () => void replays.watch(meta.id));
      return meta !== null;
    } catch (error) {
      console.warn(`replay: ${String(error)}`);
      return false;
    }
  };

  const stop = (): void => {
    if (!player) return;
    player.stop();
    player = null;
    bar?.dispose();
    bar = null;
    releaseEscape?.();
    releaseEscape = null;
    document.body.classList.remove('bell-replaying');
    s.setKeyboardOwner('replay', false);
  };

  const watch = async (id: string): Promise<boolean> => {
    if (starting || player || busy()) return false;
    starting = true;
    try {
      const clip = await library.load(id);
      if (!clip || busy()) return false;
      panel.close();
      offer.hide();
      s.setKeyboardOwner('replay', true);
      if (document.pointerLockElement) document.exitPointerLock();
      // Silences the tyres of the car left behind.
      const pose = s.drive?.pose();
      if (pose) s.drift?.update(0, pose, { travel: 0, slipAngle: 0, slide: 0, steer: 0 });
      player = await createReplayPlayer(s, clip);
      document.body.classList.add('bell-replaying');
      let shot: ShotName | null = null;
      bar = createReplayBar({
        onExit: stop,
        onPause: () => void (player && (player.paused = !player.paused)),
        onAgain: () => player?.restart(),
        onCamera() {
          shot = shot === null ? SHOTS[0]! : (SHOTS[SHOTS.indexOf(shot) + 1] ?? null);
          player?.choose(shot);
          return shot;
        },
      });
      releaseEscape = pushEscapeLayer(stop, true);
      return true;
    } catch (error) {
      console.warn(`replay: ${String(error)}`);
      s.setKeyboardOwner('replay', false);
      return false;
    } finally {
      starting = false;
    }
  };

  const offer = createReplayOffer();
  const saveLast = async (): Promise<boolean> => {
    const cut = recorder.last();
    return cut ? save(cut, false) : false;
  };
  const panel = createReplayPanel({
    library,
    watch,
    saveLast,
    busy,
    onOpenChange: open => s.setKeyboardOwner('replay', open),
  });

  const replays: Replays = {
    get playing() {
      return player !== null;
    },
    record(dt) {
      if (broken) return;
      try {
        const cut = recorder.update(dt);
        if (cut) void save(cut, true);
      } catch (error) {
        broken = true;
        console.warn(`replay recording stopped: ${String(error)}`);
      }
    },
    play(dt) {
      if (!player) return;
      try {
        player.update(dt);
        bar?.show(player.progress(), player.paused);
      } catch (error) {
        console.warn(`replay: ${String(error)}`);
        stop();
      }
    },
    open() {
      offer.hide();
      panel.open();
    },
    watch,
    stop,
    saveLast,
    library,
    stats: () => ({ ...recorder.stats(), saved: library.lastSaved() }),
  };

  s.onDispose(() => {
    stop();
    panel.dispose();
    offer.dispose();
  });
  return replays;
}
