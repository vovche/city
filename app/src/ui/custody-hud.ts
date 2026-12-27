// The words of a detention: what happens, the time left in the cell, the things to do there, and
// the short dark between two places.
import './custody-hud.css';
import type { Phase } from '../police/detention';
import { mountHud, unmountHud } from './hud-regions';

export interface CustodyHud {
  /** The line of what happens now; null hides it. */
  caption(text: string | null, phase?: Phase): void;
  /** Seconds left behind bars; null outside the cell. */
  countdown(leftS: number | null): void;
  /** Shows the button of the dinner. */
  dinner(waits: boolean): void;
  /** Dark at once, lifts by itself. */
  blink(): void;
  dispose(): void;
}

export interface CustodyActions {
  skip(): void;
  sit(): void;
  lie(): void;
  emotes(): void;
  eat(): void;
}

export function createCustodyHud(actions: CustodyActions): CustodyHud {
  const make = (tag: string, id: string): HTMLElement => {
    const element = document.createElement(tag);
    element.id = id;
    element.hidden = true;
    return element;
  };
  const caption = make('div', 'bell-custody');
  caption.setAttribute('role', 'status');
  const label = document.createElement('span');
  const line = document.createElement('strong');
  const action = (key: string, name: string, act: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    const hint = document.createElement('kbd');
    hint.textContent = key;
    button.setAttribute('aria-keyshortcuts', key);
    button.append(hint, name);
    button.addEventListener('click', () => {
      button.blur();
      act();
    });
    return button;
  };
  const skip = action('K', 'Пропустити поїздку', actions.skip);
  skip.id = 'bell-ride-skip';
  skip.hidden = true;
  caption.append(label, line, skip);
  const cell = make('div', 'bell-cell');
  const time = document.createElement('div');
  time.className = 'bell-cell__time';
  const row = document.createElement('div');
  row.className = 'bell-cell__actions';
  const eat = action('F', 'Поїсти', actions.eat);
  row.append(
    action('Z', 'Сісти', actions.sit),
    action('X', 'Лягти', actions.lie),
    action('E', 'Рухи', actions.emotes),
    eat,
  );
  eat.hidden = true;
  cell.append(time, row);
  const dark = document.createElement('div');
  dark.id = 'bell-custody-dark';
  document.body.append(dark);
  mountHud(caption, 'top-center');
  mountHud(cell, 'bottom');

  return {
    caption(text, phase) {
      if (caption.hidden !== (text === null)) caption.hidden = text === null;
      if (text !== null && line.textContent !== text) line.textContent = text;
      if (caption.dataset.phase === (phase ?? '')) return;
      caption.dataset.phase = phase ?? '';
      caption.classList.toggle('bell-stage', !!phase && phase !== 'cell' && phase !== 'open');
      label.textContent =
        phase === 'drive' || phase === 'unload'
          ? 'Дорога'
          : phase === 'desk' || phase === 'process' || phase === 'lead'
            ? 'Відділок'
            : phase === 'cell' || phase === 'open'
              ? 'Камера'
              : 'Поліція';
      skip.hidden = phase !== 'drive';
    },
    countdown(leftS) {
      if (cell.hidden !== (leftS === null)) cell.hidden = leftS === null;
      if (leftS === null) return;
      const whole = Math.ceil(leftS);
      const text =
        whole > 0
          ? `Залишилось ${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
          : 'Двері відчинено';
      if (time.textContent !== text) time.textContent = text;
    },
    dinner(waits) {
      if (eat.hidden === waits) eat.hidden = !waits;
    },
    blink() {
      dark.classList.remove('bell-blink');
      void dark.offsetWidth;
      dark.classList.add('bell-blink');
    },
    dispose() {
      unmountHud(caption);
      unmountHud(cell);
      dark.remove();
    },
  };
}
