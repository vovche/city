// The key list of the «Керування» tab.
import { HOTKEYS } from '../hotkeys';
import { element, type Row } from './controls';

export function createTouchHelp(): Row {
  const help = element('details', 'dash__help');
  const tips = element('dl', 'dash__keys');
  const tip = (gesture: string, text: string) =>
    tips.append(element('dt', '', gesture), element('dd', '', text));
  tip(
    'Ліворуч',
    'Ведіть пальцем, щоб іти або кермувати. Без педалей рух угору дає газ, униз — задній хід.',
  );
  tip(
    'Праворуч',
    'Проведіть по вільному місцю для огляду. У машині виберіть камеру «Огляд» або «Салон».',
  );
  tip('Біг', 'Ведіть палець за межі кола, щоб бігти. Поверніть до центра, щоб перейти на крок.');
  tip('Педалі', 'Кермуючи лівою рукою, тримайте «Газ» правою або пересуньте палець на гальмо.');
  tip('Задній хід', 'Зупиніться, відпустіть гальмо й натисніть його ще раз.');
  help.append(element('summary', '', 'Сенсорне керування'), tips);
  return { element: help, sync: () => undefined };
}

export function createHelp(): Row {
  const help = element('details', 'dash__help');
  help.id = 'bell-settings-help';
  help.open = true;
  const keys = element('dl', 'dash__keys');
  for (const [key, what] of HOTKEYS) keys.append(element('dt', '', key), element('dd', '', what));
  help.append(element('summary', '', 'Клавіші'), keys);
  return { element: help, sync: () => undefined };
}
