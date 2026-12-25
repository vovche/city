// The hint of a stuck car; a tap on it (or T) calls the tow.
import { mountHud, unmountHud } from '../ui/hud-regions';
import type { StuckIn } from './bog';

const TEXT: Readonly<Record<StuckIn, string>> = {
  field: 'Машина загрузла в полі',
  pothole: 'Колесо застрягло у вибоїні',
};

export interface StuckHud {
  show(where: StuckIn | null): void;
  dispose(): void;
}

export function createStuckHud(tow: () => void, active: () => boolean): StuckHud {
  const chip = document.createElement('button');
  chip.id = 'bell-stuck-hint';
  chip.className = 'bell-chip';
  chip.type = 'button';
  chip.style.display = 'none';
  chip.style.pointerEvents = 'auto';
  chip.onclick = tow;
  mountHud(chip, 'bottom');
  const onKey = (event: KeyboardEvent): void => {
    if (event.code === 'KeyT' && !event.repeat && active()) tow();
  };
  globalThis.addEventListener?.('keydown', onKey);
  return {
    show(where) {
      chip.style.display = where ? '' : 'none';
      if (where) chip.textContent = `${TEXT[where]}: розгойдуйте W ↔ S · G — вийти · T — на дорогу`;
    },
    dispose() {
      globalThis.removeEventListener?.('keydown', onKey);
      unmountHud(chip);
    },
  };
}
