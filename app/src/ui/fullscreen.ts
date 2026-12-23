/**
 * Browser fullscreen management.
 * Browsers require a user gesture, so fullscreen is only entered from the explicit
 * "Повний екран" control; the game never switches mode on its own at start.
 */

export function isFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as unknown as {
    fullscreenElement?: Element;
    webkitFullscreenElement?: Element;
  };
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/**
 * Whether this browser can fullscreen the page at all. iPhone Safari has no document-element
 * fullscreen (video only), so callers must say so instead of failing silently: the supported
 * path there is «Поділитися → На головний екран», which runs the page without Safari chrome.
 */
export function isFullscreenSupported(doc: Document | null = null): boolean {
  try {
    const owner = doc ?? (typeof document === 'undefined' ? null : document);
    const root = owner?.documentElement as
      | (HTMLElement & {
          requestFullscreen?: unknown;
          webkitRequestFullscreen?: unknown;
        })
      | undefined;
    return (
      typeof root?.requestFullscreen === 'function' ||
      typeof root?.webkitRequestFullscreen === 'function'
    );
  } catch {
    return false;
  }
}

export async function requestFullscreen(
  target: HTMLElement = document.documentElement,
): Promise<boolean> {
  try {
    if (typeof target.requestFullscreen === 'function') {
      await target.requestFullscreen();
      return true;
    }
    const webkitTarget = target as unknown as {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (typeof webkitTarget.webkitRequestFullscreen === 'function') {
      await webkitTarget.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // Silently ignore if blocked by permissions or gesture policy
  }
  return false;
}

export async function exitFullscreen(): Promise<boolean> {
  try {
    if (typeof document.exitFullscreen === 'function') {
      await document.exitFullscreen();
      return true;
    }
    const webkitDoc = document as unknown as {
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (typeof webkitDoc.webkitExitFullscreen === 'function') {
      await webkitDoc.webkitExitFullscreen();
      return true;
    }
  } catch {
    // Silently ignore
  }
  return false;
}

export async function toggleFullscreen(target?: HTMLElement): Promise<boolean> {
  if (isFullscreen()) {
    await exitFullscreen();
    return false;
  }
  return requestFullscreen(target);
}
