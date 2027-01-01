// A task on the screen: the button that opens it, then how far it is, and what is said about it.
// The driving exam and the road crew.
import './exam.css';
import { mountHud, unmountHud } from './hud-regions';

/** A line stays for a moment and longer the more there is to read, ms. */
const LINE_MS = 3500;
const LETTER_MS = 55;

export interface TaskHud {
  /** How far the task under way is; null = none. */
  show(state: string | null): void;
  say(text: string, mistake?: boolean): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

export interface TaskButton {
  id: string;
  icon: string;
  /** Beside the icon while nothing is under way. */
  word: string;
  name: string;
  key: string;
}

export function createTaskHud(task: TaskButton, open: () => void): TaskHud {
  const root = document.createElement('div');
  root.id = task.id;
  root.className = 'bell-exam';
  root.hidden = true;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bell-exam__button';
  button.title = `${task.name} (${task.key})`;
  button.setAttribute('aria-label', task.name);
  const sign = document.createElement('span');
  sign.textContent = task.icon;
  const words = document.createElement('b');
  words.textContent = ` ${task.word}`;
  button.append(sign, words);
  button.onclick = () => {
    button.blur();
    open();
  };
  const line = document.createElement('div');
  line.className = 'bell-exam__line';
  line.setAttribute('role', 'status');
  line.hidden = true;
  root.append(button, line);
  mountHud(root, 'top-left', { order: 7 });
  let hideAt = 0;
  let waiting: [text: string, mistake: boolean][] = [];

  const put = (text: string, mistake: boolean): void => {
    line.textContent = text;
    line.toggleAttribute('data-mistake', mistake);
    line.hidden = false;
    clearTimeout(hideAt);
    hideAt = window.setTimeout(
      () => {
        const next = waiting.shift();
        if (next) put(...next);
        else line.hidden = true;
      },
      LINE_MS + text.length * LETTER_MS,
    );
  };

  return {
    show(state) {
      const text = ` ${state ?? task.word}`;
      if (words.textContent !== text) words.textContent = text;
      root.toggleAttribute('data-exam', state !== null);
      if (state === null) waiting = [];
    },
    say(text, mistake = false) {
      // The way must be heard at once; a joke about a mistake is not cut off by it.
      if (!mistake && !line.hidden && line.hasAttribute('data-mistake')) waiting = [[text, false]];
      else put(text, mistake);
    },
    setVisible(visible) {
      if (root.hidden === visible) root.hidden = !visible;
    },
    dispose() {
      clearTimeout(hideAt);
      unmountHud(root);
    },
  };
}
