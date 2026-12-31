// A window of questions in the middle of the screen: heading, ✕, Escape and the number keys. The
// driving exam (exam-panel.ts) and the tourist (tourist-panel.ts) fill it.
import './exam.css';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

export const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};
export const button = (cls: string, text: string, click: () => void): HTMLButtonElement => {
  const node = el('button', cls, text);
  node.type = 'button';
  node.onclick = click;
  return node;
};

export interface Sheet {
  readonly isOpen: boolean;
  readonly body: HTMLElement;
  show(heading: string, ...content: HTMLElement[]): void;
  /** What closing the open window means; forgotten once it is closed. */
  onLeave(run: () => void): void;
  /** Closed by the player. */
  close(): void;
  /** Closed by the game: `onLeave` is not called. */
  dismiss(): void;
  dispose(): void;
}

export function createSheet(
  id: string,
  label: string,
  hooks: { onOpen(): void; onClose(): void },
): Sheet {
  const panel = el('div', 'bell-exam-sheet');
  panel.id = id;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', label);
  panel.hidden = true;
  const title = el('span', '');
  const head = el('div', 'bell-exam-sheet__head');
  const body = el('div', 'bell-exam-sheet__body');
  let leaveEscape: (() => void) | null = null;
  let leave: (() => void) | null = null;

  const close = (): void => {
    if (panel.hidden) return;
    panel.hidden = true;
    leaveEscape?.();
    leaveEscape = null;
    removeEventListener('keydown', onKeyDown);
    hooks.onClose();
    const then = leave;
    leave = null;
    then?.();
  };
  const dismiss = (): void => {
    leave = null;
    close();
  };
  /** 1, 2, 3 press the buttons of the window. */
  const onKeyDown = (event: KeyboardEvent): void => {
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
    if (!n || event.repeat) return;
    body.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')[Number(n[1]) - 1]?.click();
  };
  const shut = button('bell-exam-sheet__close', '✕', close);
  shut.setAttribute('aria-label', 'Закрити');
  head.append(title, shut);
  panel.append(head, body);
  mountHud(panel, 'center');

  return {
    get isOpen() {
      return !panel.hidden;
    },
    body,
    show(heading, ...content) {
      title.textContent = heading;
      body.replaceChildren(...content);
      const opened = panel.hidden;
      panel.hidden = false;
      body.scrollTop = 0;
      if (!opened) return;
      leaveEscape = pushEscapeLayer(close);
      addEventListener('keydown', onKeyDown);
      hooks.onOpen();
    },
    onLeave: run => void (leave = run),
    close,
    dismiss,
    dispose() {
      dismiss();
      unmountHud(panel);
    },
  };
}
