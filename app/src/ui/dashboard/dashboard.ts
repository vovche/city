// The one menu of the game: links to the modes beside the settings. The start screen opens it
// with its gear, the game with Escape or the ☰ button. No engine import may get in here.
import '../city-button.css';
import './dashboard.css';
import type { CityMode } from '../../app/params';
import { element } from './controls';
import type { Section } from './sections';

/** The free flight (`/fly`) is left out on purpose: it is a secret address, players fly the helicopter. */
export const MODE_TITLES: ReadonlyArray<readonly [CityMode, string]> = [
  // The editor (`/build`) and the free flight (`/fly`) are secret addresses.
  ['drive', 'Грати'],
];

export interface DashboardOptions {
  title: string;
  /** Text of the button that closes the menu. */
  resume: string;
  /** The mode being played; null on the start screen. */
  mode: CityMode | null;
  href(mode: CityMode): string;
  sections: readonly Section[];
  /** Shown under the settings (map credits). */
  footer?: HTMLElement;
  onOpenChange?(open: boolean): void;
}

export interface Dashboard {
  open(section?: string): void;
  close(): void;
  readonly isOpen: boolean;
  /** Re-reads every value. */
  update(): void;
  dispose(): void;
}

const FOCUSABLE = 'a[href], button:not([hidden]), input, summary';

export function createDashboard(options: DashboardOptions): Dashboard {
  const dialog = element('dialog', 'dash');
  dialog.id = 'bell-dashboard';
  dialog.setAttribute('aria-labelledby', 'bell-dashboard-title');
  const title = element('h2', 'dash__title', options.title);
  title.id = 'bell-dashboard-title';

  const nav = element('nav', 'dash__modes');
  nav.setAttribute('aria-label', 'Режими гри');
  const resume = element('button', 'city-button city-button--on', options.resume);
  resume.type = 'button';
  resume.id = 'bell-dashboard-resume';
  resume.addEventListener('click', () => dialog.close());
  nav.append(resume);
  const links = new Map<CityMode, HTMLAnchorElement>();
  for (const [mode, text] of MODE_TITLES) {
    // Already playing: a link to the same mode says nothing.
    if (mode === options.mode && mode === 'drive') continue;
    const link = element('a', 'city-button', text);
    link.dataset.mode = mode;
    if (mode === options.mode) link.setAttribute('aria-current', 'page');
    links.set(mode, link);
    nav.append(link);
  }
  if (options.mode) {
    const home = element('a', 'city-button', 'Головне меню');
    home.href = '/';
    nav.append(home);
  }

  const sheet = element('section', 'dash__sheet');
  const tabs = element('div', 'dash__tabs');
  tabs.setAttribute('role', 'tablist');
  sheet.append(tabs);
  const panes = options.sections.map(section => {
    const tab = element('button', 'dash__tab', section.title);
    tab.type = 'button';
    tab.id = `bell-tab-${section.id}`;
    tab.setAttribute('role', 'tab');
    const pane = element('div', 'dash__pane');
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-labelledby', tab.id);
    pane.append(...section.rows.map(row => row.element));
    tab.addEventListener('click', () => select(section.id));
    tabs.append(tab);
    sheet.append(pane);
    return { section, tab, pane };
  });
  const select = (id: string): void => {
    for (const { section, tab, pane } of panes) {
      const active = section.id === id;
      tab.setAttribute('aria-selected', String(active));
      pane.hidden = !active;
    }
  };
  select(panes[0]!.section.id);
  if (options.footer) sheet.append(options.footer);
  dialog.append(title, nav, sheet);
  document.body.append(dialog);

  const update = (): void => {
    for (const [mode, link] of links) link.href = options.href(mode);
    for (const { section, tab } of panes) {
      tab.hidden = section.available?.() === false;
      for (const row of section.rows) row.sync();
    }
  };

  /** Up and down walk through the menu; a slider keeps left and right for itself. */
  dialog.addEventListener('keydown', event => {
    const step = event.code === 'ArrowDown' ? 1 : event.code === 'ArrowUp' ? -1 : 0;
    if (!step || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      item => item.offsetParent !== null,
    );
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + step + items.length) % items.length]?.focus();
  });
  // Every way out ends here: the button, a click beside the sheet, Escape, the Back button.
  dialog.addEventListener('close', () => {
    // Space in the game must not press the button that opened the menu.
    if (options.mode) (document.activeElement as HTMLElement | null)?.blur();
    options.onOpenChange?.(false);
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });

  return {
    get isOpen() {
      return dialog.open;
    },
    open(section) {
      if (section) select(section);
      if (dialog.open) return;
      update();
      dialog.showModal();
      resume.focus({ preventScroll: true });
      options.onOpenChange?.(true);
    },
    close: () => dialog.close(),
    update,
    dispose: () => dialog.remove(),
  };
}
