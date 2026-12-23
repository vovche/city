// Held pad controls (sprint/nitro, fly up/down/boost): one ownership rule for every hold.
// The pointer that pressed first owns it, any other finger's release leaves it alone, and
// pointer capture loss, window blur or a hidden tab all end it.

export interface HoldBinding {
  end(): void;
  dispose(): void;
}

export function bindHold(
  el: HTMLButtonElement,
  onChange: (down: boolean) => void,
  paint: (down: boolean) => void,
): HoldBinding {
  let heldBy: number | null = null;
  const endHold = (): void => {
    if (heldBy === null) return;
    const id = heldBy;
    heldBy = null;
    try {
      if (el.hasPointerCapture?.(id)) el.releasePointerCapture(id);
    } catch {
      // Capture is optional: the hold is already over and the window listeners agree.
    }
    paint(false);
    onChange(false);
  };
  const startHold = (e: PointerEvent): void => {
    // A second finger on the same control does not take the hold over.
    if (heldBy !== null) return;
    e.preventDefault();
    heldBy = e.pointerId;
    try {
      el.setPointerCapture?.(e.pointerId);
    } catch {
      // Capture can be unsupported or throw: a finger sliding off is released by the window.
    }
    paint(true);
    onChange(true);
  };
  const releaseHold = (e: PointerEvent): void => {
    if (e.pointerId === heldBy) endHold();
  };
  const dropOnBlur = (): void => endHold();
  const dropWhenHidden = (): void => {
    if (document.hidden) endHold();
  };
  el.addEventListener('pointerdown', startHold);
  el.addEventListener('pointerup', releaseHold);
  el.addEventListener('pointercancel', releaseHold);
  el.addEventListener('lostpointercapture', releaseHold);
  // Without capture the pointerup lands elsewhere; these keep the release reliable in any case.
  addEventListener('pointerup', releaseHold);
  addEventListener('pointercancel', releaseHold);
  addEventListener('blur', dropOnBlur);
  document.addEventListener('visibilitychange', dropWhenHidden);
  return {
    end: endHold,
    dispose() {
      endHold();
      el.removeEventListener('pointerdown', startHold);
      el.removeEventListener('pointerup', releaseHold);
      el.removeEventListener('pointercancel', releaseHold);
      el.removeEventListener('lostpointercapture', releaseHold);
      removeEventListener('pointerup', releaseHold);
      removeEventListener('pointercancel', releaseHold);
      removeEventListener('blur', dropOnBlur);
      document.removeEventListener('visibilitychange', dropWhenHidden);
    },
  };
}
