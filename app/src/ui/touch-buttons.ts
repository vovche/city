// The shared round pad button: 56 px target, dark fill that reads over any sky (no live
// backdrop blur — expensive on weak phone GPUs and invisible at this opacity), long-press
// callout/highlight suppressed.

export function createTouchButton(
  label: string,
  action: () => void,
  rightPx: number,
  bottomPx: number,
): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.onclick = action;
  Object.assign(el.style, {
    position: 'absolute',
    right: `${rightPx}px`,
    bottom: `${bottomPx}px`,
    width: '56px',
    height: '56px',
    borderRadius: '50%',
    border: '1.5px solid rgba(255, 255, 255, 0.65)',
    background: 'rgba(24, 37, 61, 0.85)',
    color: 'white',
    fontSize: '13px',
    fontWeight: '600',
    touchAction: 'none',
    pointerEvents: 'auto',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    padding: '4px',
    userSelect: 'none',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
  });
  el.style.setProperty('-webkit-touch-callout', 'none');
  el.style.setProperty('-webkit-tap-highlight-color', 'transparent');
  return el;
}

export function showTouchButton(el: HTMLButtonElement, visible: boolean): void {
  el.hidden = !visible;
  // Each button has an inline flex display, so the browser's [hidden] rule cannot hide it.
  el.style.display = visible ? 'flex' : 'none';
}

/** Held-state paint shared by every hold button: pressed attribute plus a bright edge. */
export function paintHoldButton(el: HTMLButtonElement, down: boolean): void {
  el.setAttribute('aria-pressed', String(down));
  el.style.borderColor = down ? '#8ee6ff' : 'rgba(255, 255, 255, 0.65)';
  el.style.background = down ? 'rgba(18, 68, 92, 0.92)' : 'rgba(24, 37, 61, 0.85)';
}
