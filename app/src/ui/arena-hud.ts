// A bout on the screen: health, rounds, the clock, the combination under way, the words of the
// referee, and on a phone a stick and the buttons.
import './arena.css';
import type { Corner } from '../fight/events';
import type { Way } from '../fight/hands';
import type { Button } from '../fight/moves';
import { stickDeflectionFromDelta, stickKnobOffsetPx } from '../input/touch-stick';
import { mountHud, unmountHud } from './hud-regions';
import { bindHold, type HoldBinding } from './touch-hold';

/** Deflection of the stick at which a way counts as pressed. */
const PRESSED = 0.45;
/** What the word of the referee stays for, ms. */
const WORD_MS = { short: 900, long: 2100 };
const BUTTONS: readonly (readonly [Button | 'guard', string, string])[] = [
  ['lp', '👊', 'Ліва рука'],
  ['rp', '🥊', 'Права рука'],
  ['guard', '🛡️', 'Блок'],
  ['lk', '🦵', 'Ліва нога'],
  ['rk', '🦶', 'Права нога'],
  ['hold', '🤼', 'Захват'],
];

export interface ArenaHudOptions {
  onWay(way: Way, down: boolean): void;
  onGuard(down: boolean): void;
  onHit(button: Button): void;
  onLeave(): void;
}

export interface ArenaHud {
  /** The names of a new bout; null hides everything. */
  show(names: readonly [string, string] | null): void;
  /** Health 0 … 1 and rounds won, of both; the clock, s. */
  state(health: readonly [number, number], wins: readonly [number, number], leftS: number): void;
  word(text: string, long?: boolean, small?: string): void;
  combo(by: Corner, blows: number, damage: number): void;
  dispose(): void;
}

const el = (cls: string, text = '', tag: 'div' | 'span' | 'b' = 'div'): HTMLElement => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};

/** A stick under the left thumb that tells the four ways. */
function createStick(onWay: ArenaHudOptions['onWay']) {
  const base = el('bell-arena-stick');
  const knob = el('bell-arena-stick__knob');
  base.append(knob);
  let finger: number | null = null;
  const held = new Set<Way>();
  const aim = (x: number, up: number): void => {
    const now: Record<Way, boolean> = {
      right: x > PRESSED,
      left: x < -PRESSED,
      up: up > PRESSED && up > Math.abs(x),
      down: up < -PRESSED,
    };
    for (const way of Object.keys(now) as Way[]) {
      if (now[way] === held.has(way)) continue;
      if (now[way]) held.add(way);
      else held.delete(way);
      onWay(way, now[way]);
    }
  };
  const move = (event: PointerEvent): void => {
    if (event.pointerId !== finger) return;
    const { left, top, width, height } = base.getBoundingClientRect();
    const [dx, dy] = [event.clientX - left - width / 2, event.clientY - top - height / 2];
    const shown = stickKnobOffsetPx(dx, dy);
    knob.style.transform = `translate(${shown.x}px, ${shown.y}px)`;
    const { x, y } = stickDeflectionFromDelta(dx, -dy);
    aim(x, y);
  };
  const end = (event?: PointerEvent): void => {
    if (event && event.pointerId !== finger) return;
    finger = null;
    knob.style.transform = '';
    aim(0, 0);
  };
  base.addEventListener('pointerdown', event => {
    if (finger !== null) return;
    event.preventDefault();
    finger = event.pointerId;
    base.setPointerCapture(event.pointerId);
    move(event);
  });
  base.addEventListener('pointermove', move);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    base.addEventListener(name, end);
  return { base, end };
}

export function createArenaHud(options: ArenaHudOptions): ArenaHud {
  const top = el('bell-arena');
  const sides = ([0, 1] as const).map(corner => {
    const side = el('bell-arena__side');
    side.dataset.corner = String(corner);
    const bar = el('bell-arena__bar');
    const lost = el('bell-arena__lost');
    const left = el('bell-arena__left');
    bar.append(lost, left);
    const name = el('bell-arena__name', '', 'b');
    const wins = el('bell-arena__wins');
    wins.append(el('', '', 'span'), el('', '', 'span'));
    const line = el('bell-arena__line');
    line.append(name, wins);
    side.append(bar, line);
    return { side, left, lost, name, wins, combo: el('bell-arena__combo'), shown: -1 };
  });
  const clock = el('bell-arena__clock');
  clock.setAttribute('role', 'timer');
  const leave = document.createElement('button');
  leave.type = 'button';
  leave.className = 'bell-arena__leave';
  leave.textContent = '✕';
  leave.title = 'Завершити бій (Esc)';
  leave.setAttribute('aria-label', 'Завершити бій');
  leave.onclick = () => {
    leave.blur();
    options.onLeave();
  };
  const middle = el('bell-arena__middle');
  middle.append(clock, leave);
  top.append(sides[0]!.side, middle, sides[1]!.side);
  for (const { side, combo } of sides) side.append(combo);
  const word = el('bell-arena-word');
  word.setAttribute('role', 'status');
  word.hidden = true;

  const stick = createStick(options.onWay);
  const pad = el('bell-arena-pad');
  const holds: HoldBinding[] = BUTTONS.map(([id, icon, title]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = icon;
    button.dataset.hit = id;
    button.setAttribute('aria-label', title);
    pad.append(button);
    return bindHold(
      button,
      down => {
        if (id === 'guard') options.onGuard(down);
        else if (down) options.onHit(id);
      },
      down => button.toggleAttribute('data-down', down),
    );
  });
  mountHud(top, 'top-center', { order: -2 });
  // The word and the thumbs have places of their own in the picture (arena.css).
  document.body.append(word, stick.base, pad);

  let words: ReturnType<typeof setTimeout> | undefined;
  const visible = (on: boolean): void => {
    for (const node of [top, stick.base, pad]) node.hidden = !on;
    document.body.classList.toggle('bell--arena', on);
    if (on) return;
    word.hidden = true;
    stick.end();
    for (const hold of holds) hold.end();
  };
  visible(false);

  return {
    show(names) {
      visible(names !== null);
      if (!names) return;
      sides.forEach((side, i) => {
        side.name.textContent = names[i]!;
        side.shown = -1;
        side.combo.textContent = '';
      });
    },
    state(health, wins, leftS) {
      sides.forEach((side, i) => {
        const share = health[i]!;
        if (share !== side.shown) {
          // The pale part follows the coloured one a little later (arena.css).
          side.left.style.transform = side.lost.style.transform = `scaleX(${share})`;
          side.left.toggleAttribute('data-low', share < 0.25);
          side.shown = share;
        }
        [...side.wins.children].forEach((mark, n) =>
          mark.toggleAttribute('data-won', n < wins[i]!),
        );
      });
      const text = String(Math.max(0, Math.ceil(leftS)));
      if (clock.textContent !== text) clock.textContent = text;
      clock.toggleAttribute('data-late', leftS <= 10);
    },
    word(text, long = false, small = '') {
      clearTimeout(words);
      word.replaceChildren(el('', text, 'b'), ...(small ? [el('', small, 'span')] : []));
      // Out and in again: that starts the animation anew.
      word.hidden = true;
      void word.offsetWidth;
      word.hidden = false;
      words = setTimeout(() => (word.hidden = true), long ? WORD_MS.long : WORD_MS.short);
    },
    combo(by, blows, damage) {
      const { combo } = sides[by]!;
      const text = blows > 1 ? `${blows} ${blows < 5 ? 'удари' : 'ударів'} · ${damage}` : '';
      if (combo.textContent === text) return;
      combo.textContent = text;
      combo.style.animation = 'none';
      void combo.offsetWidth;
      combo.style.animation = '';
    },
    dispose() {
      clearTimeout(words);
      visible(false);
      for (const hold of holds) hold.dispose();
      unmountHud(top);
      for (const node of [word, stick.base, pad]) node.remove();
    },
  };
}
