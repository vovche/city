// The button to give up and the words an officer shouts, shown while the police are after you.
import './surrender-hud.css';
import { mountHud, unmountHud } from './hud-regions';

export interface SurrenderHud {
  show(on: boolean, surrendered: boolean): void;
  /** A shout that stays for a moment. */
  shout(text: string): void;
  update(dt: number): void;
  dispose(): void;
}

const SHOUT_S = 2.5;

export function createSurrenderHud(toggle: () => void): SurrenderHud {
  const root = document.createElement('div');
  root.id = 'bell-surrender';
  root.hidden = true;
  const words = document.createElement('div');
  words.className = 'bell-surrender__shout';
  words.setAttribute('role', 'alert');
  const button = document.createElement('button');
  button.type = 'button';
  button.addEventListener('click', () => {
    button.blur();
    toggle();
  });
  root.append(words, button);
  mountHud(root, 'bottom');
  let shoutS = 0;
  return {
    show(on, surrendered) {
      root.hidden = !on;
      const text = surrendered ? 'Опустити руки (Y)' : '🙌 Здатися (Y)';
      if (button.textContent !== text) button.textContent = text;
    },
    shout(text) {
      words.textContent = text;
      shoutS = SHOUT_S;
    },
    update(dt) {
      if (shoutS > 0 && (shoutS -= dt) <= 0) words.textContent = '';
    },
    dispose() {
      unmountHud(root);
    },
  };
}
