// The drawn floating stick: a ring that appears where the left thumb lands. Movement is
// transform-only (no per-move left/top layout), and the knob travel comes from the same
// touch-stick geometry the input logic uses, so picture and deflection cannot drift apart.
import type { TouchStickState } from '../input/player-input';
import {
  STICK_BASE_DIAMETER_PX,
  STICK_KNOB_DIAMETER_PX,
  stickKnobOffsetPx,
} from '../input/touch-stick';

export interface TouchStickView {
  /** Show/move the stick for a thumb state; null or inactive hides it. */
  update(state: TouchStickState | null): void;
  dispose(): void;
}

export function createTouchStickView(parent: HTMLElement): TouchStickView {
  const base = document.createElement('div');
  base.setAttribute('aria-hidden', 'true');
  base.className = 'bell-stick-base';
  Object.assign(base.style, {
    position: 'fixed',
    left: '0px',
    top: '0px',
    width: `${STICK_BASE_DIAMETER_PX}px`,
    height: `${STICK_BASE_DIAMETER_PX}px`,
    borderRadius: '50%',
    // A light ring with a dark seat line: on a pale sky the white ring alone disappears,
    // so the dark outline keeps the base readable against bright haze.
    border: '2px solid var(--stick-ring, rgba(255, 255, 255, 0.9))',
    background:
      'radial-gradient(circle, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.03) 70%, transparent 100%)',
    boxShadow: '0 0 0 2px rgba(8, 18, 28, 0.55), 0 0 16px rgba(0, 0, 0, 0.35)',
    display: 'none',
    pointerEvents: 'none',
    boxSizing: 'border-box',
    willChange: 'transform',
  });

  const knob = document.createElement('div');
  Object.assign(knob.style, {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: `${STICK_KNOB_DIAMETER_PX}px`,
    height: `${STICK_KNOB_DIAMETER_PX}px`,
    marginLeft: `${-STICK_KNOB_DIAMETER_PX / 2}px`,
    marginTop: `${-STICK_KNOB_DIAMETER_PX / 2}px`,
    borderRadius: '50%',
    background: 'rgba(255, 255, 255, 0.85)',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.45)',
    pointerEvents: 'none',
    willChange: 'transform',
  });
  const badge = document.createElement('span');
  badge.textContent = 'Біг';
  badge.className = 'bell-stick-run';
  badge.hidden = true;
  base.append(knob, badge);
  parent.append(base);

  return {
    update(state) {
      if (!state?.active) {
        base.style.display = 'none';
        return;
      }
      base.style.display = 'block';
      if (badge.hidden === !!state.running) {
        badge.hidden = !state.running;
        base.classList.toggle('bell-stick-base--running', !!state.running);
      }
      // The base sits with its centre on the (already clamped) origin; only transforms move.
      base.style.transform = `translate3d(${state.originX}px, ${state.originY}px, 0) translate(-50%, -50%)`;
      const offset = stickKnobOffsetPx(
        state.currentX - state.originX,
        state.currentY - state.originY,
      );
      knob.style.transform = `translate3d(${offset.x}px, ${offset.y}px, 0)`;
    },
    dispose() {
      base.remove();
    },
  };
}
