// The vending machines in the running game: drawn when the camera is near, and a shop at the key.
import { SHOP_NAMES, type Shop } from '../game/economy';
import rows from '../drive/vending-spots.json';
import type { Spot } from '../drive/vending-spots';
import { createMachines, type Machines } from '../render/vending-mesh';
import type { Session } from './session';

export const MACHINES: readonly Spot[] = rows;
const DRAW_M = 150;
const REDRAW_S = 0.5;
const NONE = [] as const;
/** Reach to the middle of a machine, m. */
const REACH_M = 1.5;

export interface Vending {
  /** Once a frame. */
  frame(): void;
  /** A walker stands at a machine. */
  near(): boolean;
  /** True when a shop owns the action button. */
  prompt(hint: HTMLElement): boolean;
  /** The action key: opens the shop; false when no machine is concerned. */
  toggle(): boolean;
}

export function createVending(s: Session): Vending {
  let machines: Machines | null = null;
  const close: (Spot & { y: number })[] = [];
  let next = 0;
  s.onDispose(() => machines?.dispose());

  const nearby = (): Shop | null => {
    const walker = s.walker;
    if (!walker || !s.onFoot() || walker.aloft() || walker.riding()) return null;
    const { x, z, grounded } = walker.get();
    if (!grounded) return null;
    if (MACHINES.some(m => Math.hypot(m.x - x, m.z - z) < REACH_M)) return 'machine';
    return s.kiosks.find(m => Math.hypot(m.x - x, m.z - z) < REACH_M)?.kind ?? null;
  };

  return {
    near: () => nearby() !== null,
    frame() {
      const eye = s.scene.activeCamera?.globalPosition;
      const walker = s.walker;
      const now = performance.now() / 1000;
      if (!eye || !walker || !s.collision || now < next) return;
      next = now + REDRAW_S;
      // Reuse the placements, but recheck the ground as detailed tiles arrive.
      let count = 0;
      for (const spot of MACHINES) {
        if (Math.hypot(spot.x - eye.x, spot.z - eye.z) < DRAW_M) {
          const y = walker.groundAt(spot.x, spot.z);
          const place = close[count++];
          if (place) Object.assign(place, spot).y = y;
          else close.push({ ...spot, y });
        }
      }
      if (!count) return machines?.set(NONE);
      close.length = count;
      machines ??= createMachines(s.scene);
      machines.set(close);
    },
    prompt(hint) {
      const kind = nearby();
      if (!kind) return false;
      const text = kind === 'machine' ? 'G — автомат із їжею' : `G — кіоск «${SHOP_NAMES[kind]}»`;
      if (hint.textContent !== text) hint.textContent = text;
      if (hint.style.display !== '') hint.style.display = '';
      s.touchControls.setCanEnter(true, kind === 'machine' ? 'machine' : 'kiosk');
      return true;
    },
    toggle() {
      const kind = nearby();
      if (!kind || !s.economy) return false;
      s.economy.openShop(kind);
      return true;
    },
  };
}
