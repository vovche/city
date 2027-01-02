// The page `/`: full-screen art, the game title and one link per mode. The menu is usable
// while the shared game modules download; `/drive`, `/fly` and `/build` skip it.
import './start-screen.css';
import type { CityMode } from '../app/params';
import { availableTowns, pageTown, townSearch } from '../app/town-choice';
import { audioControlsShown } from '../audio/settings';
import { BUILD_LABEL } from '../ui/build-info';
import { createDashboard, MODE_TITLES } from '../ui/dashboard/dashboard';
import { createSections } from '../ui/dashboard/sections';
import { launchSettings } from './launch-settings';
import { STATS_URL } from '../stats/address';
import { publicUrl } from '../render/public-url';
import { createTownsPage } from './towns-page';

export const GAME_TITLE = 'Місто-герой';

const NEXT_KEYS = new Set(['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD']);
const PREVIOUS_KEYS = new Set(['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA']);

/** Link to a mode page; the query (bench flags, `?quality=`…) travels along, less `dropped`. */
export function modeHref(mode: CityMode, search: string, dropped: Iterable<string> = []): string {
  const query = new URLSearchParams(search);
  for (const name of dropped) query.delete(name);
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

function createCredits(): HTMLElement {
  const credits = element('p', 'dash__footer');
  const osm = element('a', '', '© учасники OpenStreetMap');
  osm.href = 'https://www.openstreetmap.org/copyright';
  const esa = element('a', '', 'Contains modified Copernicus Sentinel data 2025, processed by ESA');
  esa.href = 'https://dataspace.copernicus.eu/';
  const all = element('a', '', 'Ліцензії та подяки');
  all.href = '/credits.txt';
  for (const link of [osm, esa, all]) link.target = '_blank';
  credits.append(osm, ' · ', esa, ' · ', all);
  if (STATS_URL) credits.append(' · Анонімну статистику можна вимкнути у вкладці «Гра».');
  return credits;
}

export function showStartScreen(art: HTMLPictureElement, root: HTMLElement = document.body): void {
  const screen = element('main', 'start');
  screen.id = 'start-screen';

  const title = element('h1', 'start__title', GAME_TITLE);
  const town = pageTown();
  const city = element('img', 'start__city');
  city.src = publicUrl(town.sign);
  city.alt = town.name;
  const mark = element('div', 'start__mark');
  mark.append(title, city);

  const menu = element('nav', 'start__menu');
  menu.setAttribute('aria-label', 'Режими гри');
  const links = MODE_TITLES.map(([mode, text]) => {
    const link = element('a', 'city-button', text);
    link.dataset.mode = mode;
    return link;
  });
  const gear = element('button', 'city-button', 'Налаштування');
  gear.type = 'button';
  gear.id = 'start-settings';
  const friends = element('button', 'city-button', 'Грати з друзями');
  friends.id = 'start-friends';
  const towns = availableTowns().length > 1 ? element('button', 'city-button', 'Міста') : null;
  if (towns) {
    towns.type = 'button';
    towns.id = 'start-towns';
    towns.onclick = () => createTownsPage(town, modeHref('drive', location.search, dropped));
  }
  const buttons: HTMLElement[] = [...links, ...(towns ? [towns] : []), friends, gear];
  menu.append(...buttons);

  const dropped = new Set<string>();
  const href = (mode: CityMode): string =>
    modeHref(mode, townSearch(location.search, town), dropped);
  const syncLinks = (): void =>
    links.forEach((link, i) => {
      link.href = href(MODE_TITLES[i]![0]);
    });
  syncLinks();
  const dashboard = createDashboard({
    title: 'Налаштування',
    resume: 'Готово',
    mode: null,
    href,
    sections: createSections(
      launchSettings(browserStorage(), location.search, name => {
        dropped.add(name);
        syncLinks();
        dashboard.update();
      }),
      { sound: audioControlsShown(location.search) },
    ),
    footer: createCredits(),
  });
  gear.addEventListener('click', () => dashboard.open());

  const version = element('p', 'start__version', BUILD_LABEL);
  const keys = element('div', 'start__keys');
  keys.setAttribute('aria-hidden', 'true');
  keys.append(
    element('kbd', '', '↑'),
    element('kbd', '', '↓'),
    'Вибір',
    element('kbd', '', 'Enter'),
    'Підтвердити',
  );

  screen.append(art, mark, menu, keys, version);
  root.append(screen);

  const openRoom = async () => {
    const { lobby } = await import('../ui/friends/lobby');
    lobby(href('drive'), town);
  };
  friends.onclick = openRoom;
  if (location.hash.startsWith('#room=')) void openRoom();
  // Mobile WebKit can ignore focus() before a user gesture. Paint the initial choice directly.
  let selected: HTMLElement = links[0]!;
  selected.classList.add('city-button--on');
  for (const button of buttons) {
    const select = () => {
      selected.classList.remove('city-button--on');
      selected = button;
      selected.classList.add('city-button--on');
    };
    button.addEventListener('focus', select);
    button.addEventListener('click', select);
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') button.focus({ preventScroll: true });
    });
  }
  window.addEventListener('keydown', event => {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      dashboard.isOpen ||
      document.querySelector('dialog[open]')
    )
      return;
    const step = NEXT_KEYS.has(event.code) ? 1 : PREVIOUS_KEYS.has(event.code) ? -1 : null;
    if (step === null) return;
    event.preventDefault();
    const active = buttons.indexOf(selected);
    buttons[nextIndex(active, step, buttons.length)]!.focus();
  });
  links[0]!.focus({ preventScroll: true });
}
