// The wanted stars at the top of the screen.
import './wanted-hud.css';
import { MAX_STARS } from '../police/wanted';
import { mountHud, unmountHud } from './hud-regions';

export interface WantedHud {
  show(stars: number, seen: boolean): void;
  dispose(): void;
}

export function createWantedHud(): WantedHud {
  const chip = document.createElement('div');
  chip.id = 'bell-wanted';
  // Not a `bell-chip`: those are hints, hidden on phones and in the minimal HUD.
  chip.className = 'bell-wanted';
  chip.hidden = true;
  const stars = document.createElement('div');
  stars.className = 'bell-wanted__stars';
  const note = document.createElement('div');
  note.className = 'bell-wanted__note';
  chip.append(stars, note);
  mountHud(chip, 'top-center');
  let key = '';

  return {
    show(count, seen) {
      const next = `${count}:${seen}`;
      if (next === key) return;
      key = next;
      chip.hidden = count === 0;
      chip.classList.toggle('bell-wanted--seen', seen);
      stars.textContent = 'Розшук ' + '★'.repeat(count) + '☆'.repeat(MAX_STARS - count);
      note.textContent = seen ? 'Поліція тебе бачить' : 'Сховайся — і розшук згасне';
    },
    dispose() {
      unmountHud(chip);
    },
  };
}
