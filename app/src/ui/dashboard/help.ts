// The key list of the «Керування» tab.
import { HOTKEYS } from '../hotkeys';
import { element, type Row } from './controls';

export function createHelp(): Row {
  const help = element('details', 'dash__help');
  help.id = 'bell-settings-help';
  help.open = true;
  const keys = element('dl', 'dash__keys');
  for (const [key, what] of HOTKEYS) keys.append(element('dt', '', key), element('dd', '', what));
  help.append(element('summary', '', 'Клавіші'), keys);
  return { element: help, sync: () => undefined };
}
