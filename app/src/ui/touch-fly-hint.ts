// The one-time first-flight hint: shown on entering touch flight until the player touches it,
// hidden (but not marked seen) when leaving fly mode. Geometry is in ui.css
// (.bell-touch-fly-hint) — portrait lift vs short-landscape pinning cannot live inline.

const FLY_HINT_KEY = 'bell-fly-hint-seen';

/** One-line explanation shown once, on the first touch flight (dismissed by touching it). */
export const FLY_TOUCH_HINT_TEXT =
  'Політ на телефоні: лівий палець — джойстик (вперед, назад, вбік), свайп правою частиною екрана — огляд. ' +
  'Тримай «Вгору» або «Вниз», щоб міняти висоту, а «Прискорення» — летіти швидше. Торкнися підказки, щоб закрити.';

export interface TouchFlyHint {
  readonly element: HTMLDivElement;
  /** Reflect fly mode: show on first entry, hide on exit without marking seen. */
  setFlyMode(fly: boolean): void;
  dispose(): void;
}

export function createTouchFlyHint(): TouchFlyHint {
  const element = document.createElement('div');
  element.className = 'bell-touch-fly-hint';
  element.setAttribute('role', 'status');
  element.textContent = FLY_TOUCH_HINT_TEXT;
  element.style.display = 'none';

  const seen = (): boolean => {
    try {
      return localStorage.getItem(FLY_HINT_KEY) === '1';
    } catch {
      // Private mode: the tip just shows again next entry, like the help card.
      return false;
    }
  };
  const dismiss = (): void => {
    element.style.display = 'none';
    try {
      localStorage.setItem(FLY_HINT_KEY, '1');
    } catch {
      // Not remembered: the tip shows again on the next flight.
    }
  };
  // Dismiss on click, not pointerdown: hiding the card on the way down re-targets the tap's
  // click to the canvas underneath, whose click handler would request pointer lock mid-flight.
  element.addEventListener('click', dismiss);

  return {
    element,
    setFlyMode(fly) {
      element.style.display = fly && !seen() ? 'block' : 'none';
    },
    dispose() {
      element.removeEventListener('click', dismiss);
      element.remove();
    },
  };
}
