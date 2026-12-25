// The controls of a running replay.
import './replay.css';
import { SHOT_TITLES, type ShotName } from '../replay/camera';

export interface ReplayBar {
  show(progress: number, paused: boolean): void;
  dispose(): void;
}

export interface ReplayBarOptions {
  onExit(): void;
  onPause(): void;
  onAgain(): void;
  /** The next camera; null = they take turns. */
  onCamera(): ShotName | null;
}

export function createReplayBar(options: ReplayBarOptions): ReplayBar {
  const root = document.createElement('div');
  root.id = 'bell-replay-bar';
  root.className = 'bell-replay-bar';
  const button = (id: string, text: string, onClick: () => void): HTMLButtonElement => {
    const made = document.createElement('button');
    made.type = 'button';
    made.id = id;
    made.className = 'city-button';
    made.textContent = text;
    made.addEventListener('click', () => {
      made.blur();
      onClick();
    });
    return made;
  };
  const progress = document.createElement('progress');
  progress.max = 1;
  const pause = button('bell-replay-pause', 'Пауза', options.onPause);
  const camera = button('bell-replay-camera', 'Камера: авто', () => {
    const shot = options.onCamera();
    camera.textContent = `Камера: ${shot ? SHOT_TITLES[shot] : 'авто'}`;
  });
  const again = button('bell-replay-again', 'Ще раз', options.onAgain);
  const exit = button('bell-replay-exit', 'До гри', options.onExit);
  root.append(progress, pause, again, camera, exit);
  document.body.append(root);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Space') {
      event.preventDefault();
      pause.click();
    } else if (event.code === 'KeyC') camera.click();
  };
  addEventListener('keydown', onKeyDown);
  let shownPause = false;
  return {
    show(value, paused) {
      progress.value = value;
      if (paused === shownPause) return;
      shownPause = paused;
      pause.textContent = paused ? 'Далі' : 'Пауза';
    },
    dispose() {
      removeEventListener('keydown', onKeyDown);
      root.remove();
    },
  };
}
