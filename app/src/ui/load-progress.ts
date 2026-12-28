// What the loading screen says: a real percentage and one plain line (children play this).
// Pure model, no DOM: the overlay renders it, tests drive it directly.

export type LoadStage = 'world' | 'city';

export interface LoadView {
  /** 0..100, whole number, never goes down */
  percent: number;
}

/** Offer a way out after a long pause, but let a slow connection finish. */
export const SLOW_LOAD_MS = 30_000;

export const LOADING_TEXT = 'Будуємо місто…';
export const RESTORING_TEXT = 'Відновлюємо гру…';

/** Share of the bar each stage owns, [from, to] in percent. */
const RANGE: Record<LoadStage, [number, number]> = { world: [0, 65], city: [65, 100] };

const ORDER: LoadStage[] = ['world', 'city'];

export interface LoadModel {
  /** Reports real progress inside a stage (fraction 0..1). Earlier stages and smaller values are ignored. */
  set(stage: LoadStage, fraction: number): void;
  view(): LoadView;
}

export function createLoadModel(): LoadModel {
  let stage: LoadStage = 'world';
  let fraction = 0;
  const percentNow = (): number => {
    const range = RANGE[stage];
    return Math.round(range[0] + (range[1] - range[0]) * fraction);
  };
  return {
    set(next, value) {
      const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
      const delta = ORDER.indexOf(next) - ORDER.indexOf(stage);
      if (delta < 0) return;
      if (delta === 0) fraction = Math.max(fraction, clamped);
      else {
        stage = next;
        fraction = clamped;
      }
    },
    view: () => ({ percent: percentNow() }),
  };
}

/** Shown when loading fails: no codes or file names, just what to do. */
export const LOAD_FAILED_TEXT =
  'Не вдалося завантажити місто. Перевірте інтернет і спробуйте ще раз.';
export const GRAPHICS_FAILED_TEXT =
  'Не вдалося запустити WebGL. Увімкніть апаратне прискорення в браузері й перезапустіть його або спробуйте інший браузер.';
export const WEBGPU_RETRY_TEXT =
  'Не вдалося запустити графіку. Натисніть «Повторити», щоб спробувати WebGL без WebGPU.';
export const RETRY_LOAD_TEXT = 'Повторити';
