// Leaves the page and comes back to the same place, see `resume.ts`.
import { findSafeLandingSpot } from '../drive/city-places';
import type { Quality } from '../render/quality-levels';
import type { Overlay } from '../ui/overlay';
import { GRAPHICS_FAILED_TEXT, LOAD_FAILED_TEXT, WEBGPU_RETRY_TEXT } from '../ui/load-progress';
import { refusePages } from './page-support';
import { roofIsOpen } from './roof';
import { keepResume, mayRestart, type PageStorage, type Resume } from './resume';
import type { Session } from './session';

/** The GPU usually comes back within a second or two; then the page starts again anyway, ms. */
const LOST_WAIT_MS = 3000;
const LOST = 'відеокарта зникла';
/** A start after such a loss that ends this soon in the next one: the town is too much here, ms. */
const TOO_MUCH_MS = 120_000;
/** A phone may tell of a loss in the background only after the player came back, ms. */
const BACK_MS = 5000;
const MOST_LETTERS = 160;

export function tabStorage(): PageStorage {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** A failed context may already own the canvas. Retry on a fresh page with WebGL. */
export function showGraphicsError(
  overlay: Pick<Overlay, 'showError'>,
  triedWebGpu: boolean,
  page: Pick<Location, 'href' | 'assign' | 'replace' | 'reload'> = location,
): void {
  const retry = (): void => {
    if (!triedWebGpu) return page.reload();
    const url = new URL(page.href);
    url.searchParams.set('webgpu', '0');
    page.replace(url.href);
  };
  overlay.showError(triedWebGpu ? WEBGPU_RETRY_TEXT : GRAPHICS_FAILED_TEXT, retry, () =>
    page.assign('/'),
  );
}

/** Where the player is now. */
export function placeOf(
  s: Session,
): Pick<Resume, 'kind' | 'x' | 'z' | 'yaw' | 'pose' | 'car' | 'heat'> | null {
  const heat = s.law?.state().heat;
  if (s.driveActive && s.drive) {
    const { x, z, yaw } = s.drive.pose();
    const driven = s.drivenCar;
    const car = driven?.model
      ? {
          model: driven.model,
          key: driven.key,
          paint: driven.paint,
          source: driven.source,
          camera: s.drive.chase.snapshot(),
          ...(roofIsOpen(s) && { roof: 1 as const }),
        }
      : undefined;
    return { kind: 'car', x, z, yaw, pose: null, car, heat };
  }
  if (s.startingInCar) return s.resume;
  if (!s.walk) {
    const pose = s.free.get();
    return { kind: 'air', x: pose.x, z: pose.z, yaw: pose.yaw, pose, heat };
  }
  let walker = s.site ? s.site.streetPose() : s.walker?.get();
  // A roof is not kept: the helicopter would not be there. The street beside the house instead.
  if (walker && s.walker?.aloft())
    walker = { ...walker, ...findSafeLandingSpot(walker.x, walker.z, s.collision, 1, walker.yaw) };
  return walker
    ? { kind: 'foot', x: walker.x, z: walker.z, yaw: walker.yaw, pose: null, heat }
    : null;
}

export interface RestartOptions {
  quality?: Quality;
}

export interface Restart {
  /** Starts the page again; an error screen when that has not helped a few times. */
  now(reason: string, options?: RestartOptions): void;
  /** The same with the classic renderer. */
  classic(reason: string): void;
}

export function createRestart(
  s: Session,
  overlay: Overlay,
  storage: PageStorage = tabStorage(),
): Restart {
  let leaving = false;
  function now(reason: string, { quality }: RestartOptions = {}): void {
    if (leaving) return;
    leaving = true;
    console.warn(`Гра починається знову: ${reason}`);
    const place = placeOf(s) ?? s.resume;
    if (place)
      keepResume(storage, {
        ...place,
        at: Date.now(),
        reason,
        quality: quality ?? s.resume?.quality ?? null,
      });
    // A choice of the player is no failure and is not counted.
    if (quality || mayRestart(storage)) location.reload();
    else if (s.contextLost) showGraphicsError(overlay, false);
    else overlay.showError(LOAD_FAILED_TEXT, () => location.reload());
  }
  return {
    now,
    classic(reason) {
      // A shader log has pages of lines; the first one names the shader.
      const short = reason.split('\n', 1)[0]!.slice(0, MOST_LETTERS);
      if (short !== reason) console.warn(reason);
      refusePages(storage, short);
      now(short);
    },
  };
}

/**
 * The browser takes the GPU from a page in the background or after a driver fault. Everything the
 * town had there is gone, so the page starts again at the same place as soon as somebody looks.
 * A device that loses it twice in a row in front of the player goes on with the classic town.
 */
export function followLostContext(s: Session, overlay: Overlay, restart: Restart): void {
  const { canvas } = s;
  let backAt = 0;
  const asleep = (): void => {
    if (!document.hidden) backAt = Date.now();
    const place = document.hidden ? placeOf(s) : null;
    if (place)
      keepResume(tabStorage(), {
        ...place,
        at: Date.now(),
        reason: 'вкладка спала',
        quality: s.quality?.get() ?? null,
        asleep: true,
      });
  };
  document.addEventListener('visibilitychange', asleep);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inSight = false;
  const again = (): void => {
    if (document.hidden) document.addEventListener('visibilitychange', again, { once: true });
    else if (!inSight) restart.now(`${LOST} у фоні`);
    else if (s.pace && s.resume?.reason === LOST && Date.now() - s.resume.at < TOO_MUCH_MS)
      restart.classic(`${LOST} двічі`);
    else restart.now(LOST);
  };
  const lost = (event: Event): void => {
    event.preventDefault();
    inSight = !document.hidden && Date.now() - backAt > BACK_MS;
    // Before Babylon hears of it: it would build its own half of the town anew for nothing.
    event.stopImmediatePropagation();
    s.graphicsLost.abort();
    s.engine.stopRenderLoop();
    overlay.showRestoring();
    timer ??= setTimeout(again, LOST_WAIT_MS);
  };
  const restored = (event: Event): void => {
    event.stopImmediatePropagation();
    if (timer) clearTimeout(timer);
    again();
  };
  canvas.addEventListener('webglcontextlost', lost, { capture: true });
  canvas.addEventListener('webglcontextrestored', restored, { capture: true });
  s.onDispose(() => {
    document.removeEventListener('visibilitychange', asleep);
    document.removeEventListener('visibilitychange', again);
    if (timer) clearTimeout(timer);
    canvas.removeEventListener('webglcontextlost', lost, { capture: true });
    canvas.removeEventListener('webglcontextrestored', restored, { capture: true });
  });
}
