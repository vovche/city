// The page `/`: full-screen art, the game title and one link per mode. It loads without the
// engine or the map; `/drive`, `/fly` and `/build` skip it.
import './start-screen.css';
import type { CityMode } from '../app/params';
import { BUILD_LABEL } from '../ui/build-info';
import { createDashboard, MODE_TITLES } from '../ui/dashboard/dashboard';
import { createSections } from '../ui/dashboard/sections';
import { createStoredSettings, type SettingsPort } from '../ui/dashboard/settings-port';
import { STATS_URL } from '../stats/address';
import { createArt } from './art';

export const GAME_TITLE = 'Місто-герой';

/** Address options that a choice in the settings overrules. */
const OVERRULED = ['quality', 'time', 'camera', 'touch', 'minimal'] as const;
type Overruled = (typeof OVERRULED)[number];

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
  if (STATS_URL)
    credits.append(' · Гра збирає анонімну статистику; вимкнути можна у вкладці «Гра».');
  return credits;
}

/** Stored settings; `onOverrule` hears which address options they replace from now on. */
function startSettings(onOverrule: (name: Overruled) => void): SettingsPort {
  const port = createStoredSettings(browserStorage());
  for (const name of OVERRULED) {
    const binding = port[name];
    const save = binding.set as (value: unknown) => void;
    binding.set = (value: unknown) => {
      save(value);
      onOverrule(name);
    };
  }
  return port;
}

export function showStartScreen(root: HTMLElement = document.body): void {
  const screen = element('main', 'start');
  screen.id = 'start-screen';

  const title = element('h1', 'start__title');
  const [first, second] = GAME_TITLE.split('-') as [string, string];
  title.append(`${first}-`, element('span', '', second));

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
  menu.append(...links, friends, gear);

  const dropped = new Set<Overruled>();
  const href = (mode: CityMode): string => modeHref(mode, location.search, dropped);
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
      startSettings(name => {
        dropped.add(name);
        syncLinks();
        dashboard.update();
      }),
      { sound: true },
    ),
    footer: createCredits(),
  });
  gear.addEventListener('click', () => dashboard.open());

  const version = element('p', 'start__version', BUILD_LABEL);

  screen.append(createArt(), title, menu, version);
  root.append(screen);

  const openRoom = async () => {
    const { lobby } = await import('../ui/friends/lobby');
    lobby(href('drive'));
  };
  friends.onclick = openRoom;
  if (location.hash.startsWith('#room=')) void openRoom();
  const buttons: HTMLElement[] = [...links, friends, gear];
  // Focus, hover and the arrow keys share one orange button.
  for (const button of buttons) {
    button.addEventListener('focus', () => {
      for (const other of buttons) other.classList.toggle('city-button--on', other === button);
    });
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
    const active = buttons.indexOf(document.activeElement as HTMLElement);
    buttons[nextIndex(active, step, buttons.length)]!.focus();
  });
  links[0]!.focus({ preventScroll: true });
}
