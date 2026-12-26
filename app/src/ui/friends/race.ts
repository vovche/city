// Room-panel race controls and compact top-center race HUD overlay.
import './race.css';
import { mountHud, unmountHud } from '../hud-regions';

export interface RaceHudRow {
  nick: string;
  status: string;
  own: boolean;
}

export interface RaceHudState {
  visible: boolean;
  title: string;
  phaseLabel: string;
  progress: string;
  timer: string;
  warning: string;
  canDnf: boolean;
  canCancel: boolean;
  rows: readonly RaceHudRow[];
}

export interface RaceUi {
  /** Card to append into the room panel inside the Escape dashboard. */
  panel: HTMLElement;
  /** Updates both the panel button state and the live HUD overlay. */
  update(hud: RaceHudState, busy: boolean, selectedTrack?: number): void;
  dispose(): void;
}

export interface RaceUiOptions {
  tracks: readonly { id: number; name: string }[];
  defaultTrack: number;
  onStart(trackId: number): void;
  onCancel(): void;
  onDnf(): void;
}

const MAX_ROWS = 8;

interface RowNodes {
  item: HTMLLIElement;
  rank: HTMLSpanElement;
  nick: HTMLSpanElement;
  status: HTMLSpanElement;
}

export function createRaceUi(options: RaceUiOptions): RaceUi {
  let disposed = false;
  let cancelMode = false;

  // Room-panel card appended inside the Escape dashboard.
  const panel = make('section', 'room-card race-panel');
  panel.setAttribute('aria-label', 'Гонки');
  const panelHeading = make('strong', '', 'Гонки');

  const trackLabel = make('label', 'race-panel__field');
  trackLabel.append(make('span', 'race-panel__label', 'Траса'));
  const select = make('select', 'race-panel__select');
  for (const track of options.tracks) {
    const option = document.createElement('option');
    option.value = String(track.id);
    option.textContent = track.name;
    select.append(option);
  }
  if (options.tracks.some(track => track.id === options.defaultTrack)) {
    select.value = String(options.defaultTrack);
  }
  trackLabel.append(select);

  const primaryButton = make(
    'button',
    'city-button city-button--on race-panel__btn',
    'Старт гонки',
  );
  primaryButton.type = 'button';
  primaryButton.onclick = () => {
    if (cancelMode) {
      options.onCancel();
      return;
    }
    const trackId = Number(select.value);
    if (!Number.isFinite(trackId)) return;
    options.onStart(trackId);
  };

  const panelNote = make(
    'small',
    'race-panel__note',
    'Вибери маршрут і проїдь усі чекпоінти на машині.',
  );
  panel.append(panelHeading, trackLabel, primaryButton, panelNote);

  // Live HUD overlay mounted at top-center while a race is active or showing results.
  const hudEl = make('section', 'race-hud');
  hudEl.hidden = true;
  hudEl.setAttribute('aria-label', 'Перебіг гонки');
  hudEl.setAttribute('aria-live', 'polite');

  const head = make('div', 'race-hud__head');
  const heading = make('div', 'race-hud__heading');
  const titleEl = make('span', 'race-hud__title');
  const phaseEl = make('span', 'race-hud__phase');
  heading.append(titleEl, phaseEl);
  const timerEl = make('span', 'race-hud__timer');
  head.append(heading, timerEl);

  const progressEl = make('div', 'race-hud__progress');
  progressEl.hidden = true;

  const warningEl = make('div', 'race-hud__warning');
  warningEl.setAttribute('role', 'status');
  warningEl.hidden = true;

  const listEl = make('ol', 'race-hud__list');
  listEl.hidden = true;
  const rowPool: RowNodes[] = [];
  for (let i = 0; i < MAX_ROWS; i += 1) {
    const item = make('li', 'race-hud__row');
    item.hidden = true;
    const rank = make('span', 'race-hud__rank', `${i + 1}.`);
    const nick = make('span', 'race-hud__nick');
    const status = make('span', 'race-hud__status');
    item.append(rank, nick, status);
    listEl.append(item);
    rowPool.push({ item, rank, nick, status });
  }

  const actionsEl = make('div', 'race-hud__actions');
  actionsEl.hidden = true;
  const dnfButton = make('button', 'race-hud__action', 'Зійти');
  dnfButton.type = 'button';
  dnfButton.onclick = () => options.onDnf();
  const cancelButton = make('button', 'race-hud__action race-hud__action--danger', 'Скасувати');
  cancelButton.type = 'button';
  cancelButton.onclick = () => options.onCancel();
  actionsEl.append(dnfButton, cancelButton);

  hudEl.append(head, progressEl, warningEl, listEl, actionsEl);
  mountHud(hudEl, 'top-center', { order: 2 });

  return {
    panel,
    update(hud, busy, selectedTrack) {
      if (disposed) return;

      if (
        selectedTrack !== undefined &&
        document.activeElement !== select &&
        options.tracks.some(track => track.id === selectedTrack)
      ) {
        select.value = String(selectedTrack);
      }

      cancelMode = hud.canCancel;
      primaryButton.textContent = cancelMode ? 'Скасувати гонку' : 'Старт гонки';
      primaryButton.classList.toggle('city-button--on', !cancelMode);
      primaryButton.disabled = busy || (!cancelMode && (hud.canDnf || options.tracks.length === 0));
      select.disabled = busy || hud.canCancel || hud.canDnf;
      panelNote.textContent =
        hud.visible && hud.phaseLabel
          ? `${hud.title} — ${hud.phaseLabel}`
          : 'Вибери маршрут і проїдь усі чекпоінти на машині.';

      hudEl.hidden = !hud.visible;
      if (!hud.visible) return;

      titleEl.textContent = hud.title;
      phaseEl.textContent = hud.phaseLabel;
      phaseEl.hidden = hud.phaseLabel.length === 0;
      timerEl.textContent = hud.timer;
      timerEl.hidden = hud.timer.length === 0;

      progressEl.textContent = hud.progress;
      progressEl.hidden = hud.progress.length === 0;

      warningEl.textContent = hud.warning;
      warningEl.hidden = hud.warning.length === 0;

      const count = Math.min(hud.rows.length, MAX_ROWS);
      listEl.hidden = count === 0;
      for (let i = 0; i < MAX_ROWS; i += 1) {
        const nodes = rowPool[i]!;
        const row = i < count ? hud.rows[i] : undefined;
        if (!row) {
          nodes.item.hidden = true;
          continue;
        }
        nodes.item.hidden = false;
        nodes.item.classList.toggle('race-hud__row--own', row.own);
        nodes.rank.textContent = `${i + 1}.`;
        nodes.nick.textContent = row.nick;
        nodes.status.textContent = row.status;
      }

      dnfButton.hidden = !hud.canDnf;
      dnfButton.disabled = busy;
      cancelButton.hidden = !hud.canCancel;
      cancelButton.disabled = busy;
      actionsEl.hidden = !hud.canDnf && !hud.canCancel;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unmountHud(hudEl);
      panel.remove();
    },
  };
}

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
