import { mountHud, unmountHud } from './hud-regions';
import { symbol } from './hud-symbol';
import './remembrance.css';

/** Announce the reason for the pause once. The seconds are for sighted players. */
export function showRemembrance() {
  const bar = document.createElement('div');
  bar.className = 'bell-remembrance';
  bar.setAttribute('role', 'status');
  const time = document.createElement('span');
  time.setAttribute('aria-hidden', 'true');
  bar.append(symbol('candle'), 'Хвилина мовчання', time);
  mountHud(bar, 'top-center', { order: -10 });
  return {
    setSeconds(left: number) {
      time.textContent = left === 60 ? '1:00' : '0:' + String(left).padStart(2, '0');
    },
    dispose: () => unmountHud(bar),
  };
}
