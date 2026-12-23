// Anti-gesture guards for touch play: while the on-screen pad is up, a long-press must not
// raise the context menu/callout and an iOS pinch must not zoom the page over the game.
// Text entry (chat/settings fields) keeps its own long-press behaviour: the guards stand
// down there.

/** Duck-typed editable check so unit-test events and real DOM events share one rule. */
export function isTextInputTarget(target: unknown): boolean {
  if (typeof target !== 'object' || target === null) return false;
  const candidate = target as { tagName?: unknown; isContentEditable?: unknown };
  if (candidate.isContentEditable === true) return true;
  return (
    typeof candidate.tagName === 'string' &&
    /^(INPUT|TEXTAREA|SELECT)$/.test(candidate.tagName.toUpperCase())
  );
}

/** A contextmenu/long-press is suppressed only while the pad is on screen and not over text. */
export function shouldSuppressContextMenu(padActive: boolean, target: unknown): boolean {
  return padActive && !isTextInputTarget(target);
}

interface GuardTarget {
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
}

/**
 * Installs the guards on a document-like target; isActive() is read per event so hiding the
 * pad (settings, touch=off) releases the page immediately. Returns the uninstall function.
 */
export function installTouchGestureGuards(
  target: GuardTarget,
  isActive: () => boolean,
): () => void {
  const onContextMenu = (event: Event): void => {
    if (shouldSuppressContextMenu(isActive(), event.target)) event.preventDefault();
  };
  // iOS Safari partially ignores user-scalable=no and touch-action for pinch zoom; the
  // non-standard gesture events are the only hook it still honours.
  const onGesture = (event: Event): void => {
    if (isActive()) event.preventDefault();
  };
  target.addEventListener('contextmenu', onContextMenu);
  target.addEventListener('gesturestart', onGesture);
  target.addEventListener('gesturechange', onGesture);
  return () => {
    target.removeEventListener('contextmenu', onContextMenu);
    target.removeEventListener('gesturestart', onGesture);
    target.removeEventListener('gesturechange', onGesture);
  };
}
