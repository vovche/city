// The mouse lock of the game view. The browser swallows the Escape press that releases the lock,
// so losing it without `releasePointer()` is how the game learns about that press.

/** Alt-Tab drops the lock too; the window loses its focus within this time, ms. */
const FOCUS_SETTLE_MS = 60;

let releasedByGame = false;

export function lockPointer(canvas: HTMLCanvasElement): void {
  // Right after Escape browsers refuse a new lock for about a second: the next click works.
  const request = canvas.requestPointerLock?.() as Promise<void> | undefined;
  request?.catch?.(() => undefined);
}

export function releasePointer(): void {
  if (document.pointerLockElement) releasedByGame = true;
  document.exitPointerLock?.();
}

/** Calls `onEscape` when the player, not the game or another window, took the lock away. */
export function watchPointerEscape(onEscape: () => void): () => void {
  let locked = document.pointerLockElement !== null;
  const change = (): void => {
    const wasLocked = locked;
    const byGame = releasedByGame;
    locked = document.pointerLockElement !== null;
    releasedByGame = false;
    if (!wasLocked || locked || byGame) return;
    setTimeout(() => {
      if (!document.hidden && document.hasFocus() && !document.pointerLockElement) onEscape();
    }, FOCUS_SETTLE_MS);
  };
  document.addEventListener('pointerlockchange', change);
  return () => document.removeEventListener('pointerlockchange', change);
}
