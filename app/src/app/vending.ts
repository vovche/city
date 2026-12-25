// The vending machines in the running game: drawn when the camera is near, and a shop at the key.
import rows from '../drive/vending-spots.json';
import type { Spot } from '../drive/vending-spots';
import { createMachines, type Machines } from '../render/vending-mesh';
import type { Session } from './session';

export const MACHINES: readonly Spot[] = rows;
const DRAW_M = 150;
const REDRAW_S = 0.5;
/** Reach to the middle of a machine, m. */
const REACH_M = 1.5;

export interface Vending {
  /** Once a frame. */
  frame(): void;
  /** A walker stands at a machine. */
  near(): boolean;
  /** Writes into the hint when a machine is within reach. */
  prompt(hint: HTMLElement): void;
  /** The action key: opens the shop; false when no machine is concerned. */
  toggle(): boolean;
}

export function createVending(s: Session): Vending {
  let machines: Machines | null = null;
  let next = 0;
  s.onDispose(() => machines?.dispose());

  const near = (): boolean => {
    const walker = s.walker;
    if (!walker || !s.onFoot() || walker.aloft() || walker.riding()) return false;
    const { x, z, grounded } = walker.get();
    return grounded && MACHINES.some(m => Math.hypot(m.x - x, m.z - z) < REACH_M);
  };

  return {
    near,
    frame() {
      const eye = s.scene.activeCamera?.globalPosition;
      const walker = s.walker;
      const now = performance.now() / 1000;
      if (!eye || !walker || !s.collision || now < next) return;
      next = now + REDRAW_S;
      const close = MACHINES.filter(m => Math.hypot(m.x - eye.x, m.z - eye.z) < DRAW_M);
      if (!close.length && !machines) return;
      machines ??= createMachines(s.scene);
      machines.set(close.map(m => ({ ...m, y: walker.groundAt(m.x, m.z) })));
    },
    prompt(hint) {
      if (!near()) return;
      hint.textContent = 'G — автомат із їжею';
      hint.style.display = '';
      s.touchControls.setCanEnter(true);
    },
    toggle() {
      if (!near() || !s.economy) return false;
      s.economy.openShop();
      return true;
    },
  };
}
