// The «Діагностика» group of the settings dialog; kept separate so settings.ts stays small.
import { DIAG_LABELS, DIAG_ORDER, type DiagKey, type DiagSettings } from './diag-settings';

export interface DiagGroupOptions {
  get(): DiagSettings;
  set(key: DiagKey, value: boolean): void;
}

export interface DiagGroup {
  element: HTMLElement;
  sync(): void;
}

export function createDiagGroup(options: DiagGroupOptions): DiagGroup {
  const section = document.createElement('section');
  section.className = 'bell-settings__group';
  section.dataset.group = 'diag';
  const caption = document.createElement('h3');
  caption.className = 'bell-settings__caption';
  caption.textContent = 'Діагностика';
  section.append(caption);

  const boxes = new Map<DiagKey, HTMLInputElement>();
  for (const key of DIAG_ORDER) {
    const row = document.createElement('label');
    row.className = 'bell-settings__check';
    row.htmlFor = `bell-diag-${key}`;
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = `bell-diag-${key}`;
    input.addEventListener('change', () => options.set(key, input.checked));
    const text = document.createElement('span');
    text.textContent = DIAG_LABELS[key];
    row.append(input, text);
    section.append(row);
    boxes.set(key, input);
  }

  const sync = (): void => {
    const settings = options.get();
    for (const [key, input] of boxes) input.checked = settings[key];
  };
  sync();
  return { element: section, sync };
}
