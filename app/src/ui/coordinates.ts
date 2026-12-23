import { googleMapsUrl, latLonToLocal, localToLatLon, parseCoordinates } from '../app/geo';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

export interface CoordinatesPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface CoordinatesOverlay {
  /** Refresh the visible values (cheap when closed). */
  update(): void;
  open(): void;
  close(): void;
  dispose(): void;
}

export interface CoordinatesOptions {
  getPose(): CoordinatesPose | null;
  onApply(pose: CoordinatesPose): void;
  onOpen?: () => void;
  onInputFocusChange?: (focused: boolean) => void;
}

/** Small "copy my coordinates" panel, Google Maps compatible (WGS84). */
export function createCoordinates(options: CoordinatesOptions): CoordinatesOverlay {
  const panel = document.createElement('section');
  panel.className = 'bell-hud-panel bell-coords__panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Координати');

  const heading = document.createElement('h2');
  heading.textContent = 'Координати';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'bell-coords__close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Закрити');
  const top = document.createElement('div');
  top.className = 'bell-coords__top';
  top.append(heading, close);

  const current = document.createElement('code');
  current.className = 'bell-coords__current';
  current.textContent = '—';
  const link = document.createElement('a');
  link.className = 'bell-coords__link';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Відкрити в Google Maps';

  const copyText = document.createElement('textarea');
  copyText.className = 'bell-coords__copy-text';
  copyText.readOnly = true;
  copyText.rows = 3;
  copyText.setAttribute('aria-label', 'Текст для копіювання');

  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'bell-button';
  copy.textContent = 'Копіювати';

  const paste = document.createElement('input');
  paste.type = 'text';
  paste.className = 'bell-coords__paste';
  paste.placeholder = 'Вставте Google Maps посилання або lat,lon';
  paste.autocomplete = 'off';
  paste.spellcheck = false;

  const apply = document.createElement('button');
  apply.type = 'button';
  apply.className = 'bell-button';
  apply.textContent = 'Перейти';

  const status = document.createElement('p');
  status.className = 'bell-coords__status';
  status.setAttribute('role', 'status');

  const actions = document.createElement('div');
  actions.className = 'bell-coords__actions';
  actions.append(copy, apply);

  const body = document.createElement('div');
  body.className = 'bell-coords__body';
  body.append(current, link, copyText, paste, actions, status);
  panel.append(top, body);
  mountHud(panel, 'left', { order: 2 });

  const setInputFocused = (focused: boolean): void => {
    options.onInputFocusChange?.(focused);
  };
  paste.addEventListener('focus', () => setInputFocused(true));
  paste.addEventListener('blur', () => setInputFocused(false));
  paste.addEventListener('keydown', event => {
    event.stopPropagation();
  });

  let copyValue = '';
  /** What the panel shows, so that a standing player causes no DOM writes; null before the first. */
  let shown: string | null = null;

  const refresh = (): boolean => {
    const pose = options.getPose();
    if (!pose) {
      if (shown === '') return false;
      shown = '';
      current.textContent = '—';
      link.removeAttribute('href');
      copyValue = '';
      copyText.value = '';
      return false;
    }
    const { lat, lon } = localToLatLon(pose.x, pose.z);
    const label = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    const url = googleMapsUrl(lat, lon);
    const value = `${label}\n${url}`;
    if (value === shown) return true;
    shown = value;
    current.textContent = label;
    link.href = url;
    copyValue = value;
    copyText.value = copyValue;
    return true;
  };

  const update = (): void => {
    if (!panel.hidden) refresh();
  };

  let releaseEscape: (() => void) | null = null;
  const open = (): void => {
    if (!panel.hidden) return;
    options.onOpen?.();
    panel.hidden = false;
    releaseEscape = pushEscapeLayer(hide);
    refresh();
    paste.focus();
  };
  const hide = (): void => {
    releaseEscape?.();
    releaseEscape = null;
    if (document.activeElement === paste) paste.blur();
    panel.hidden = true;
    status.textContent = '';
    setInputFocused(false);
  };

  close.addEventListener('click', hide);

  copy.addEventListener('click', async () => {
    if (!refresh()) return;
    try {
      await navigator.clipboard.writeText(copyValue);
      status.textContent = 'Скопійовано разом із посиланням Google Maps.';
    } catch {
      copyText.focus();
      copyText.select();
      status.textContent = 'Натисніть Ctrl+C, щоб скопіювати виділений текст.';
    }
  });

  apply.addEventListener('click', () => {
    const parsed = parseCoordinates(paste.value);
    if (!parsed) {
      status.textContent = 'Некоректні координати. Вставте lat,lon або посилання Google Maps.';
      return;
    }
    const local = latLonToLocal(parsed.lat, parsed.lon);
    const pose = options.getPose();
    options.onApply({
      x: local.x,
      y: pose?.y ?? 0,
      z: local.z,
      yaw: pose?.yaw ?? 0,
      pitch: pose?.pitch ?? 0,
    });
    status.textContent = `Перейдено до ${parsed.lat.toFixed(6)}, ${parsed.lon.toFixed(6)} (${Math.round(local.x)}, ${Math.round(local.z)}).`;
    refresh();
  });

  return {
    update,
    open,
    close: hide,
    dispose() {
      hide();
      unmountHud(panel);
    },
  };
}
