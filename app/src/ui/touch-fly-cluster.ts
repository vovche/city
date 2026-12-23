// The fly-mode cluster: a bottom-right row under the right thumb's resting spot, clear of
// the speed readout above it. The left thumb keeps the floating stick and the right thumb
// swipes the canvas to look; these held buttons are the extra fingers.
import { createTouchButton, paintHoldButton } from './touch-buttons';
import { bindHold, type HoldBinding } from './touch-hold';

export interface TouchFlyCluster {
  readonly element: HTMLDivElement;
  /** End every held fly button (mode switch, pad hidden, dispose). */
  endHolds(): void;
  dispose(): void;
}

export interface TouchFlyClusterOptions {
  onFlyUp?(down: boolean): void;
  onFlyDown?(down: boolean): void;
  onFlyBoost?(down: boolean): void;
}

export function createTouchFlyCluster(options: TouchFlyClusterOptions): TouchFlyCluster {
  const element = document.createElement('div');
  Object.assign(element.style, {
    position: 'fixed',
    right: 'calc(12px + env(safe-area-inset-right, 0px))',
    bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
    display: 'none',
    gap: '12px',
    alignItems: 'flex-end',
    pointerEvents: 'none',
  });

  const bindings: HoldBinding[] = [];
  const flyHoldButton = (
    label: string,
    onChange: ((down: boolean) => void) | undefined,
    wide: boolean,
  ): HTMLButtonElement | null => {
    if (!onChange) return null;
    const el = createTouchButton(label, () => undefined, 0, 0);
    el.onclick = null;
    el.setAttribute('aria-pressed', 'false');
    Object.assign(el.style, { position: 'static' });
    if (wide) Object.assign(el.style, { width: '76px', borderRadius: '28px', fontSize: '11px' });
    bindings.push(bindHold(el, onChange, down => paintHoldButton(el, down)));
    return el;
  };
  for (const flyButton of [
    flyHoldButton('Вгору', options.onFlyUp, false),
    flyHoldButton('Вниз', options.onFlyDown, false),
    flyHoldButton('Прискорення', options.onFlyBoost, true),
  ])
    if (flyButton) element.append(flyButton);

  return {
    element,
    endHolds() {
      for (const binding of bindings) binding.end();
    },
    dispose() {
      for (const binding of bindings) binding.dispose();
      element.remove();
    },
  };
}
