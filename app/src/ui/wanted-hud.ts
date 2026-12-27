// The wanted stars at the top of the screen.
import './wanted-hud.css';
import type { Attack } from '../army/engagement';
import { MAX_STARS } from '../police/wanted';
import { mountHud, unmountHud } from './hud-regions';

export interface WantedHud {
  show(stars: number, seen: boolean, army?: Attack | null): void;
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
    show(count, seen, army) {
      const seconds = army ? Math.ceil(army.leftS) : 0;
      const next = `${count}:${seen}:${army === undefined ? 'off' : army?.unit}:${army?.phase}:${seconds}`;
      if (next === key) return;
      key = next;
      chip.hidden = count === 0;
      chip.classList.toggle('bell-wanted--seen', seen);
      stars.textContent = 'Розшук ' + '★'.repeat(count) + '☆'.repeat(MAX_STARS - count);
      chip.classList.toggle('bell-wanted--danger', !!army);
      if (army) {
        const source =
          army.unit === 'tank' ? 'Танк' : army.unit === 'helicopter' ? 'Вертоліт' : 'Броньовик';
        note.textContent =
          army.phase === 'track'
            ? source + ' · Постріл через ' + seconds + ' с'
            : source + ' · Відійди вбік!';
      } else if (army === null) {
        note.textContent = seen ? 'ЗСУ · Тебе помітили' : 'ЗСУ · Триває пошук';
      } else note.textContent = seen ? 'Поліція тебе бачить' : 'Сховайся — і розшук згасне';
    },
    dispose() {
      unmountHud(chip);
    },
  };
}
