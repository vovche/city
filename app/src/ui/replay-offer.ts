// A small invitation after an epic moment. It takes no keyboard and goes away by itself.
import './replay.css';
import { mountHud, unmountHud } from './hud-regions';

const SHOWN_MS = 9000;

export function createReplayOffer() {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'bell-replay-offer';
  button.className = 'bell-chip bell-replay-offer';
  button.hidden = true;
  mountHud(button, 'top-center', { order: 5 });
  let timer: ReturnType<typeof setTimeout> | null = null;
  let action: (() => void) | null = null;
  const hide = (): void => {
    button.hidden = true;
    action = null;
    if (timer) clearTimeout(timer);
  };
  button.addEventListener('click', () => {
    const run = action;
    button.blur();
    hide();
    run?.();
  });
  const put = (text: string, run: (() => void) | null): void => {
    hide();
    action = run;
    button.textContent = text;
    button.hidden = false;
    timer = setTimeout(hide, SHOWN_MS);
  };
  return {
    show: (title: string, watch: () => void) => put(`🎬 ${title} — подивитися`, watch),
    note: (text: string) => put(text, null),
    hide,
    dispose() {
      hide();
      unmountHud(button);
    },
  };
}
