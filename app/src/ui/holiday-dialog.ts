// The window of a thing: its picture and description, which stay for the time it takes to read
// them; a question where the step has one; progress only after the last button. Escape and ✕ work
// once the time is up, and give nothing.
import { READING, readingMs } from '../calendar/reading';
import type { Ask, Step } from '../calendar/types';
import { pushEscapeLayer } from './escape';
import { artPicture } from './holiday-art';
import { button, make } from './holiday-dom';
import { readingGate, type Gate } from './reading-gate';

export interface HolidayDialog {
  element: HTMLElement;
  readonly isOpen: boolean;
  /** `solved` is called once, after everything has been read and answered. */
  show(step: Step, solved: () => void): void;
  close(): void;
}

export interface DialogHooks {
  onOpen(): void;
  onClose(): void;
  /** True while something covers the window: the reading time stands still. */
  paused(): boolean;
}

export function createHolidayDialog(hooks: DialogHooks): HolidayDialog {
  const element = make('div', 'bell-holiday');
  element.id = 'bell-holiday-dialog';
  element.setAttribute('role', 'dialog');
  element.hidden = true;
  let gate: Gate | null = null;
  let leaveEscape: (() => void) | null = null;
  let shut: HTMLButtonElement | null = null;

  const lock = (): void => {
    leaveEscape?.();
    leaveEscape = null;
    if (shut) shut.hidden = true;
  };
  const close = (): void => {
    if (element.hidden) return;
    gate?.stop();
    lock();
    element.hidden = true;
    element.replaceChildren();
    hooks.onClose();
  };

  /** Holds `buttons` and the ways out until `ms` of reading have passed. */
  const hold = (ms: number, buttons: HTMLButtonElement[], place: HTMLElement): void => {
    gate?.stop();
    lock();
    gate = readingGate(ms, buttons, hooks.paused, () => {
      if (shut) shut.hidden = false;
      leaveEscape = pushEscapeLayer(close);
    });
    place.replaceChildren(gate.bar);
  };

  const show = (step: Step, solved: () => void): void => {
    const body = make('div', 'bell-holiday__body');
    const bar = make('div', 'bell-holiday__timer');
    shut = button('✕', close, 'bell-holiday__close');
    shut.setAttribute('aria-label', 'Закрити');
    element.replaceChildren(
      make('h3', 'bell-holiday__name', step.name),
      artPicture(step.art ?? step.shape),
      body,
      bar,
      shut,
    );
    element.scrollTop = 0;

    /** A question; a wrong answer makes the options wait, with the reminder shown. */
    const question = (ask: Ask, reminder: string, right: () => void): void => {
      const wrong = make('p', 'bell-holiday__wrong');
      const options = ask.options.map((option, i) =>
        button(option, () => {
          if (i === ask.answer) return right();
          wrong.textContent = reminder
            ? `Не зовсім. Перечитайте: ${reminder}`
            : 'Не зовсім. Подумайте ще!';
          hold(Math.max(READING.retryMs, reminder ? readingMs(reminder) : 0), options, bar);
        }),
      );
      body.replaceChildren(make('p', 'bell-holiday__task', ask.q), ...options, wrong);
      hold(readingMs(ask.q, ...ask.options), options, bar);
    };

    const finish = (): void => {
      solved();
      close();
    };
    const tell = (): void => {
      const check = step.check;
      const next = button('Далі', () => (check ? question(check, step.fact, finish) : finish()));
      body.replaceChildren(make('p', 'bell-holiday__fact', step.fact), next);
      hold(readingMs(step.name, step.fact), [next], bar);
    };

    if (step.ask) question(step.ask, '', tell);
    else tell();
    if (element.hidden) {
      element.hidden = false;
      hooks.onOpen();
    }
  };

  return {
    element,
    get isOpen() {
      return !element.hidden;
    },
    show,
    close,
  };
}
