import { googleMapsUrl, latLonToLocal, localToLatLon, parseCoordinates } from '../app/geo';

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
  toggleParent?: HTMLElement;
  /** City mode opens the panel from settings instead of a HUD button. */
  hideToggle?: boolean;
  onInputFocusChange?: (focused: boolean) => void;
}

/** Small "copy my coordinates" panel, Google Maps compatible (WGS84). */
export function createCoordinates(options: CoordinatesOptions): CoordinatesOverlay {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'bell-coords__toggle';
  const toggleIcon = document.createElement('span');
  toggleIcon.className = 'bell-coords__icon';
  toggleIcon.setAttribute('aria-hidden', 'true');
  toggleIcon.textContent = '⌖';
  const toggleLabel = document.createElement('span');
  toggleLabel.className = 'bell-coords__label';
  toggleLabel.textContent = ' Координати';
  toggle.append(toggleIcon, toggleLabel);
  toggle.setAttribute('aria-label', 'Координати');
  toggle.title = 'Скопіювати координати або перейти за вставленими';

  const panel = document.createElement('section');
  panel.className = 'bell-coords__panel';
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
  if (!options.hideToggle) {
    (options.toggleParent ?? document.body).append(toggle);
  }
  document.body.append(panel);

  const setInputFocused = (focused: boolean): void => {
    options.onInputFocusChange?.(focused);
  };
  paste.addEventListener('focus', () => setInputFocused(true));
  paste.addEventListener('blur', () => setInputFocused(false));
  paste.addEventListener('keydown', event => {
    if (event.key !== 'Escape') event.stopPropagation();
  });

  let copyValue = '';

  const refresh = (): boolean => {
    const pose = options.getPose();
    if (!pose) {
      current.textContent = '—';
      link.removeAttribute('href');
      copyValue = '';
      copyText.value = '';
      return false;
    }
    const { lat, lon } = localToLatLon(pose.x, pose.z);
    const label = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    const url = googleMapsUrl(lat, lon);
    current.textContent = label;
    link.href = url;
    copyValue = `${lat.toFixed(6)}, ${lon.toFixed(6)}\n${url}`;
    copyText.value = copyValue;
    return true;
  };

  const update = (): void => {
    if (!panel.hidden) refresh();
  };

  const open = (): void => {
    panel.hidden = false;
    refresh();
    paste.focus();
  };
  const hide = (): void => {
    if (document.activeElement === paste) paste.blur();
    panel.hidden = true;
    status.textContent = '';
    setInputFocused(false);
  };

  toggle.addEventListener('click', () => (panel.hidden ? open() : hide()));
  close.addEventListener('click', hide);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.preventDefault();
      hide();
    }
  };
  addEventListener('keydown', onKeyDown);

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
      removeEventListener('keydown', onKeyDown);
      setInputFocused(false);
      toggle.remove();
      panel.remove();
    },
  };
}
