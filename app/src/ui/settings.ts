// The one settings screen, behind a single gear icon: mode links, quality, sound, fullscreen,
// camera, touch controls, minimal HUD, appearance, layers, diagnostics and the help card.
// DOM only; App owns the state behind every callback.
import type { AudioEngine } from '../audio/engine';
import type { CityMode } from '../app/params';
import { QUALITIES, QUALITY_LABELS, type Quality } from '../render/quality-levels';
import { isFullscreen, isFullscreenSupported, toggleFullscreen } from './fullscreen';
import type { HudCameraMode } from './hud';
import type { TouchMode } from './touch-controls';
import { createDiagGroup } from './settings-diag';
import type { DiagKey, DiagSettings } from './diag-settings';
import { createSettingsHelp } from './settings-help';
import { createLayersPanel, type LayersPanelOptions } from './layers-panel';

const CAMERA_NAMES: Record<HudCameraMode, string> = {
  first: 'від першої особи',
  third: 'від третьої особи',
  orbit: 'орбіта',
};
const TOUCH_OPTIONS: ReadonlyArray<readonly [TouchMode, string]> = [
  ['auto', 'Авто (на телефоні — увімкнено)'],
  ['on', 'Завжди увімкнено'],
  ['off', 'Вимкнено'],
];

const MODE_LINKS: ReadonlyArray<readonly [CityMode, string]> = [
  ['drive', '🚗 Їзда й прогулянка'],
  ['fly', '🕊 Політ'],
  ['build', '🏗 Редактор мапи'],
];

export interface SettingsOptions {
  mode: CityMode;
  getQuality(): Quality;
  setQuality(quality: Quality): void;
  audio: AudioEngine;
  /** `?hud=0` hides the sound group; the sound itself keeps playing. */
  audioShown: boolean;
  getCameraMode(): HudCameraMode;
  cycleCamera(): HudCameraMode;
  getTouchMode(): TouchMode;
  setTouchMode(mode: TouchMode): void;
  getMinimal(): boolean;
  setMinimal(value: boolean): void;
  openAppearance(): void;
  /** The panel owns the keyboard: App blocks the game input while it is open. */
  onOpenChange(open: boolean): void;
  /** Diagnostics switches; absent in minimal test harnesses. */
  getDiag?(): DiagSettings;
  setDiag?(key: DiagKey, value: boolean): void;
  /** Visibility layers group; absent in minimal harnesses. */
  layers?: LayersPanelOptions;
  openCoordinates?(): void;
  hasCoordinates?(): boolean;
  /** Where the gear button is mounted (the top-right HUD row in the game). */
  buttonParent?: HTMLElement;
}

export interface Settings {
  open(section?: 'main' | 'help'): void;
  close(): void;
  toggle(): void;
  readonly isOpen: boolean;
  /** Re-reads labels that depend on game state (camera, touch, minimal). */
  update(): void;
  dispose(): void;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function createSettings(options: SettingsOptions): Settings {
  let isOpen = false;

  // One gear in the top-right corner: the only permanent button that is not about moving.
  const gear = element('button', 'bell-settings-open');
  gear.type = 'button';
  gear.id = 'bell-settings-open';
  gear.textContent = '⚙';
  gear.setAttribute('aria-label', 'Налаштування');
  gear.title = 'Налаштування';

  const panel = element('div', 'bell-settings');
  panel.id = 'bell-settings';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'bell-settings-title');

  const sheet = element('div', 'bell-settings__sheet');
  const head = element('header', 'bell-settings__head');
  const title = element('h2', 'bell-settings__title', 'Налаштування');
  title.id = 'bell-settings-title';
  const closeButton = element('button', 'bell-settings__close', '✕');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', 'Закрити налаштування');
  head.append(title, closeButton);

  const body = element('div', 'bell-settings__body');
  const group = (caption: string, ...children: HTMLElement[]): HTMLElement => {
    const section = element('section', 'bell-settings__group');
    section.append(element('h3', 'bell-settings__caption', caption), ...children);
    body.append(section);
    return section;
  };
  const action = (id: string, text: string, onClick: () => void): HTMLButtonElement => {
    const button = element('button', 'bell-settings__action', text);
    button.type = 'button';
    button.id = id;
    button.addEventListener('click', onClick);
    return button;
  };

  // The three modes are pages: a link restarts the game in the chosen one.
  const modes = element('nav', 'bell-settings__modes');
  for (const [mode, label] of MODE_LINKS) {
    const link = element('a', 'bell-settings__action', label);
    link.href = `/${mode}`;
    if (mode === options.mode) link.setAttribute('aria-current', 'page');
    modes.append(link);
  }
  const home = element('a', 'bell-settings__action', '⌂ Головне меню');
  home.href = '/';
  modes.append(home);
  group('Режим', modes);

  // Quality.
  const quality = element('select', 'bell-settings__select');
  quality.id = 'bell-settings-quality';
  quality.setAttribute('aria-label', 'Якість графіки');
  for (const q of QUALITIES) quality.append(new Option(QUALITY_LABELS[q], q));
  quality.addEventListener('change', () => options.setQuality(quality.value as Quality));
  group('Якість графіки', quality);

  // Sound: a mute switch and a volume slider, moved here from the top edge.
  const mute = action('bell-settings-mute', '🔊 Звук', () =>
    options.audio.setMuted(!options.audio.muted),
  );
  const volume = document.createElement('input');
  volume.type = 'range';
  volume.min = '0';
  volume.max = '100';
  volume.step = '5';
  volume.id = 'bell-settings-volume';
  volume.className = 'bell-settings__slider';
  volume.setAttribute('aria-label', 'Гучність');
  volume.addEventListener('input', () => options.audio.setVolume(Number(volume.value) / 100));
  const soundGroup = group('Звук', mute, volume);
  soundGroup.hidden = !options.audioShown;

  // Screen and camera.
  const fullscreen = action('bell-settings-fullscreen', '⛶ Повний екран', () => {
    // Re-sync after the attempt: a refused request fires no fullscreenchange, so without this
    // the label would keep promising a mode the browser never entered.
    void toggleFullscreen().then(() => sync());
  });
  // Shown only where the Fullscreen API does not exist (iPhone Safari): adding the game to
  // the home screen is the honest full-screen path there.
  const fullscreenNote = element(
    'p',
    'bell-settings__note',
    'На iPhone Safari повний екран недоступний. «Поділитися → На головний екран» відкриє гру без панелі Safari.',
  );
  fullscreenNote.hidden = true;
  const camera = action('bell-settings-camera', 'Камера', () => {
    options.cycleCamera();
    sync();
  });
  group('Екран і камера', fullscreen, fullscreenNote, camera);

  // Touch, minimal HUD, appearance.
  const touch = element('select', 'bell-settings__select');
  touch.id = 'bell-settings-touch';
  touch.setAttribute('aria-label', 'Сенсорні кнопки');
  for (const [value, label] of TOUCH_OPTIONS) touch.append(new Option(label, value));
  touch.addEventListener('change', () => options.setTouchMode(touch.value as TouchMode));
  const minimal = action('bell-settings-minimal', 'Мінімальний HUD', () => {
    options.setMinimal(!options.getMinimal());
    sync();
  });
  minimal.setAttribute('aria-pressed', 'false');
  const appearance = action('bell-settings-appearance', 'Зовнішність', () => {
    close();
    options.openAppearance();
  });
  const coords = action('bell-settings-coordinates', '⌖ Координати', () => {
    close();
    options.openCoordinates?.();
  });
  if (!options.openCoordinates) coords.hidden = true;
  group('Керування', touch, minimal, appearance, coords);

  let diagGroup: ReturnType<typeof createDiagGroup> | null = null;
  if (options.getDiag && options.setDiag) {
    const getDiag = options.getDiag;
    const setDiag = options.setDiag;
    diagGroup = createDiagGroup({ get: getDiag, set: setDiag });
    body.insertBefore(diagGroup.element, body.querySelector('.bell-settings__help'));
  }

  const layersGroup = options.layers ? createLayersPanel(options.layers) : null;
  if (layersGroup)
    body.insertBefore(layersGroup.element, body.querySelector('.bell-settings__help'));

  const help = createSettingsHelp();
  body.append(help.element);

  const done = element('button', 'bell-button bell-settings__done', 'Готово');
  done.type = 'button';
  body.append(done);

  sheet.append(head, body);
  panel.append(sheet);
  gear.addEventListener('click', () => toggle());
  closeButton.addEventListener('click', () => close());
  done.addEventListener('click', () => close());
  // A click on the dimmed sheet edge closes the screen; a click inside never does.
  panel.addEventListener('pointerdown', event => {
    if (event.target === panel) close();
  });

  const sync = (): void => {
    quality.value = options.getQuality();
    mute.textContent = options.audio.muted ? '🔇 Звук вимкнено' : '🔊 Звук увімкнено';
    mute.setAttribute('aria-pressed', String(!options.audio.muted));
    volume.value = String(Math.round(options.audio.volume * 100));
    volume.disabled = options.audio.muted;
    fullscreen.textContent = isFullscreen() ? '🗗 Вікно' : '⛶ Повний екран';
    fullscreenNote.hidden = isFullscreenSupported();
    camera.textContent = `Камера: ${CAMERA_NAMES[options.getCameraMode()]}`;
    touch.value = options.getTouchMode();
    const minimalOn = options.getMinimal();
    minimal.setAttribute('aria-pressed', String(minimalOn));
    minimal.classList.toggle('bell-settings__action--on', minimalOn);
    coords.hidden = !options.hasCoordinates?.();
    diagGroup?.sync();
    layersGroup?.sync();
  };

  const open = (section: 'main' | 'help' = 'main'): void => {
    if (isOpen) {
      if (section === 'help') help.show();
      return;
    }
    isOpen = true;
    sync();
    panel.hidden = false;
    document.body.classList.add('bell--settings');
    options.onOpenChange(true);
    if (section === 'help') help.show();
    else closeButton.focus();
  };

  const close = (): void => {
    if (!isOpen) return;
    isOpen = false;
    panel.hidden = true;
    document.body.classList.remove('bell--settings');
    options.onOpenChange(false);
  };

  const toggle = (): void => (isOpen ? close() : open());

  const onAudioChange = options.audio.onChange(sync);
  const onFullscreenChange = (): void => sync();
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  const keydown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
    )
      return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    if (event.code === 'Escape' && isOpen) close();
    else if (event.code === 'Slash' && event.shiftKey) open('help');
    else if (event.code === 'F11') {
      event.preventDefault();
      void toggleFullscreen();
    }
  };
  addEventListener('keydown', keydown);

  sync();
  (options.buttonParent ?? document.body).append(gear);
  document.body.append(panel);

  return {
    get isOpen() {
      return isOpen;
    },
    open,
    close,
    toggle,
    update: sync,
    dispose() {
      onAudioChange();
      removeEventListener('keydown', keydown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
      document.body.classList.remove('bell--settings');
      gear.remove();
      panel.remove();
    },
  };
}
