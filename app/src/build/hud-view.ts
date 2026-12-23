// Editor view controls near the minimap (B0b + L2): F1-F4 camera bookmarks, the live altitude
// badge, visibility layer switches, the height slice slider and the hidden-objects counter.
import { BOOKMARKS } from './city-camera';
import {
  CITY_VIEW_LABELS,
  CITY_VIEW_MODES,
  CITY_VIEW_NOTES,
  CITY_VIEW_SHORT_LABELS,
  type CityViewMode,
} from '../render/city-view';
import { LAYER_IDS, LAYER_LABELS, type LayerId } from '../render/layer-families';
import { SLICE_MAX_M, SLICE_MIN_M } from '../render/view-clip';
import type { EditHudHandlers, EditHudModel } from './hud-types';
import { button, el } from './hud-widgets';

export interface HudView {
  nodes: HTMLElement[];
  analysisHost: HTMLElement;
  render(model: EditHudModel): void;
  setAltitude(text: string): void;
  dispose(): void;
}

export function createHudView(handlers: EditHudHandlers): HudView {
  const altitude = el('div', 'bell-edit__altitude', '↕ — м');

  const modeBar = el('nav', 'bell-edit__modes');
  modeBar.setAttribute('aria-label', 'Вигляд сцени');
  const modeButtons = new Map<CityViewMode, HTMLButtonElement>();
  for (const mode of CITY_VIEW_MODES) {
    // Full caption on wide screens, a short one on narrow ones (CSS); the name stays accessible.
    const node = button('', () => handlers.setViewMode(mode));
    node.className = 'bell-edit__mode';
    node.dataset.view = mode;
    node.title = `${CITY_VIEW_LABELS[mode]} — ${CITY_VIEW_NOTES[mode]}`;
    node.setAttribute('aria-label', CITY_VIEW_LABELS[mode]);
    node.append(
      el('span', 'bell-edit__mode-full', CITY_VIEW_LABELS[mode]),
      el('span', 'bell-edit__mode-short', CITY_VIEW_SHORT_LABELS[mode]),
    );
    modeBar.append(node);
    modeButtons.set(mode, node);
  }
  const head = el('div', 'bell-sideview__head');
  head.append(altitude, modeBar);
  const viewNote = el('p', 'bell-edit__viewnote', '');

  const bookmarks = el('nav', 'bell-edit__bookmarks');
  bookmarks.setAttribute('aria-label', 'Рівні камери');
  for (const bookmark of BOOKMARKS) {
    const node = button('', () => handlers.goBookmark(bookmark.id));
    node.className = 'bell-edit__bookmark';
    node.dataset.bookmark = bookmark.id;
    node.title = `${bookmark.key}: ${bookmark.label} — ${bookmark.altitudeM} м`;
    node.setAttribute(
      'aria-label',
      `${bookmark.label} (${bookmark.key}), ${bookmark.altitudeM} метрів`,
    );
    node.append(el('span', '', bookmark.label), el('small', 'bell-edit__key', bookmark.key));
    bookmarks.append(node);
  }

  const panel = el('section', 'bell-viewpanel');
  panel.setAttribute('aria-label', 'Шари та вигляд');
  const title = button('Шари', () => {
    const closed = panel.classList.toggle('bell-viewpanel--closed');
    title.setAttribute('aria-expanded', String(!closed));
  });
  title.className = 'bell-viewpanel__title';
  const small = window.matchMedia('(max-width: 900px), (max-height: 700px)');
  const adapt = () => {
    panel.classList.toggle('bell-viewpanel--closed', small.matches);
    title.setAttribute('aria-expanded', String(!small.matches));
  };
  small.addEventListener('change', adapt);
  adapt();
  const analysisHost = el('div', 'bell-analysis');
  analysisHost.hidden = true;
  panel.append(title, analysisHost);

  const layerBoxes = new Map<LayerId, HTMLInputElement>();
  const layerGrid = el('div', 'bell-viewpanel__layers');
  for (const id of LAYER_IDS) {
    const row = el('label', 'bell-viewpanel__layer');
    const input = el('input', '');
    input.type = 'checkbox';
    input.dataset.layer = id;
    input.addEventListener('change', () => {
      handlers.setLayer(id, input.checked);
      input.blur();
    });
    const name = el('span', '', LAYER_LABELS[id]);
    row.title = LAYER_LABELS[id];
    row.append(input, name);
    layerGrid.append(row);
    layerBoxes.set(id, input);
  }
  panel.append(layerGrid);

  const sliceBox = el('div', 'bell-viewpanel__slice');
  const sliceHead = el('div', 'bell-viewpanel__sliderow');
  const sliceToggle = el('label', 'bell-viewpanel__check');
  const sliceCheck = el('input', '');
  sliceCheck.type = 'checkbox';
  sliceCheck.dataset.action = 'slice';
  let lastSlice = 12;
  const sliceValue = el('span', 'bell-viewpanel__value', 'вимк.');
  sliceToggle.append(sliceCheck, el('span', '', 'Зріз по висоті'));
  sliceHead.append(sliceToggle, sliceValue);
  const sliceInput = el('input', 'bell-viewpanel__range');
  sliceInput.type = 'range';
  sliceInput.min = String(SLICE_MIN_M);
  sliceInput.max = String(SLICE_MAX_M);
  sliceInput.step = '1';
  sliceInput.value = String(lastSlice);
  sliceInput.dataset.action = 'slice-range';
  sliceInput.setAttribute('aria-label', 'Ховати все вище, метрів над землею');
  sliceCheck.addEventListener('change', () => {
    handlers.setSlice(sliceCheck.checked ? lastSlice : null);
    sliceCheck.blur();
  });
  sliceInput.addEventListener('input', () => {
    lastSlice = Number(sliceInput.value);
    handlers.setSlice(lastSlice);
  });
  sliceInput.addEventListener('change', () => sliceInput.blur());
  sliceInput.addEventListener('pointerup', () => sliceInput.blur());
  sliceBox.append(sliceHead, sliceInput);
  panel.append(sliceBox);

  const hiddenRow = el('div', 'bell-viewpanel__hidden');
  const hiddenText = el('span', '', 'Сховано: 0');
  const showAll = button('Показати (Alt+H)', () => handlers.showAllHidden());
  showAll.className = 'bell-viewpanel__show';
  hiddenRow.append(hiddenText, showAll);
  panel.append(hiddenRow);

  const sideview = el('aside', 'bell-sideview');
  sideview.append(head, viewNote, bookmarks, panel);
  const nodes = [sideview];
  const setAltitude = (text: string): void => {
    altitude.textContent = text;
  };
  return {
    nodes,
    analysisHost,
    render(model) {
      setAltitude(`↕ ${Math.round(model.altitudeM)} м`);
      for (const [mode, node] of modeButtons) {
        node.setAttribute('aria-pressed', mode === model.viewMode ? 'true' : 'false');
        node.disabled = model.problem !== null; // a closed editor cannot switch views
      }
      viewNote.textContent = CITY_VIEW_NOTES[model.viewMode];
      for (const [id, input] of layerBoxes) input.checked = model.layers[id];
      hiddenText.textContent = `Сховано: ${model.hiddenCount}`;
      showAll.disabled = model.hiddenCount === 0;
      const slice = model.sliceM;
      if (slice !== null) lastSlice = slice;
      sliceCheck.checked = slice !== null;
      if (document.activeElement !== sliceInput) sliceInput.value = String(lastSlice);
      sliceValue.textContent = slice !== null ? `${Math.round(slice)} м` : 'вимк.';
    },
    setAltitude,
    dispose() {
      small.removeEventListener('change', adapt);
      for (const node of nodes) node.remove();
    },
  };
}
