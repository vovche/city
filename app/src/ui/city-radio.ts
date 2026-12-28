// Car-head-unit DOM controller for the Okhtyrka city online radio receiver.
import { symbol } from './hud-symbol';
import type { CityRadio, RadioState } from '../audio/city-radio';
import { CITY_RADIO_STATIONS, STREAMS_ENABLED } from '../audio/radio-stations';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

const PLAY_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2l10 6-10 6z"/></svg>';
const STOP_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3h10v10H3z"/></svg>';
const NEXT_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2l9 6-9 6zM12 2h2v12h-2z"/></svg>';

export interface CityRadioUiOptions {
  /** Called when the custom-URL text input gains or loses focus so game hotkeys pause while typing. */
  onInputFocusChange?: (focused: boolean) => void;
  /** True when the global game audio is muted in Settings. */
  isMasterMuted?: () => boolean;
  /** The row of HUD buttons. */
  toggleParent: HTMLElement;
  onOpen?: () => void;
}

export interface CityRadioUi {
  close(): void;
  /** Without a car radio there are no buttons either. */
  setVisible(visible: boolean): void;
  dispose(): void;
}

export function createCityRadioUi(radio: CityRadio, options: CityRadioUiOptions): CityRadioUi {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'bell-hud-button bell-radio bell-radio__toggle';
  toggle.title = 'Авторадіо (R — увімк./вимк., [ / ] — перемкнути)';
  toggle.setAttribute('aria-label', 'Радіо');
  const toggleIcon = document.createElement('span');
  toggleIcon.className = 'bell-radio__icon';
  toggleIcon.setAttribute('aria-hidden', 'true');
  toggleIcon.append(symbol('radio'));
  const toggleDot = document.createElement('span');
  toggleDot.className = 'bell-radio__dot';
  toggleDot.setAttribute('aria-hidden', 'true');
  toggle.append(toggleIcon, toggleDot);
  const play = document.createElement('button');
  play.type = 'button';
  play.id = 'bell-radio-play';
  play.className = 'bell-hud-button bell-radio bell-radio__play';

  const panel = document.createElement('section');
  panel.className = 'bell-hud-panel bell-radio bell-radio__panel';
  panel.hidden = true;
  panel.id = 'bell-radio__panel';
  toggle.setAttribute('aria-controls', panel.id);
  toggle.setAttribute('aria-expanded', 'false');
  panel.setAttribute('aria-label', 'Авторадіо');

  const top = document.createElement('div');
  top.className = 'bell-radio__top';
  const heading = document.createElement('h2');
  heading.append(symbol('radio'), 'Авторадіо');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'bell-radio__close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Закрити');

  const display = document.createElement('div');
  display.className = 'bell-radio__display';
  const displayTop = document.createElement('div');
  displayTop.className = 'bell-radio__display-top';
  const freqEl = document.createElement('span');
  freqEl.className = 'bell-radio__freq';
  const eq = document.createElement('div');
  eq.className = 'bell-radio__eq';
  eq.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) {
    const bar = document.createElement('span');
    eq.append(bar);
  }
  displayTop.append(heading, freqEl, eq);

  const nameEl = document.createElement('div');
  nameEl.className = 'bell-radio__name';
  const metaEl = document.createElement('div');
  metaEl.className = 'bell-radio__meta';
  const statusEl = document.createElement('div');
  statusEl.className = 'bell-radio__status';
  statusEl.setAttribute('role', 'status');
  display.append(displayTop, nameEl, metaEl, statusEl);
  top.append(display, close);

  const controls = document.createElement('div');
  controls.className = 'bell-radio__controls';
  const transport = document.createElement('div');
  transport.className = 'bell-radio__transport';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'bell-radio__btn bell-radio__btn--step';
  prevBtn.innerHTML = NEXT_ICON;
  prevBtn.title = 'Попередня станція ([)';
  prevBtn.setAttribute('aria-label', 'Попередня станція');

  const powerBtn = document.createElement('button');
  powerBtn.type = 'button';
  powerBtn.className = 'bell-radio__btn bell-radio__btn--power';
  powerBtn.title = 'Увімкнути або вимкнути (R)';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'bell-radio__btn bell-radio__btn--step';
  nextBtn.innerHTML = NEXT_ICON;
  nextBtn.title = 'Наступна станція (])';
  nextBtn.setAttribute('aria-label', 'Наступна станція');
  transport.append(prevBtn, powerBtn, nextBtn);

  const volRow = document.createElement('label');
  volRow.className = 'bell-radio__volume';
  const volIcon = symbol('signal');
  const volInput = document.createElement('input');
  volInput.type = 'range';
  volInput.min = '0';
  volInput.max = '100';
  volInput.step = '1';
  volInput.setAttribute('aria-label', 'Гучність радіо');
  const volPct = document.createElement('span');
  volPct.className = 'bell-radio__volume-pct';
  volRow.append(volIcon, volInput, volPct);

  const stationsList = document.createElement('div');
  stationsList.className = 'bell-radio__stations';
  stationsList.setAttribute('role', 'listbox');
  stationsList.setAttribute('aria-label', 'Станції');
  const stationButtons = new Map<string, HTMLButtonElement>();
  for (const station of CITY_RADIO_STATIONS) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'bell-radio__station';
    item.dataset.station = station.id;
    item.setAttribute('role', 'option');
    const f = document.createElement('span');
    f.className = 'bell-radio__station-freq';
    f.textContent = station.frequency;
    const title = document.createElement('span');
    title.className = 'bell-radio__station-name';
    title.textContent = station.name;
    const genre = document.createElement('span');
    genre.className = 'bell-radio__station-genre';
    genre.textContent = station.genre;
    item.append(f, title, genre);
    item.addEventListener('click', () => radio.selectStation(station.id, true));
    stationButtons.set(station.id, item);
    stationsList.append(item);
  }

  const customForm = document.createElement('form');
  customForm.className = 'bell-radio__custom';
  const customInput = document.createElement('input');
  customInput.type = 'url';
  customInput.id = 'bell-radio-custom-input';
  customInput.className = 'bell-radio__custom-input';
  customInput.placeholder = 'HTTPS-потік';
  customInput.title = 'Власний HTTPS-потік (.mp3 / .aac)';
  customInput.setAttribute('aria-label', customInput.title);
  customInput.autocomplete = 'off';
  customInput.spellcheck = false;
  const customSubmit = document.createElement('button');
  customSubmit.type = 'submit';
  customSubmit.className = 'bell-button bell-radio__custom-submit';
  customSubmit.textContent = 'Грати';
  customForm.append(customInput, customSubmit);

  const hint = document.createElement('p');
  hint.className = 'bell-radio__hint';
  hint.textContent = 'R — увімк./вимк. · [ / ] — перемкнути станцію';

  controls.append(transport, volRow);
  panel.append(top, controls, stationsList);
  if (STREAMS_ENABLED) panel.append(customForm);
  panel.append(hint);
  options.toggleParent.append(toggle, play);
  mountHud(panel, 'left', { order: 1, touch: 'right' });

  const setInputFocused = (focused: boolean) => options.onInputFocusChange?.(focused);

  customInput.addEventListener('focus', () => setInputFocused(true));
  customInput.addEventListener('blur', () => setInputFocused(false));
  customInput.addEventListener('keydown', event => {
    event.stopPropagation();
  });

  customForm.addEventListener('submit', event => {
    event.preventDefault();
    radio.playCustomUrl(customInput.value);
  });

  let releaseEscape: (() => void) | null = null;
  const closePanel = (): void => {
    if (panel.hidden) return;
    releaseEscape?.();
    releaseEscape = null;
    if (document.activeElement === customInput) customInput.blur();
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    setInputFocused(false);
  };

  const openPanel = (): void => {
    options.onOpen?.();
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    releaseEscape = pushEscapeLayer(closePanel);
    render(radio.getState(), true);
  };

  const togglePanel = (): void => {
    if (panel.hidden) openPanel();
    else closePanel();
  };

  const render = (state: RadioState, opening = false): void => {
    toggle.dataset.status = state.status;
    display.dataset.status = state.status;
    const active = state.power || state.status === 'playing' || state.status === 'loading';
    toggle.title = active
      ? `${state.stationName} — радіо (R — увімк./вимк., [ / ] — перемкнути)`
      : 'Авторадіо (R — увімк./вимк., [ / ] — перемкнути)';
    freqEl.textContent = state.frequency;
    nameEl.textContent = state.stationName;
    metaEl.textContent = state.genre;

    const mutedNotice =
      state.power && options.isMasterMuted?.() ? ' · Звук вимкнено у налаштуваннях' : '';
    if (state.error) {
      statusEl.textContent = state.error;
    } else if (state.status === 'muted') {
      statusEl.textContent = 'Звук вимкнено';
    } else if (state.status === 'playing') {
      statusEl.textContent = `● В ефірі${mutedNotice}`;
    } else if (state.status === 'loading') {
      statusEl.textContent = `◌ З’єднання…${mutedNotice}`;
    } else {
      statusEl.textContent = 'Вимкнено';
    }

    const powered = state.power && state.status !== 'error';
    play.innerHTML = powered ? STOP_ICON : PLAY_ICON;
    play.title = powered ? 'Вимкнути радіо (R)' : 'Увімкнути радіо (R)';
    play.setAttribute('aria-label', powered ? 'Вимкнути радіо' : 'Увімкнути радіо');
    play.dataset.playing = String(powered);
    powerBtn.innerHTML = powered ? STOP_ICON + 'Вимкнути' : PLAY_ICON + 'Увімкнути';
    powerBtn.classList.toggle('bell-radio__btn--active', powered);

    const pct = Math.round(state.volume * 100);
    if (volInput.value !== String(pct)) volInput.value = String(pct);
    volPct.textContent = `${pct}%`;

    if (state.customUrl && document.activeElement !== customInput && !customInput.value) {
      customInput.value = state.customUrl;
    }

    for (const [id, button] of stationButtons) {
      const selected = id === state.stationId;
      // Keep the receiver still. Only the list follows a new preset or a restored choice.
      if (selected && !panel.hidden && (opening || !button.classList.contains('is-active'))) {
        stationsList.scrollTop = button.offsetTop;
      }
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-selected', selected ? 'true' : 'false');
    }
  };

  toggle.addEventListener('click', togglePanel);
  close.addEventListener('click', closePanel);
  prevBtn.addEventListener('click', () => radio.prevStation());
  nextBtn.addEventListener('click', () => radio.nextStation());
  powerBtn.addEventListener('click', () => radio.togglePower());
  play.addEventListener('click', () => radio.togglePower());
  volInput.addEventListener('input', () => radio.setVolume(Number(volInput.value) / 100));

  render(radio.getState());
  const unsubscribe = radio.onChange(render);

  return {
    close: closePanel,
    setVisible(visible) {
      toggle.hidden = play.hidden = !visible;
      if (!visible) closePanel();
    },
    dispose() {
      unsubscribe();
      closePanel();
      toggle.remove();
      play.remove();
      unmountHud(panel);
    },
  };
}
