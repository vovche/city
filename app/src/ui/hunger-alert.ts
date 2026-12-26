// The warning of an empty stomach, in the middle of the top: on every screen, in the minimal HUD
// too. A tap opens the bag when there is something in it.
import './hunger-alert.css';
import { mountHud, unmountHud } from './hud-regions';
import type { HungerText } from './hunger-text';

export interface HungerAlert {
  /** `way` is «↗ 120 м» to the nearest food machine; a null text hides the warning. */
  show(text: HungerText | null, way: string, canOpenBag: boolean): void;
  dispose(): void;
}

export function createHungerAlert(openBag: () => void): HungerAlert {
  const root = document.createElement('button');
  root.type = 'button';
  root.id = 'bell-hunger';
  root.className = 'bell-hunger';
  root.setAttribute('aria-live', 'polite');
  root.hidden = true;
  const title = document.createElement('b');
  const advice = document.createElement('span');
  const where = document.createElement('span');
  where.className = 'bell-hunger__way';
  root.append(title, advice, where);
  root.onclick = () => {
    root.blur();
    openBag();
  };
  mountHud(root, 'top-center', { order: 1 });
  let shown = '';

  return {
    show(text, way, canOpenBag) {
      const next = text ? `${text.level}|${text.title}|${text.advice}|${way}|${canOpenBag}` : '';
      if (next === shown) return;
      shown = next;
      root.hidden = !text;
      if (!text) return;
      root.dataset.level = text.level;
      root.disabled = !canOpenBag;
      title.textContent = `🍔 ${text.title}`;
      advice.textContent = text.advice;
      where.textContent = way && `Автомат з їжею: ${way}`;
    },
    dispose() {
      unmountHud(root);
    },
  };
}
