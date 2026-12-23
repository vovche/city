// The station name shown for a moment when the car radio starts to sound.
import { mountHud, unmountHud } from './hud-regions';

const VISIBLE_MS = 2600;

export interface StationToast {
  show(text: string): void;
  hide(): void;
  dispose(): void;
}

export function createStationToast(): StationToast {
  const element = document.createElement('div');
  element.id = 'bell-station';
  element.className = 'bell-toast';
  element.setAttribute('role', 'status');
  element.hidden = true;
  mountHud(element, 'center', { order: -1 });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hide = (): void => {
    clearTimeout(timer);
    element.hidden = true;
  };
  return {
    show(text) {
      hide();
      element.textContent = text;
      element.hidden = false;
      timer = setTimeout(hide, VISIBLE_MS);
    },
    hide,
    dispose() {
      hide();
      unmountHud(element);
    },
  };
}
