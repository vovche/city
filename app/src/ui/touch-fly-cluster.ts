// The fly-mode cluster: a row under the right thumb's resting spot. The left thumb keeps the floating stick and the right thumb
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
  element.className = 'bell-touch-fly';
  element.style.display = 'none';

  const bindings: HoldBinding[] = [];
  const flyHoldButton = (
    label: string,
    onChange: ((down: boolean) => void) | undefined,
    wide: boolean,
  ): HTMLButtonElement | null => {
    if (!onChange) return null;
    const el = createTouchButton(label, () => undefined);
    el.onclick = null;
    el.setAttribute('aria-pressed', 'false');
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
