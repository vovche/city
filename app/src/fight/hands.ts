// From keys and fingers to what a fighter is asked to do. The own fighter is always on the left of
// the picture, so right is towards the other one. Pure.
import { NO_ORDERS, type Orders } from './fighter';
import type { Button } from './moves';

export type Way = 'left' | 'right' | 'up' | 'down';

/** Two taps of one way within this time are a leap or a step aside, s. */
const DOUBLE_S = 0.27;

export interface Hands {
  /** A way goes down or comes up; `nowS` is any steady clock. */
  way(way: Way, down: boolean, nowS: number): void;
  guard(down: boolean): void;
  hit(button: Button): void;
  /** The orders of this step; what was tapped is told once. */
  take(): Orders;
  /** Lets everything go. */
  drop(): void;
}

export function createHands(): Hands {
  const held = new Set<Way>();
  const tapped = new Map<Way, number>();
  let guards = false;
  let side = 0;
  let dash = 0;
  const pressed: Button[] = [];
  return {
    way(way, down, nowS) {
      if (!down) return void held.delete(way);
      if (held.has(way)) return;
      held.add(way);
      const again = nowS - (tapped.get(way) ?? -Infinity) < DOUBLE_S;
      tapped.set(way, again ? -Infinity : nowS);
      // Up is a step into the picture, down twice one out of it.
      if (way === 'up') side = 1;
      else if (again && way === 'down') side = -1;
      else if (again) dash = way === 'right' ? 1 : -1;
    },
    guard(down) {
      guards = down;
    },
    hit(button) {
      if (pressed.length < 2) pressed.push(button);
    },
    take() {
      const orders: Orders = {
        ...NO_ORDERS,
        forward: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0),
        low: held.has('down') && side === 0,
        guard: guards,
        side,
        dash,
        pressed: pressed.shift() ?? null,
      };
      side = dash = 0;
      return orders;
    },
    drop() {
      held.clear();
      tapped.clear();
      pressed.length = 0;
      guards = false;
      side = dash = 0;
    },
  };
}

/** Keys by their place on the keyboard, whatever the layout. */
export const WAY_KEYS: Readonly<Record<string, Way>> = {
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
}; // prettier-ignore
export const HIT_KEYS: Readonly<Record<string, Button>> = {
  KeyU: 'lp', KeyI: 'rp', KeyJ: 'lk', KeyK: 'rk', KeyO: 'hold',
  Numpad4: 'lp', Numpad5: 'rp', Numpad1: 'lk', Numpad2: 'rk', Numpad6: 'hold',
}; // prettier-ignore
export const GUARD_KEYS: ReadonlySet<string> = new Set(['Space', 'KeyL', 'Numpad3']);
