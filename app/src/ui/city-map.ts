// Interactive Okhtyrka city & surrounding settlements fast-travel map + searchable menu.
import { createTownMap } from './town-map';
import { availableTowns } from '../app/town-choice';
import { country, countryZoom, overviewCities, paintUkraine } from './ukraine-map';
import { symbol } from './hud-symbol';
import { MACHINES } from '../drive/machines';
import { drawFoodPin, FOOD_ICON, GARAGE_ICON, MACHINE_RADIUS_PX, showFoodPins } from './food-pin';
import { drawQuestPins, type QuestMapPin } from './quest-pin';
import { localToLatLon } from '../app/geo';
import { AT_HOME, TOWN } from '../app/town';
import { inOkhtyrkaMap, paintCorridorRoads } from '../app/corridor-navigation';
import {
  DEFAULT_CITY_MAP_BOUNDS,
  filterCityPlaces,
  type CityMapBounds,
  type CityPlace,
  type CityPlaceFilter,
} from '../drive/city-places';
import { createMapSelection } from './map-selection';
import { createMapRaster } from './map-raster';
import { MAP_IMAGE_URL, createFullMapImage } from './map-image';
import { drawWaypoint, type Waypoint } from './waypoint';
import { releasePointer } from '../input/pointer-lock';
import { pushEscapeLayer } from './escape';

export interface CityMapPose {
  x: number;
  z: number;
  yaw: number;
}

export interface CityMapTeleportRequest {
  x: number;
  z: number;
  yaw?: number;
  label?: string;
  place?: CityPlace;
}

export interface CityMapOptions {
  places: readonly CityPlace[];
  bounds?: CityMapBounds;
  corridor?: { bounds: CityMapBounds; places: readonly CityPlace[] };
  mapUrl?: string;
  snapPoint?(x: number, z: number): CityMapPose | null;
  canPin?: boolean;
  editor?: boolean;
  /** What leaving for another town would break off, as a question; null when nothing. */
  leaving?(): string | null;
  /** The player leaves for another town. */
  left?(): void;
  toggleParent?: HTMLElement;
  getPose(): CityMapPose | null;
  /** Places of the day's quest (calendar). */
  questPins?(): readonly QuestMapPin[];
  onTeleport(target: CityMapTeleportRequest): void;
  onOpenChange?(open: boolean): void;
  onInputFocusChange?(focused: boolean): void;
}

export interface CityMapUi {
  open(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  waypoint(): Waypoint | null;
  update(): void;
  dispose(): void;
}

/** North-up map arrow rotation in radians for engine yaw (forward = (-sin(yaw), -cos(yaw))). */
export function playerMarkerAngleRad(yaw: number): number {
  return -yaw;
}

const MAP_TITLE = `Карта ${TOWN.nameOf}${AT_HOME ? ' та району' : ''}`;
const MIN_ZOOM = 0.95;
/** Share of the view taken by the whole of Н-12. */
const ROUTE_FILL = 0.85;
const MAX_ZOOM = 28;
const CITY_VIEW = AT_HOME ? { x: 450, z: 450, zoom: 5.5 } : { x: 0, z: 0, zoom: 7 };
const REGION_VIEW = { x: 0, z: 0, zoom: 1.02 };
const DRAG_THRESHOLD_PX = 6;
const PIN_HIT_RADIUS_PX = 16;
const WAYPOINT_RADIUS_PX = 12;
const DRAW_INTERVAL_MS = 85;
const SCALE_CANDIDATES_M = [
  300000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 250, 100, 50,
];

interface LabelRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function rectsOverlap(a: LabelRect, b: LabelRect): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

function formatScaleLabel(meters: number): string {
  return meters >= 1000 ? `${meters / 1000} км` : `${meters} м`;
}

/** Replacing a text node makes the next `ctx.font` restyle the whole page; changing its data does not. */
function setText(element: HTMLElement, text: string): void {
  const node = element.firstChild as Text | null;
  if (!node) element.textContent = text;
  else if (node.data !== text) node.data = text;
}

function badgeForPlace(place: CityPlace): string {
  if (place.category === 'settlement') return '🏘';
  switch (place.kind) {
    case 'center':
      return '★';
    case 'school':
      return '🎓';
    case 'cathedral':
    case 'church':
      return '⛪';
    case 'station':
      return '🚆';
    case 'museum':
    case 'culture':
    case 'library':
      return '🏛';
    case 'cinema':
      return '🎬';
    case 'bus':
      return '🚌';
    case 'sight':
      return '✨';
    case 'garage':
      return GARAGE_ICON;
    case 'hero':
      return '🏠';
    default:
      return '📍';
  }
}

export function createCityMapUi(options: CityMapOptions): CityMapUi {
  const imageBounds = options.bounds ?? DEFAULT_CITY_MAP_BOUNDS;
  const route = options.corridor?.bounds;
  // «Україна» with the choice of a town takes the place of the far view of this map.
  const withTowns = !options.editor && availableTowns().length > 1;
  const bounds =
    route && withTowns
      ? { ...route, height: route.size }
      : route
        ? {
            x0: country.x - country.width / 2,
            z0: country.z - country.height / 2,
            size: country.width,
            height: country.height,
          }
        : { ...imageBounds, height: imageBounds.size };
  const remotePlaces = options.corridor ? [...options.corridor.places, ...overviewCities] : [];
  const overview = ({
    x,
    z,
    id,
    unsnapped,
  }: {
    x: number;
    z: number;
    id?: string;
    unsnapped?: boolean;
  }) =>
    !!route &&
    !inOkhtyrkaMap(x, z) &&
    (options.editor ||
      id?.startsWith('ua-') === true ||
      unsnapped === true ||
      x < route.x0 ||
      z < route.z0 ||
      x > route.x0 + route.size ||
      z > route.z0 + route.size);
  const unavailable = options.editor
    ? 'Лише огляд · редагування доступне в Охтирці'
    : 'Лише огляд · тут ще немає 3D';
  const routeZoom = route ? (ROUTE_FILL * imageBounds.size) / route.size : MIN_ZOOM;
  const minZoom = () =>
    route && !withTowns ? countryZoom(imageBounds.size, viewW, viewH) : routeZoom;
  const mapUrl = options.mapUrl ?? MAP_IMAGE_URL;
  const allPlaces = [...options.places];
  const landmarkCount = allPlaces.filter(p => p.category === 'landmark').length;
  const settlementCount = allPlaces.filter(p => p.category === 'settlement').length;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'bell-map-toggle';
  toggle.className = 'bell-hud-button bell-map__toggle';
  toggle.title = 'Карта (M)';
  toggle.setAttribute('aria-label', 'Карта');
  toggle.setAttribute('aria-expanded', 'false');
  const toggleIcon = document.createElement('span');
  toggleIcon.className = 'bell-map__toggle-icon';
  toggleIcon.setAttribute('aria-hidden', 'true');
  toggleIcon.append(symbol('map'));
  toggle.append(toggleIcon);

  const backdrop = document.createElement('div');
  backdrop.className = 'bell-map__backdrop';
  backdrop.hidden = true;

  const modal = document.createElement('section');
  modal.className = 'bell-map__modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', options.corridor ? 'Карта України' : MAP_TITLE);

  // --- header ---------------------------------------------------------------
  const header = document.createElement('div');
  header.className = 'bell-map__header';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'bell-map__title-wrap';
  const heading = document.createElement('h2');
  heading.textContent = options.corridor ? 'Карта України' : MAP_TITLE;
  const hintTop = document.createElement('span');
  hintTop.className = 'bell-map__shortcut';
  hintTop.textContent = 'M';
  titleWrap.append(heading, hintTop);

  const headerActions = document.createElement('div');
  headerActions.className = 'bell-map__header-actions';
  const btnCity = document.createElement('button');
  btnCity.type = 'button';
  btnCity.className = 'bell-map__chip';
  btnCity.textContent = TOWN.name;
  const btnRegion = document.createElement('button');
  btnRegion.type = 'button';
  btnRegion.className = 'bell-map__chip';
  btnRegion.textContent = options.corridor ? 'Н-12' : 'Весь район';
  const btnCountry = document.createElement('button');
  btnCountry.type = 'button';
  btnCountry.className = 'bell-map__chip';
  btnCountry.textContent = 'Україна';
  const btnMe = document.createElement('button');
  btnMe.type = 'button';
  btnMe.className = 'bell-map__chip';
  btnMe.textContent = 'Де я';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'bell-map__close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', 'Закрити карту');
  // The choice of a town covers the map below the header.
  const towns = withTowns
    ? createTownMap({
        leaving: () => options.leaving?.() ?? null,
        left: () => options.left?.(),
        home: () => btnCity.click(),
      })
    : null;
  if (route || towns) headerActions.append(btnCountry);
  headerActions.append(btnCity, btnRegion, btnMe, closeBtn);
  header.append(titleWrap, headerActions);

  // --- body: map stage + sidebar --------------------------------------------
  const body = document.createElement('div');
  body.className = 'bell-map__body';

  const stage = document.createElement('div');
  stage.className = 'bell-map__stage';
  const canvas = document.createElement('canvas');
  canvas.className = 'bell-map__canvas';
  canvas.setAttribute('aria-label', `Інтерактивна карта ${TOWN.nameOf}`);
  // The player and the destination move over a finished map.
  const marks = document.createElement('canvas');
  marks.className = 'bell-map__marks';
  marks.setAttribute('aria-hidden', 'true');

  const stageInfo = document.createElement('div');
  stageInfo.className = 'bell-map__stage-info';
  const scalePill = document.createElement('div');
  scalePill.className = 'bell-map__scale';
  const scaleBar = document.createElement('span');
  scaleBar.className = 'bell-map__scale-bar';
  const scaleText = document.createElement('span');
  scaleText.className = 'bell-map__scale-text';
  scaleText.textContent = '1 км';
  scalePill.append(scaleBar, scaleText);
  const cursorCoords = document.createElement('div');
  cursorCoords.className = 'bell-map__coords';
  cursorCoords.textContent = 'Оберіть точку на карті';
  const legend = document.createElement('div');
  legend.className = 'bell-map__coords';
  stageInfo.append(scalePill, legend, cursorCoords);

  const zoomControls = document.createElement('div');
  zoomControls.className = 'bell-map__zoom-controls';
  const zoomInBtn = document.createElement('button');
  zoomInBtn.type = 'button';
  zoomInBtn.className = 'bell-map__zoom-btn';
  zoomInBtn.textContent = '+';
  zoomInBtn.setAttribute('aria-label', 'Наблизити карту');
  const zoomOutBtn = document.createElement('button');
  zoomOutBtn.type = 'button';
  zoomOutBtn.className = 'bell-map__zoom-btn';
  zoomOutBtn.textContent = '−';
  zoomOutBtn.setAttribute('aria-label', 'Віддалити карту');
  zoomControls.append(zoomInBtn, zoomOutBtn);

  stage.append(canvas, marks, stageInfo, zoomControls);
  const selection = createMapSelection(
    stage,
    stageInfo,
    !!options.canPin,
    () => close(),
    () => {
      if (selectedPlace) teleportToPlace(selectedPlace);
      else teleportToCustomPin();
    },
  );

  // --- sidebar: search + tabs + list ----------------------------------------
  const sidebar = document.createElement('aside');
  sidebar.className = 'bell-map__sidebar';

  const searchWrap = document.createElement('div');
  searchWrap.className = 'bell-map__search-wrap';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.id = 'bell-map-search';
  searchInput.className = 'bell-map__search';
  searchInput.placeholder = 'Місто, село, місце…';
  searchInput.autocomplete = 'off';
  searchInput.spellcheck = false;
  searchInput.setAttribute('aria-label', 'Пошук місця або населеного пункту');
  const searchClear = document.createElement('button');
  searchClear.type = 'button';
  searchClear.className = 'bell-map__search-clear';
  searchClear.textContent = '×';
  searchClear.setAttribute('aria-label', 'Очистити пошук');
  searchClear.hidden = true;
  searchWrap.append(searchInput, searchClear);

  const tabs = document.createElement('div');
  tabs.className = 'bell-map__tabs';
  tabs.setAttribute('role', 'tablist');
  const makeTab = (id: CityPlaceFilter, text: string): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bell-map__tab';
    btn.dataset.category = id;
    btn.setAttribute('role', 'tab');
    btn.textContent = text;
    return btn;
  };
  const tabAll = makeTab('all', `Усі (${allPlaces.length})`);
  const tabLandmarks = makeTab('landmark', `Визначні місця (${landmarkCount})`);
  const tabSettlements = makeTab('settlement', `Населені пункти (${settlementCount})`);
  tabs.append(tabAll, tabLandmarks, tabSettlements);

  const listEl = document.createElement('div');
  listEl.className = 'bell-map__list';
  listEl.setAttribute('role', 'listbox');
  listEl.setAttribute('aria-label', 'Список місць');

  sidebar.append(searchWrap, tabs, listEl);
  body.append(stage, sidebar);
  modal.append(header, body);
  const showTowns = (shown: boolean, city?: string): void => {
    if (!towns) return;
    towns.show(shown, city);
    body.hidden = shown;
    btnCountry.setAttribute('aria-pressed', String(shown));
  };
  if (towns) modal.append(towns.element);
  backdrop.append(modal);
  (options.toggleParent ?? document.body).append(toggle);
  document.body.append(backdrop);

  // --- state ----------------------------------------------------------------
  let category: CityPlaceFilter = 'all';
  let query = '';
  let filteredPlaces: CityPlace[] = filterCityPlaces(allPlaces, '', 'all');
  let selectedPlace: CityPlace | null = null;
  let hoveredPlaceId: string | null = null;
  let customPin: (Waypoint & { yaw?: number }) | null = null;
  let view = { ...CITY_VIEW };
  let viewW = 640;
  let viewH = 480;
  let lastDrawMs = 0;
  const raster = createMapRaster();
  const background = createFullMapImage(mapUrl, () => drawCanvas(true));

  const itemButtons = new Map<string, HTMLElement>();
  const ctx = canvas.getContext('2d');
  const marksCtx = marks.getContext('2d');
  /** What the finished map and the marks show now. */
  let drawnMap = '';
  let drawnMarks = '';

  const setInputFocused = (focused: boolean): void => {
    options.onInputFocusChange?.(focused);
  };

  const clampView = (): void => {
    view.zoom = clamp(view.zoom, minZoom(), MAX_ZOOM);
    view.x = clamp(view.x, bounds.x0, bounds.x0 + bounds.size);
    view.z = clamp(view.z, bounds.z0, bounds.z0 + bounds.height);
  };

  const pxPerMeter = (): number => {
    const base = Math.max(Math.min(viewW, viewH), 120) / imageBounds.size;
    return base * view.zoom;
  };

  const worldToScreen = (wx: number, wz: number): { sx: number; sy: number } => {
    const scale = pxPerMeter();
    return {
      sx: viewW * 0.5 + (wx - view.x) * scale,
      sy: viewH * 0.5 + (wz - view.z) * scale,
    };
  };

  const screenToWorld = (sx: number, sy: number): { wx: number; wz: number } => {
    const scale = pxPerMeter();
    return {
      wx: clamp(view.x + (sx - viewW * 0.5) / scale, bounds.x0, bounds.x0 + bounds.size),
      wz: clamp(view.z + (sy - viewH * 0.5) / scale, bounds.z0, bounds.z0 + bounds.height),
    };
  };

  const updateScaleBar = (): void => {
    const scale = pxPerMeter();
    let bestMeters = SCALE_CANDIDATES_M[0]!;
    for (const meters of SCALE_CANDIDATES_M) {
      const px = meters * scale;
      bestMeters = meters;
      if (px >= 46 && px <= 135) break;
    }
    const widthPx = clamp(Math.round(bestMeters * scale), 32, 150);
    scaleBar.style.width = `${widthPx}px`;
    setText(scaleText, formatScaleLabel(bestMeters));
  };

  const updateListSelection = (): void => {
    for (const [id, row] of itemButtons) {
      const active = selectedPlace?.id === id;
      row.classList.toggle('is-active', active);
      row.setAttribute('aria-selected', active ? 'true' : 'false');
    }
  };

  const teleportToPlace = (place: CityPlace): void => {
    if (overview(place)) return selectPlace(place, true, false);
    close();
    options.onTeleport({
      x: place.x,
      z: place.z,
      yaw: place.yaw,
      label: place.name,
      place,
    });
  };

  const teleportToCustomPin = (): void => {
    if (!customPin || overview(customPin)) return;
    const pin = customPin;
    close();
    options.onTeleport(pin);
  };

  const selectPlace = (place: CityPlace, centerMap: boolean, scrollRow: boolean): void => {
    if (towns && place.id.startsWith('ua-')) return showTowns(true, place.name);
    selectedPlace = place;
    customPin = null;
    if (centerMap) {
      view.x = place.x;
      view.z = place.z;
      view.zoom = overview(place)
        ? Math.max(minZoom(), 0.12)
        : Math.max(view.zoom, place.category === 'landmark' ? 5.5 : 3.2);
      clampView();
    }
    selection.show(
      { x: place.x, z: place.z, label: place.name },
      overview(place) ? unavailable : place.subtitle,
      overview(place),
    );
    updateListSelection();
    if (scrollRow) {
      const row = itemButtons.get(place.id);
      row?.scrollIntoView({ block: 'nearest' });
    }
    drawCanvas(true);
  };

  const renderList = (): void => {
    filteredPlaces = filterCityPlaces(
      query.trim() ? [...allPlaces, ...remotePlaces] : allPlaces,
      query,
      category,
    );
    if (selectedPlace && !filteredPlaces.includes(selectedPlace)) {
      selectedPlace = null;
      selection.show(null);
    }
    itemButtons.clear();
    listEl.replaceChildren();

    for (const btn of [tabAll, tabLandmarks, tabSettlements]) {
      const active = btn.dataset.category === category;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    if (filteredPlaces.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bell-map__empty';
      empty.textContent = 'Нічого не знайдено';
      listEl.append(empty);
      drawCanvas(true);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const place of filteredPlaces) {
      const row = document.createElement('div');
      row.className = 'bell-map__item';
      row.dataset.placeId = place.id;
      row.dataset.category = place.category;
      row.setAttribute('role', 'option');
      const isSelected = selectedPlace?.id === place.id;
      row.classList.toggle('is-active', isSelected);
      row.setAttribute('aria-selected', isSelected ? 'true' : 'false');

      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'bell-map__item-main';
      const badge = document.createElement('span');
      badge.className = 'bell-map__item-badge';
      badge.textContent = badgeForPlace(place);
      const copy = document.createElement('span');
      copy.className = 'bell-map__item-text';
      const nameEl = document.createElement('span');
      nameEl.className = 'bell-map__item-name';
      nameEl.textContent = place.name;
      const subEl = document.createElement('span');
      subEl.className = 'bell-map__item-sub';
      subEl.textContent = place.subtitle;
      copy.append(nameEl, subEl);
      main.append(badge, copy);

      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'bell-map__go';
      goBtn.textContent = overview(place) ? 'Огляд' : 'Перейти';
      goBtn.title = `${goBtn.textContent}: ${place.name}`;

      main.addEventListener('click', () => selectPlace(place, true, false));
      main.addEventListener('dblclick', () => teleportToPlace(place));
      goBtn.addEventListener('click', () => teleportToPlace(place));

      row.append(main, goBtn);
      itemButtons.set(place.id, row);
      fragment.append(row);
    }
    listEl.append(fragment);
    drawCanvas(true);
  };

  const pixelRatio = (): number => Math.min(window.devicePixelRatio || 1, 2);

  /** Without ResizeObserver a screen rotation can change the tap coordinates between ticks. */
  const prepareMapLayer = (redraw: boolean): boolean => {
    if (!redraw && observer) return false;
    const rect = stage.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width || 640));
    const h = Math.max(200, Math.round(rect.height || 480));
    if (!redraw && w === viewW && h === viewH) return false;
    const dpr = pixelRatio();
    viewW = w;
    viewH = h;
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    for (const layer of [canvas, marks]) {
      if (layer.width === targetW && layer.height === targetH) continue;
      layer.width = targetW;
      layer.height = targetH;
    }
    return true;
  };

  const wide = () => !!route && view.zoom < 0.14;
  const majorPlaces = [...allPlaces, ...remotePlaces].filter(
    p =>
      p.id === 'okhtyrka-center' ||
      p.name === 'Суми' ||
      p.name === 'Полтава' ||
      p.id.startsWith('ua-'),
  );
  const mapPlaces = (): readonly CityPlace[] =>
    wide() && !query.trim() && category !== 'landmark'
      ? majorPlaces
      : !query.trim() && category !== 'landmark'
        ? [...filteredPlaces, ...remotePlaces]
        : filteredPlaces;

  /** Everything a tick can find changed under the marks; the rest calls `drawCanvas(true)`. */
  const mapState = (pins: readonly QuestMapPin[]): string =>
    JSON.stringify([pixelRatio(), pins.map(({ x, z, label, done }) => [x, z, label, done])]);

  const drawCanvas = (force = false): void => {
    if (!ctx || backdrop.hidden) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - lastDrawMs < DRAW_INTERVAL_MS) return;
    lastDrawMs = now;

    const questPins = options.questPins?.() ?? [];
    const state = mapState(questPins);
    if (!prepareMapLayer(force || state !== drawnMap)) return drawMarks(false);
    drawnMap = state;

    updateScaleBar();
    const dpr = pixelRatio();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);
    ctx.fillStyle = wide() ? '#102435' : '#152017';
    ctx.fillRect(0, 0, viewW, viewH);

    // Subtle metric coordinate grid
    const topLeft = worldToScreen(imageBounds.x0, imageBounds.z0);
    const scale = pxPerMeter();
    const mapPx = imageBounds.size * scale;

    if (route && view.zoom < 1) paintUkraine(ctx, worldToScreen);
    const mapImage = background.picture();
    if (mapImage) {
      ctx.imageSmoothingEnabled = true;
      raster.draw(ctx, mapImage, topLeft.sx, topLeft.sy, mapPx, dpr);
      ctx.fillStyle = 'rgba(7, 14, 10, 0.14)';
      ctx.fillRect(0, 0, viewW, viewH);
    } else {
      ctx.strokeStyle = 'rgba(127, 197, 154, 0.14)';
      ctx.lineWidth = 1;
      for (let gx = -12000; gx <= 12000; gx += 4000) {
        const p = worldToScreen(gx, 0);
        ctx.beginPath();
        ctx.moveTo(p.sx, 0);
        ctx.lineTo(p.sx, viewH);
        ctx.stroke();
        const q = worldToScreen(0, gx);
        ctx.beginPath();
        ctx.moveTo(0, q.sy);
        ctx.lineTo(viewW, q.sy);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(200, 228, 210, 0.72)';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText('Завантаження супутникової карти…', 14, 24);
    }

    // Bounds frame
    ctx.strokeStyle = 'rgba(143, 216, 168, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(topLeft.sx, topLeft.sy, mapPx, mapPx);

    // Pins & collision-culled labels
    const visiblePins: { place: CityPlace; sx: number; sy: number }[] = [];
    if (options.corridor && !wide()) {
      const a = screenToWorld(0, 0),
        b = screenToWorld(viewW, viewH);
      paintCorridorRoads(
        ctx,
        worldToScreen,
        { minX: a.wx, maxX: b.wx, minZ: a.wz, maxZ: b.wz },
        view.zoom >= 1,
      );
    }
    for (const place of mapPlaces()) {
      const { sx, sy } = worldToScreen(place.x, place.z);
      if (sx < -24 || sx > viewW + 24 || sy < -24 || sy > viewH + 24) continue;
      visiblePins.push({ place, sx, sy });
    }

    // Draw service signs under the nameplates so the selected place stays readable.
    const food = showFoodPins(view.zoom, scale);
    const key = food ? 'Автомат з їжею' : 'Їжа (наблизьте)';
    const caption = `${FOOD_ICON} ${key} · ${GARAGE_ICON} СТО`;
    setText(legend, wide() ? 'Україна · огляд' : caption);
    if (food) {
      for (const machine of MACHINES) {
        const { sx, sy } = worldToScreen(machine.x, machine.z);
        if (sx < -12 || sx > viewW + 12 || sy < -12 || sy > viewH + 12) continue;
        drawFoodPin(ctx, sx, sy, MACHINE_RADIUS_PX);
      }
    }

    for (const { place, sx, sy } of visiblePins) {
      const isSelected = selectedPlace?.id === place.id;
      const isHovered = hoveredPlaceId === place.id;
      const isSettlement = place.category === 'settlement';
      const r = isSelected ? 7.5 : isHovered ? 6.5 : isSettlement ? 4.5 : 5.5;

      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      if (isSelected) {
        ctx.fillStyle = '#5ee68d';
      } else if (overview(place)) {
        ctx.fillStyle = '#b8c9c9';
      } else if (place.kind === 'center' || place.kind === 'school') {
        ctx.fillStyle = '#f6c453';
      } else if (isSettlement) {
        ctx.fillStyle = '#6fd3f7';
      } else {
        ctx.fillStyle = '#f0a25c';
      }
      ctx.fill();
      ctx.lineWidth = isSelected ? 2.5 : 1.5;
      ctx.strokeStyle = '#09110c';
      ctx.stroke();

      if (isSelected) {
        ctx.beginPath();
        ctx.arc(sx, sy, 12, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(94, 230, 141, 0.9)';
        ctx.stroke();
      }
    }

    for (const { place, sx, sy } of visiblePins)
      if (place.kind === 'garage') drawFoodPin(ctx, sx, sy, 10, GARAGE_ICON);

    // Labels: prioritized so selected & hovered always appear first without text clutter
    const placedLabels: LabelRect[] = [];
    const labelPriority = (place: CityPlace) =>
      (selectedPlace?.id === place.id ? 6 : 0) +
      (hoveredPlaceId === place.id ? 5 : 0) +
      (place.id === 'okhtyrka-center' || place.name === 'Полтава' || place.name === 'Суми'
        ? 3
        : 0) +
      (place.category === 'settlement' ? 1 : 0);
    const sortedForLabels = [...visiblePins].sort(
      (a, b) => labelPriority(b.place) - labelPriority(a.place),
    );

    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (const { place, sx, sy } of sortedForLabels) {
      const forced = selectedPlace?.id === place.id || hoveredPlaceId === place.id;
      if (
        !options.corridor &&
        place.category === 'settlement' &&
        view.zoom < 1.0 &&
        !forced &&
        !query
      )
        continue;
      const text =
        options.corridor && view.zoom < 1 && place.id === 'okhtyrka-center'
          ? TOWN.name
          : place.name;
      const tw = ctx.measureText(text).width;
      const boxW = tw + 10;
      const boxH = 18;
      const bx = sx + 9;
      const by = sy - boxH * 0.5;
      if (bx < 4 || bx + boxW > viewW - 4 || by < 4 || by + boxH > viewH - 4) continue;
      const rect: LabelRect = { x0: bx - 2, y0: by - 2, x1: bx + boxW + 2, y1: by + boxH + 2 };
      if (!forced && placedLabels.some(existing => rectsOverlap(existing, rect))) continue;
      placedLabels.push(rect);

      ctx.fillStyle = forced ? 'rgba(13, 35, 22, 0.94)' : 'rgba(10, 19, 14, 0.82)';
      ctx.strokeStyle = forced ? '#5ee68d' : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, boxW, boxH, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = forced ? '#ecfff2' : '#eef5f0';
      ctx.fillText(text, bx + 5, sy + 0.5);
    }

    if (!options.corridor || view.zoom >= 1)
      drawQuestPins(ctx, questPins, worldToScreen, viewW, viewH);
    drawMarks(true);
  };

  const drawMarks = (force: boolean): void => {
    const pose = options.getPose();
    selection.update(pose);
    const target = selection.waypoint();
    const state = JSON.stringify([pose?.x, pose?.z, pose?.yaw, target?.x, target?.z]);
    if (!marksCtx || (!force && state === drawnMarks)) return;
    drawnMarks = state;
    const ctx = marksCtx;
    const dpr = pixelRatio();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    // Custom clicked point pin
    if (customPin) {
      const { sx, sy } = worldToScreen(customPin.x, customPin.z);
      ctx.strokeStyle = '#ff7b72';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy);
      ctx.lineTo(sx + 12, sy);
      ctx.moveTo(sx, sy - 12);
      ctx.lineTo(sx, sy + 12);
      ctx.stroke();
      ctx.fillStyle = '#ff7b72';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (target) {
      const { sx, sy } = worldToScreen(target.x, target.z);
      drawWaypoint(ctx, sx, sy, WAYPOINT_RADIUS_PX);
    }

    // Live player arrow (north-up map: forward = (-sin(yaw), -cos(yaw)), angle = -yaw)
    if (pose) {
      const { sx, sy } = worldToScreen(pose.x, pose.z);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(playerMarkerAngleRad(pose.yaw));
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(8, 9);
      ctx.lineTo(0, 4);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#0d6832';
      ctx.stroke();
      ctx.restore();
    }
  };

  // --- interaction on canvas ------------------------------------------------
  let dragPointer: number | null = null;
  let canTap = false;
  let dragStartClientX = 0;
  let dragStartClientY = 0;
  let dragStartCenterX = view.x;
  let dragStartCenterZ = view.z;

  const hitTestPin = (sx: number, sy: number): CityPlace | null => {
    let best: { place: CityPlace; d: number } | null = null;
    for (const place of mapPlaces()) {
      const pos = worldToScreen(place.x, place.z);
      const d = Math.hypot(pos.sx - sx, pos.sy - sy);
      if (d <= PIN_HIT_RADIUS_PX && (!best || d < best.d)) {
        best = { place, d };
      }
    }
    return best?.place ?? null;
  };

  const customPinAt = (sx: number, sy: number) => {
    const { wx, wz } = screenToWorld(sx, sy);
    const point = options.snapPoint?.(wx, wz) ?? { x: wx, z: wz, unsnapped: !!options.snapPoint };
    const { lat, lon } = localToLatLon(point.x, point.z);
    return { ...point, label: `${lat.toFixed(5)}, ${lon.toFixed(5)}` };
  };

  const handleCanvasClick = (sx: number, sy: number): void => {
    const hit = hitTestPin(sx, sy);
    if (hit) {
      selectPlace(hit, false, true);
      return;
    }
    selectedPlace = null;
    customPin = customPinAt(sx, sy);
    updateListSelection();
    selection.show(customPin, overview(customPin) ? unavailable : undefined, overview(customPin));
    drawCanvas(true);
  };

  const zoomAt = (factor: number, sx = viewW * 0.5, sy = viewH * 0.5): void => {
    if (towns && factor < 1 && view.zoom <= minZoom()) return showTowns(true);
    const before = screenToWorld(sx, sy);
    view.zoom = clamp(view.zoom * factor, minZoom(), MAX_ZOOM);
    const nextScale = pxPerMeter();
    view.x = before.wx - (sx - viewW * 0.5) / nextScale;
    view.z = before.wz - (sy - viewH * 0.5) / nextScale;
    clampView();
    drawCanvas(true);
  };

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    // Only the first finger pans. An extra finger rules out a tap in either release order.
    if (dragPointer !== null || (event.pointerType === 'touch' && !event.isPrimary)) {
      canTap = false;
      return;
    }
    dragPointer = event.pointerId;
    canTap = true;
    dragStartClientX = event.clientX;
    dragStartClientY = event.clientY;
    dragStartCenterX = view.x;
    dragStartCenterZ = view.z;
    try {
      canvas.setPointerCapture?.(event.pointerId);
    } catch {
      // Without capture, leaving the canvas cancels the gesture.
    }
  });

  canvas.addEventListener('pointermove', event => {
    const rect = canvas.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;

    if (dragPointer !== null) {
      if (event.pointerId !== dragPointer) return;
      const dx = event.clientX - dragStartClientX;
      const dy = event.clientY - dragStartClientY;
      if (Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) canTap = false;
      const scale = pxPerMeter();
      view.x = dragStartCenterX - dx / scale;
      view.z = dragStartCenterZ - dy / scale;
      clampView();
      drawCanvas(true);
      return;
    }

    const { wx, wz } = screenToWorld(sx, sy);
    const { lat, lon } = localToLatLon(wx, wz);
    setText(cursorCoords, `${lat.toFixed(4)}, ${lon.toFixed(4)}`);
    const hovered = hitTestPin(sx, sy);
    const nextHover = hovered?.id ?? null;
    canvas.style.cursor = hovered ? 'pointer' : 'grab';
    if (nextHover !== hoveredPlaceId) {
      hoveredPlaceId = nextHover;
      drawCanvas(true);
    }
  });

  const endDrag = (event: PointerEvent): void => {
    if (event.pointerId !== dragPointer) return;
    dragPointer = null;
    // The final movement may arrive only on release.
    if (
      Math.hypot(event.clientX - dragStartClientX, event.clientY - dragStartClientY) >=
      DRAG_THRESHOLD_PX
    )
      canTap = false;
    if (canTap) {
      const rect = canvas.getBoundingClientRect();
      handleCanvasClick(event.clientX - rect.left, event.clientY - rect.top);
    }
  };
  const cancelDrag = (): void => {
    dragPointer = null;
    canTap = false;
  };
  const cancelPointer = (event: PointerEvent): void => {
    if (event.pointerId === dragPointer) cancelDrag();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', cancelPointer);
  canvas.addEventListener('lostpointercapture', cancelPointer);
  canvas.addEventListener('pointerleave', event => {
    if (!canvas.hasPointerCapture?.(event.pointerId)) cancelPointer(event);
    if (hoveredPlaceId !== null) {
      hoveredPlaceId = null;
      drawCanvas(true);
    }
  });

  canvas.addEventListener('dblclick', event => {
    if (!canTap || dragPointer !== null) return;
    const rect = canvas.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const hit = hitTestPin(sx, sy);
    if (hit) {
      teleportToPlace(hit);
      return;
    }
    const pin = customPinAt(sx, sy);
    if (overview(pin)) return handleCanvasClick(sx, sy);
    close();
    options.onTeleport(pin);
  });

  canvas.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const factor = event.deltaY < 0 ? 1.24 : 1 / 1.24;
      zoomAt(factor, sx, sy);
    },
    { passive: false },
  );

  towns?.element.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      if (event.deltaY < 0) showTowns(false);
    },
    { passive: false },
  );

  // --- UI controls wiring ---------------------------------------------------
  let releaseEscape: (() => void) | null = null;
  const open = (): void => {
    if (!backdrop.hidden) return;
    backdrop.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    releasePointer();
    releaseEscape = pushEscapeLayer(close, true);
    background.open();
    const pose = options.getPose();
    if (options.corridor && pose && !inOkhtyrkaMap(pose.x, pose.z)) {
      view = { x: pose.x, z: pose.z, zoom: 4 };
      clampView();
    }
    options.onOpenChange?.(true);
    requestAnimationFrame(() => drawCanvas(true));
  };

  const close = (): void => {
    if (backdrop.hidden) return;
    cancelDrag();
    releaseEscape?.();
    releaseEscape = null;
    if (document.activeElement === searchInput) searchInput.blur();
    backdrop.hidden = true;
    showTowns(false);
    toggle.setAttribute('aria-expanded', 'false');
    setInputFocused(false);
    raster.clear();
    background.close();
    options.onOpenChange?.(false);
  };

  const toggleOpen = (): void => {
    if (backdrop.hidden) open();
    else close();
  };

  // The browser can drop the canvases; nothing repaints an idle map after that.
  for (const layer of [canvas, marks])
    layer.addEventListener('contextrestored', () => drawCanvas(true));
  toggle.addEventListener('click', toggleOpen);
  closeBtn.addEventListener('click', close);
  backdrop.addEventListener('click', event => {
    if (event.target === backdrop) close();
  });

  btnCity.addEventListener('click', () => {
    showTowns(false);
    view = { ...CITY_VIEW };
    clampView();
    drawCanvas(true);
  });
  btnCountry.addEventListener('click', () => {
    if (towns) return showTowns(true);
    view = { x: country.x, z: country.z, zoom: minZoom() };
    drawCanvas(true);
  });
  btnRegion.addEventListener('click', () => {
    showTowns(false);
    view = route
      ? { x: -12000, z: route.z0 + route.size / 2, zoom: routeZoom }
      : { ...REGION_VIEW };
    clampView();
    drawCanvas(true);
  });
  btnMe.addEventListener('click', () => {
    showTowns(false);
    const pose = options.getPose();
    if (!pose) return;
    view.x = pose.x;
    view.z = pose.z;
    view.zoom = Math.max(view.zoom, 5.0);
    clampView();
    drawCanvas(true);
  });
  zoomInBtn.addEventListener('click', () => zoomAt(1.4));
  zoomOutBtn.addEventListener('click', () => zoomAt(1 / 1.4));

  tabAll.addEventListener('click', () => {
    category = 'all';
    renderList();
  });
  tabLandmarks.addEventListener('click', () => {
    category = 'landmark';
    if (!query) {
      view = { ...CITY_VIEW };
      clampView();
    }
    renderList();
  });
  tabSettlements.addEventListener('click', () => {
    category = 'settlement';
    if (!query) {
      view = { ...REGION_VIEW };
      clampView();
    }
    renderList();
  });

  searchInput.addEventListener('focus', () => setInputFocused(true));
  searchInput.addEventListener('blur', () => setInputFocused(false));
  searchInput.addEventListener('input', () => {
    query = searchInput.value;
    searchClear.hidden = query.length === 0;
    renderList();
  });
  searchInput.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Enter' && filteredPlaces.length > 0) {
      event.preventDefault();
      if (selectedPlace && filteredPlaces.some(p => p.id === selectedPlace?.id)) {
        teleportToPlace(selectedPlace);
      } else {
        selectPlace(filteredPlaces[0]!, true, true);
      }
    }
  });
  searchClear.addEventListener('click', () => {
    query = '';
    searchInput.value = '';
    searchClear.hidden = true;
    renderList();
    searchInput.focus();
  });

  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver === 'function') {
    observer = new ResizeObserver(() => {
      if (!backdrop.hidden) drawCanvas(true);
    });
    observer.observe(stage);
  }

  renderList();

  return {
    open,
    close,
    toggle: toggleOpen,
    waypoint: selection.waypoint,
    isOpen: () => !backdrop.hidden,
    update() {
      if (!backdrop.hidden) drawCanvas(false);
    },
    dispose() {
      raster.clear();
      background.dispose();
      observer?.disconnect();
      releaseEscape?.();
      setInputFocused(false);
      toggle.remove();
      backdrop.remove();
    },
  };
}
