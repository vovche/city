// The word of a comic that bursts out where a blow lands. It stands over the picture, not in the
// HUD, and is gone in a moment.
export interface ComicBurst {
  /** At a point of the canvas, CSS px. */
  show(text: string, x: number, y: number, tone: 'hit' | 'ouch'): void;
  dispose(): void;
}

const SHOWN_AT_ONCE = 4;
const TILTS = [-12, 8, -5, 13];

export function createComicBurst(): ComicBurst {
  const words = Array.from({ length: SHOWN_AT_ONCE }, () => {
    const word = document.createElement('div');
    word.className = 'bell-burst';
    word.setAttribute('aria-hidden', 'true');
    word.hidden = true;
    word.addEventListener('animationend', () => (word.hidden = true));
    return word;
  });
  let turn = 0;
  return {
    show(text, x, y, tone) {
      const at = turn++ % SHOWN_AT_ONCE;
      const word = words[at]!;
      // Out of the page and back: that starts the animation again.
      word.remove();
      word.textContent = text;
      word.classList.toggle('bell-burst--ouch', tone === 'ouch');
      word.style.left = `${x}px`;
      word.style.top = `${y}px`;
      word.style.setProperty('--tilt', `${TILTS[at]}deg`);
      word.hidden = false;
      document.body.append(word);
    },
    dispose() {
      for (const word of words) word.remove();
    },
  };
}
