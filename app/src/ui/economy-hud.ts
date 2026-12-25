// Under the health bar: the money, how full the player is, and the button of the bag. Short notes
// about money and hunger appear below.
import './economy.css';
import './holiday.css';
import { mountHud, unmountHud } from './hud-regions';

const LOW_SHARE = 0.3;
const NOTE_MS = 4000;

export interface EconomyHud {
  show(money: number, share: number, items: number): void;
  say(text: string): void;
  /** The way to the nearest food machine while hungry; null hides it. */
  way(text: string | null): void;
  setVisible(visible: boolean): void;
  dispose(): void;
}

export function createEconomyHud(openBag: () => void): EconomyHud {
  const root = document.createElement('div');
  root.id = 'bell-economy';
  root.className = 'bell-economy';
  const money = document.createElement('span');
  money.className = 'bell-economy__money';
  const label = document.createElement('span');
  label.textContent = 'Ситість';
  const track = document.createElement('div');
  track.className = 'bell-economy__track';
  track.setAttribute('role', 'meter');
  track.setAttribute('aria-label', 'Ситість');
  const fill = document.createElement('div');
  fill.className = 'bell-economy__fill';
  track.append(fill);
  const bag = document.createElement('button');
  bag.type = 'button';
  bag.className = 'bell-economy__bag';
  bag.title = 'Сумка з їжею (I)';
  bag.setAttribute('aria-label', 'Сумка з їжею');
  bag.onclick = () => {
    bag.blur();
    openBag();
  };
  root.append(money, label, track, bag);
  root.hidden = true;
  const note = document.createElement('div');
  note.className = 'bell-chip bell-economy__note';
  note.setAttribute('role', 'status');
  note.hidden = true;
  mountHud(root, 'top-left', { order: 3 });
  mountHud(note, 'top-left', { order: 4 });
  const arrow = document.createElement('div');
  arrow.id = 'bell-food-way';
  arrow.className = 'bell-holiday__track';
  arrow.hidden = true;
  mountHud(arrow, 'top-left', { order: 6 });
  let timer = 0;
  let shown = '';

  return {
    show(sum, share, items) {
      const percent = Math.ceil(share * 100);
      const next = `${sum} ${percent} ${items}`;
      if (next === shown) return;
      shown = next;
      money.textContent = `${sum} ₴`;
      fill.style.width = `${percent}%`;
      root.toggleAttribute('data-low', share <= LOW_SHARE);
      track.setAttribute('aria-valuenow', String(percent));
      bag.textContent = items ? `🎒 ${items}` : '🎒';
    },
    say(text) {
      note.textContent = text;
      note.hidden = false;
      clearTimeout(timer);
      timer = window.setTimeout(() => (note.hidden = true), NOTE_MS);
    },
    way(text) {
      arrow.hidden = text === null;
      if (text !== null && arrow.textContent !== text) arrow.textContent = text;
    },
    setVisible(visible) {
      root.hidden = !visible;
      if (!visible) note.hidden = true;
    },
    dispose() {
      clearTimeout(timer);
      unmountHud(root);
      unmountHud(note);
      unmountHud(arrow);
    },
  };
}
