// What the football and the hockey of the stadium share: the score strip with its buttons, and the
// camera that takes the picture over while a moment is shown again.
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { pushEscapeLayer } from '../ui/escape';
import { mountHud, unmountHud } from '../ui/hud-regions';
import type { Session } from './session';
import { replayDetail } from './replay-detail';

export function matchBar(home: string, away: string) {
  const bar = document.createElement('div');
  bar.className = 'bell-match';
  bar.hidden = true;
  const strip = document.createElement('div');
  strip.className = 'bell-match-score';
  const names = [home, away].map(name => {
    const span = document.createElement('span');
    span.textContent = name;
    return span;
  });
  const score = document.createElement('b'),
    clock = document.createElement('time');
  strip.append(names[0]!, score, names[1]!, clock);
  const controls = document.createElement('div');
  controls.className = 'bell-match-controls';
  bar.append(strip, controls);
  mountHud(bar, 'top-center');
  return {
    strip,
    button(text: string, action: () => void): HTMLButtonElement {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.onclick = () => {
        b.blur();
        action();
      };
      controls.append(b);
      return b;
    },
    hide(hidden: boolean): void {
      if (bar.hidden !== hidden) bar.hidden = hidden;
    },
    show(result: string, label: string, replay: boolean): void {
      if (score.textContent !== result) score.textContent = result;
      if (clock.textContent !== label) clock.textContent = label;
      clock.toggleAttribute('data-replay', replay);
    },
    dispose: () => unmountHud(bar),
  };
}

/** Takes the camera and the keys; `onClose` runs when Escape or another mode gives them back. */
export function createReplayStage(s: Session, name: string, onClose: () => void) {
  let camera: UniversalCamera | null = null;
  let before = s.scene.activeCamera,
    leave: (() => void) | undefined,
    restore: (() => void) | undefined;
  const stage = { step: () => {}, skip: close };
  function close(): void {
    if (!camera) return;
    const own = camera;
    camera = null;
    leave?.();
    restore?.();
    s.setKeyboardOwner('replay', false);
    if (s.stage === stage) s.stage = null;
    if (s.scene.activeCamera === own) s.scene.activeCamera = before;
    own.dispose();
    onClose();
  }
  return {
    camera: () => camera,
    close,
    /** False when something else holds the player. */
    open(): boolean {
      if (camera) return true;
      if (s.stage || s.keyboardOwned() || s.driveActive || s.heliActive || s.replays?.playing)
        return false;
      before = s.scene.activeCamera;
      camera = new UniversalCamera(name, before!.globalPosition.clone(), s.scene);
      camera.inputs.clear();
      camera.getViewMatrix(true);
      camera.minZ = 0.08;
      camera.maxZ = before!.maxZ;
      s.scene.activeCamera = camera;
      s.stage = stage;
      s.setKeyboardOwner('replay', true);
      leave = pushEscapeLayer(close);
      restore = replayDetail(s);
      return true;
    },
    /** Whether the strip of the match belongs on the screen of somebody so far from it, m. */
    watching: (distance: number, near: number): boolean =>
      !!camera ||
      (!s.site &&
        !s.editor &&
        !s.stage &&
        !s.driveActive &&
        !s.heliActive &&
        !s.gliding &&
        distance < near),
  };
}
