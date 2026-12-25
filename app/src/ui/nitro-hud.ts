// The nitro meter, the names of finished tricks and the phone's nitro button.
import './nitro-hud.css';
import { mountHud, unmountHud } from './hud-regions';
import { createTouchButton, paintHoldButton } from './touch-buttons';
import { bindHold } from './touch-hold';
import type { Award, Trick } from '../drive/stunts/rules';

export const TRICK_NAMES: Record<Trick, string> = {
  drift: 'Дрифт',
  jump: 'Стрибок',
  near: 'Впритул',
};

const POPUP_MS = 1600;
const POPUPS_AT_ONCE = 3;

export interface NitroHud {
  setVisible(visible: boolean): void;
  /** `charge` 0…1. */
  set(charge: number, burning: boolean): void;
  popup(award: Award): void;
  dispose(): void;
}

export function createNitroHud(onHold: (held: boolean) => void): NitroHud {
  const meter = document.createElement('div');
  meter.id = 'bell-nitro';
  // Not a `bell-chip`: those are hints, and phones hide them.
  meter.className = 'bell-nitro';
  const label = document.createElement('span');
  label.textContent = 'Турбо';
  const key = document.createElement('kbd');
  key.className = 'bell-nitro__key';
  key.textContent = 'N';
  const track = document.createElement('span');
  track.className = 'bell-nitro__track';
  const fill = document.createElement('span');
  fill.className = 'bell-nitro__fill';
  track.append(fill);
  meter.append(label, track, key);

  const popups = document.createElement('div');
  popups.className = 'bell-nitro-popups';
  popups.setAttribute('aria-live', 'polite');

  const button = createTouchButton('Турбо', () => undefined);
  button.onclick = null;
  button.id = 'bell-nitro-button';
  button.classList.add('bell-nitro-button');
  const hold = bindHold(button, onHold, down => paintHoldButton(button, down));

  mountHud(meter, 'bottom', { order: -1 });
  mountHud(popups, 'center', { order: -1 });
  mountHud(button, 'bottom-right');

  let shown = -1;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const setVisible = (visible: boolean): void => {
    meter.hidden = popups.hidden = !visible;
    button.classList.toggle('bell-nitro-button--off', !visible);
    if (!visible) {
      hold.end();
      popups.replaceChildren();
    }
  };
  setVisible(false);

  return {
    setVisible,
    set(charge, burning) {
      const percent = Math.round(charge * 100);
      meter.classList.toggle('bell-nitro--burning', burning);
      if (percent === shown) return;
      shown = percent;
      fill.style.width = `${percent}%`;
      meter.setAttribute('aria-label', `Турбо ${percent}%`);
    },
    popup({ trick, gain, chain }) {
      const line = document.createElement('div');
      line.className = 'bell-nitro-popup';
      line.textContent = `${TRICK_NAMES[trick]} +${gain}${chain > 1 ? ` · серія ×${chain}` : ''}`;
      popups.append(line);
      while (popups.childElementCount > POPUPS_AT_ONCE) popups.firstElementChild!.remove();
      const timer = setTimeout(() => {
        timers.delete(timer);
        line.remove();
      }, POPUP_MS);
      timers.add(timer);
    },
    dispose() {
      for (const timer of timers) clearTimeout(timer);
      hold.dispose();
      unmountHud(meter);
      unmountHud(popups);
      unmountHud(button);
    },
  };
}
