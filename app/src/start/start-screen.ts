// The page `/`: full-screen art, the game title and one link per mode. It loads without the
// engine or the map; `/drive`, `/fly` and `/build` skip it.
import './start-screen.css';
import type { CityMode } from '../app/params';
import { loadSettings, saveSettings } from '../audio/settings';
import { isQuality, parseQuality, QUALITIES, QUALITY_LABELS } from '../render/quality-levels';
import { createArt } from './art';

export const GAME_TITLE = 'Місто-герой';

const ENTRIES: ReadonlyArray<{ mode: CityMode; title: string }> = [
  { mode: 'drive', title: 'Грати' },
  { mode: 'fly', title: 'Політ' },
  { mode: 'build', title: 'Редактор мапи' },
];

const QUALITY_AUTO = '';
const NEXT_KEYS = new Set(['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD']);
const PREVIOUS_KEYS = new Set(['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA']);

/** Link to a mode page; the query (bench flags, `?quality=`…) travels along. */
export function modeHref(mode: CityMode, search: string, quality: string): string {
  const query = new URLSearchParams(search);
  const parsedQuality = parseQuality(quality);
  if (parsedQuality) query.set('quality', parsedQuality);
  else query.delete('quality');
  const text = query.toString();
  return `/${mode}${text ? `?${text}` : ''}`;
}

/** Index the arrow keys move to; the list wraps around. */
export function nextIndex(current: number, step: 1 | -1, count: number): number {
  if (current < 0) return step === 1 ? 0 : count - 1;
  return (current + step + count) % count;
}

function browserStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function showStartScreen(root: HTMLElement = document.body): void {
  const storage = browserStorage();
  const screen = element('main', 'start');
  screen.id = 'start-screen';

  const title = element('h1', 'start__title');
  const [first, second] = GAME_TITLE.split('-') as [string, string];
  title.append(`${first}-`, element('span', '', second));

  const menu = element('nav', 'start__menu');
  menu.setAttribute('aria-label', 'Режими гри');
  const links = ENTRIES.map(entry => {
    const link = element('a', 'start__button', entry.title);
    link.dataset.mode = entry.mode;
    return link;
  });
  const gear = element('button', 'start__button', '⚙');
  gear.type = 'button';
  gear.id = 'start-settings';
  gear.setAttribute('aria-label', 'Налаштування');
  gear.append(element('span', 'start__settings-label', 'Налаштування'));
  menu.append(...links, gear);

  let quality = parseQuality(new URLSearchParams(location.search).get('quality')) ?? QUALITY_AUTO;
  const syncLinks = (): void =>
    links.forEach((link, i) => {
      link.href = modeHref(ENTRIES[i]!.mode, location.search, quality);
    });
  syncLinks();

  // What matters before the start; the full settings are behind the gear in the game.
  const dialog = element('dialog', 'start__dialog');
  dialog.setAttribute('aria-labelledby', 'start-dialog-title');
  const heading = element('h2', '', 'Налаштування');
  heading.id = 'start-dialog-title';
  const qualityRow = element('label', 'start__row', 'Якість графіки');
  const select = element('select', '');
  select.append(new Option('Авто', QUALITY_AUTO));
  for (const q of QUALITIES) select.append(new Option(QUALITY_LABELS[q], q));
  select.value = isQuality(quality) ? quality : QUALITY_AUTO;
  select.addEventListener('change', () => {
    quality = select.value;
    syncLinks();
  });
  qualityRow.append(select);
  const soundRow = element('label', 'start__row', 'Звук');
  const sound = element('input', '');
  sound.type = 'checkbox';
  sound.checked = !loadSettings(storage, '').muted;
  sound.addEventListener('change', () =>
    saveSettings(storage, { ...loadSettings(storage, ''), muted: !sound.checked }),
  );
  soundRow.append(sound);
  const done = element('button', 'start__button start__button--on start__done', 'Готово');
  done.type = 'button';
  done.addEventListener('click', () => dialog.close());
  const credits = element('p', 'start__credits');
  const osm = element('a', '', '© учасники OpenStreetMap');
  osm.href = 'https://www.openstreetmap.org/copyright';
  const esa = element('a', '', 'Contains modified Copernicus Sentinel data 2025, processed by ESA');
  esa.href = 'https://dataspace.copernicus.eu/';
  const all = element('a', '', 'Ліцензії та подяки');
  all.href = '/credits.txt';
  for (const link of [osm, esa, all]) link.target = '_blank';
  credits.append(osm, ' · ', esa, ' · ', all);
  dialog.append(heading, qualityRow, soundRow, credits, done);
  // A click on the dimmed page closes the dialog; the native dialog handles Escape and focus.
  dialog.addEventListener('pointerdown', event => {
    const box = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (event.target === dialog && !inside) dialog.close();
  });
  gear.addEventListener('click', () => dialog.showModal());

  screen.append(createArt(), title, menu, dialog);
  root.append(screen);

  const buttons: HTMLElement[] = [...links, gear];
  // Focus, hover and the arrow keys share one orange button.
  for (const button of buttons) {
    button.addEventListener('focus', () => {
      for (const other of buttons) other.classList.toggle('start__button--on', other === button);
    });
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') button.focus({ preventScroll: true });
    });
  }
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || dialog.open) return;
    const step = NEXT_KEYS.has(event.code) ? 1 : PREVIOUS_KEYS.has(event.code) ? -1 : null;
    if (step === null) return;
    event.preventDefault();
    const active = buttons.indexOf(document.activeElement as HTMLElement);
    buttons[nextIndex(active, step, buttons.length)]!.focus();
  });
  links[0]!.focus({ preventScroll: true });
}
