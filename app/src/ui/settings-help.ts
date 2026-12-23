// Collapsible hotkey cheat sheet inside the settings dialog (kept out of settings.ts size).
import { HOTKEYS } from './hud';

export interface SettingsHelp {
  element: HTMLDetailsElement;
  show(): void;
}

export function createSettingsHelp(): SettingsHelp {
  const help = document.createElement('details');
  help.className = 'bell-settings__help';
  help.id = 'bell-settings-help';
  const summary = document.createElement('summary');
  summary.className = 'bell-settings__summary';
  summary.textContent = 'Підказки з керування';
  const keys = document.createElement('dl');
  keys.className = 'bell-settings__keys';
  const note = document.createElement('p');
  note.className = 'bell-settings__note';
  note.textContent = 'На телефоні сенсорні кнопки вмикаються тут, у розділі «Керування».';
  help.append(summary, keys, note);

  for (const [what, detail] of HOTKEYS) {
    const dt = document.createElement('dt');
    dt.textContent = what;
    const dd = document.createElement('dd');
    dd.textContent = detail;
    keys.append(dt, dd);
  }

  return {
    element: help,
    show() {
      help.open = true;
      help.scrollIntoView({ block: 'nearest' });
    },
  };
}
