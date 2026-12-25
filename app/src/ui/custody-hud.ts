// The words of a detention: what happens, the time left in the cell, the things to do there, and
// the short dark between two places.
import './custody-hud.css';
import { mountHud, unmountHud } from './hud-regions';

export interface CustodyHud {
  /** The line of what happens now; null hides it. */
  caption(text: string | null): void;
  /** Seconds left behind bars; null outside the cell. */
  countdown(leftS: number | null): void;
  /** Shows the button of the dinner. */
  dinner(waits: boolean): void;
  /** Dark at once, lifts by itself. */
  blink(): void;
  dispose(): void;
}

export interface CustodyActions {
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
  const cell = make('div', 'bell-cell');
  const time = document.createElement('div');
  time.className = 'bell-cell__time';
  const row = document.createElement('div');
  row.className = 'bell-cell__actions';
  for (const [label, act] of [
    ['Сісти (Z)', actions.sit],
    ['Лягти (X)', actions.lie],
    ['Рухи (E)', actions.emotes],
    ['Поїсти (F)', actions.eat],
  ] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      button.blur();
      act();
    });
    row.append(button);
  }
  const eat = row.lastElementChild as HTMLButtonElement;
  eat.hidden = true;
  cell.append(time, row);
  const dark = document.createElement('div');
  dark.id = 'bell-custody-dark';
  document.body.append(dark);
  mountHud(caption, 'top-center');
  mountHud(cell, 'bottom');

  return {
    caption(text) {
      caption.hidden = text === null;
      if (text !== null && caption.textContent !== text) caption.textContent = text;
    },
    countdown(leftS) {
      cell.hidden = leftS === null;
      if (leftS === null) return;
      const whole = Math.ceil(leftS);
      const text =
        whole > 0
          ? `Залишилось ${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
          : 'Двері відчинено — виходь!';
      if (time.textContent !== text) time.textContent = text;
    },
    dinner(waits) {
      eat.hidden = !waits;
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
