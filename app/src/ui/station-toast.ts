// A line shown for a moment: the station name of the car radio, one-off hints.
import { mountHud, unmountHud } from './hud-regions';

const VISIBLE_MS = 2600;

export interface StationToast {
  show(text: string, ms?: number): void;
  hide(): void;
  dispose(): void;
}

/** `id` must be unique in the page: every caller but the radio names its own. */
export function createStationToast(id = 'bell-station'): StationToast {
  const element = document.createElement('div');
  element.id = id;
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
    show(text, ms = VISIBLE_MS) {
      hide();
      element.textContent = text;
      element.hidden = false;
      timer = setTimeout(hide, ms);
    },
    hide,
    dispose() {
      hide();
      unmountHud(element);
    },
  };
}
