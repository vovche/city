// The health bar of the player, in the top left corner of the HUD.
import './health-hud.css';
import { mountHud, unmountHud } from './hud-regions';

const LOW_SHARE = 0.35;

export interface HealthHud {
  show(share: number, visible: boolean): void;
  dispose(): void;
}

export function createHealthHud(): HealthHud {
  const root = document.createElement('div');
  root.id = 'bell-health';
  root.className = 'bell-health';
  root.setAttribute('role', 'meter');
  root.setAttribute('aria-label', 'Здоров’я');
  const label = document.createElement('span');
  label.textContent = 'Здоров’я';
  const track = document.createElement('div');
  track.className = 'bell-health__track';
  const fill = document.createElement('div');
  fill.className = 'bell-health__fill';
  track.append(fill);
  root.append(label, track);
  root.hidden = true;
  mountHud(root, 'top-left', { order: 2 });
  let shown = -1;
  return {
    show(share, visible) {
      root.hidden = !visible;
      const percent = Math.round(share * 100);
      if (percent === shown) return;
      shown = percent;
      fill.style.width = `${percent}%`;
      root.toggleAttribute('data-low', share < LOW_SHARE);
      root.setAttribute('aria-valuenow', String(percent));
    },
    dispose() {
      unmountHud(root);
    },
  };
}
