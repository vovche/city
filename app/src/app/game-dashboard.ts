// The dashboard inside the game: the ☰ button, Escape, `?` and F11, and the tabs only a running
// game has.
import { audioControlsShown } from '../audio/settings';
import { watchPointerEscape } from '../input/pointer-lock';
import { actionRow } from '../ui/dashboard/controls';
import { createDashboard, type Dashboard } from '../ui/dashboard/dashboard';
import { createSections } from '../ui/dashboard/sections';
import type { SettingsPort } from '../ui/dashboard/settings-port';
import type { DiagKey, DiagSettings } from '../ui/diag-settings';
import { escapeLayerOpen, installEscape, isTextField, pushEscapeLayer } from '../ui/escape';
import { toggleFullscreen } from '../ui/fullscreen';
import { createHotkeysPopup } from '../ui/hotkeys-popup';
import { createLayerRows } from '../ui/layers-panel';
import { createDiagRows } from '../ui/settings-diag';
import type { Session } from './session';

export interface GameDashboardOptions {
  port: SettingsPort;
  getDiag(): DiagSettings;
  setDiag(key: DiagKey, value: boolean): void;
  layersReady(): boolean;
  openAppearance(): void;
  openCoordinates(): void;
  hasCoordinates(): boolean;
}

/** Restarts the page without the address options the player has just overruled. */
function restartCity(): void {
  const query = new URLSearchParams(location.search);
  query.delete('time');
  const text = query.toString();
  location.assign(location.pathname + (text ? `?${text}` : ''));
}

export function createGameDashboard(s: Session, options: GameDashboardOptions): Dashboard {
  const { port } = options;
  const appearance = actionRow('bell-settings-appearance', 'Зовнішність героя', () => {
    dashboard.close();
    options.openAppearance();
  });
  const coordinates = actionRow('bell-settings-coordinates', 'Координати', () => {
    dashboard.close();
    options.openCoordinates();
  });
  coordinates.sync = () => void (coordinates.element.hidden = !options.hasCoordinates());
  const replays = actionRow('bell-settings-replays', '🎬 Реплеї', () => {
    dashboard.close();
    s.replays?.open();
  });

  let releaseEscape: (() => void) | null = null;
  const dashboard = createDashboard({
    title: 'Меню',
    resume: 'Продовжити',
    mode: s.params.mode,
    href: mode => `/${mode}`,
    sections: [
      ...(s.friends
        ? [{ id: 'friends', title: 'Кімната', rows: [{ element: s.friends.panel, sync() {} }] }]
        : []),
      ...createSections(port, {
        room: !!s.friends,
        game: s.params.mode === 'drive' ? [replays, appearance, coordinates] : [coordinates],
        sound: audioControlsShown(location.search),
        restart: {
          // The classic town and the editor take another time of day only at a new start.
          needed: () => {
            const time = port.time.get();
            return !s.params.pages && time !== 'auto' && time !== s.params.time;
          },
          run: restartCity,
        },
      }),
      ...(s.holiday ? [{ id: 'today', title: 'Сьогодні', rows: [s.holiday.card] }] : []),
      {
        id: 'more',
        title: 'Інше',
        rows: [
          ...createLayerRows({ controls: s.layerControls, isAvailable: options.layersReady }),
          ...createDiagRows({ get: options.getDiag, set: options.setDiag }),
        ],
      },
    ],
    onOpenChange(open) {
      if (open) releaseEscape = pushEscapeLayer(() => dashboard.close(), true);
      else {
        releaseEscape?.();
        releaseEscape = null;
      }
      s.setKeyboardOwner('settings', open);
    },
  });

  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'bell-settings-open';
  button.className = 'bell-hud-button';
  button.textContent = '☰';
  button.title = 'Меню (Esc)';
  button.setAttribute('aria-label', 'Меню й налаштування');
  button.addEventListener('click', () => dashboard.open());
  s.hudTop.append(button);

  const open = (): void => {
    if (!document.getElementById('bell-loading')) dashboard.open();
  };
  const removers = [
    installEscape({
      neededElsewhere: () => s.editor?.usesEscape() ?? false,
      openDashboard: open,
    }),
    watchPointerEscape(() => {
      if (!escapeLayerOpen()) open();
    }),
    s.audio.onChange(dashboard.update),
  ];
  let releaseKeys: (() => void) | null = null;
  const keys = createHotkeysPopup(open => {
    if (open) releaseKeys = pushEscapeLayer(() => keys.toggle(), true);
    else releaseKeys?.();
    s.setKeyboardOwner('settings', open || dashboard.isOpen);
  });
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    // The map editor has F1 for a camera preset of its own.
    if (event.code === 'F1' && s.params.mode !== 'build') {
      event.preventDefault();
      if (!dashboard.isOpen && !document.getElementById('bell-loading')) keys.toggle();
    } else if (event.code === 'F11') {
      event.preventDefault();
      void toggleFullscreen();
    } else if (event.code === 'Slash' && event.shiftKey && !isTextField(event.target))
      dashboard.open('controls');
  };
  const onFullscreen = (): void => dashboard.update();
  addEventListener('keydown', onKeyDown);
  document.addEventListener('fullscreenchange', onFullscreen);
  document.addEventListener('webkitfullscreenchange', onFullscreen);

  return {
    ...dashboard,
    get isOpen() {
      return dashboard.isOpen;
    },
    dispose() {
      for (const remove of removers) remove();
      removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.removeEventListener('webkitfullscreenchange', onFullscreen);
      releaseEscape?.();
      releaseKeys?.();
      keys.dispose();
      button.remove();
      dashboard.dispose();
    },
  };
}
