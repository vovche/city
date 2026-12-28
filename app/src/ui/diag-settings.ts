// Player-facing diagnostics switches, persisted as one `bell.diag` JSON blob.
// URL `?fps=1` forces the FPS readout on for this visit without touching the saved choice.

export const DIAG_KEY = 'bell.diag';

export type DiagKey = 'fps' | 'speed' | 'engine' | 'extended' | 'graphs' | 'webgpu' | 'locate';

export interface DiagSettings {
  fps: boolean;
  speed: boolean;
  engine: boolean;
  extended: boolean;
  graphs: boolean;
  /** Experimental: ask for WebGPU on the next start (see render/gpu-backend.ts). */
  webgpu: boolean;
  /** Screenshot locator: camera pose and picked target under the probe point (diag-locate.ts). */
  locate: boolean;
}

export const DEFAULT_DIAG: DiagSettings = {
  fps: false,
  speed: true,
  engine: false,
  extended: false,
  graphs: false,
  webgpu: false,
  locate: false,
};

export const DIAG_ORDER: readonly DiagKey[] = [
  'fps',
  'speed',
  'engine',
  'extended',
  'graphs',
  'webgpu',
  'locate',
];

export const DIAG_LABELS: Record<DiagKey, string> = {
  fps: 'Кадри/с',
  speed: 'Швидкість',
  engine: 'Рушій (WebGL/WebGPU)',
  extended: 'Розширена діагностика',
  graphs: 'Графік кадрів',
  webgpu: 'Спробувати WebGPU (експеримент, перезапуск)',
  locate: 'Мітка кадру (для скарг)',
};

export type DiagStorage = Pick<Storage, 'getItem' | 'setItem'> | null;

function parseBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Saved switches plus URL/frozen overrides; malformed JSON or missing storage gives defaults. */
export function loadDiagSettings(storage: DiagStorage, search = '', frozen = false): DiagSettings {
  let saved: Partial<DiagSettings> = {};
  try {
    const raw = storage?.getItem(DIAG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        saved = parsed as Partial<DiagSettings>;
      }
    }
  } catch {
    // Private mode or corrupt JSON: defaults.
  }
  const settings: DiagSettings = {
    fps: parseBoolean(saved.fps, DEFAULT_DIAG.fps),
    speed: parseBoolean(saved.speed, DEFAULT_DIAG.speed),
    engine: parseBoolean(saved.engine, DEFAULT_DIAG.engine),
    extended: parseBoolean(saved.extended, DEFAULT_DIAG.extended),
    graphs: parseBoolean(saved.graphs, DEFAULT_DIAG.graphs),
    webgpu: parseBoolean(saved.webgpu, DEFAULT_DIAG.webgpu),
    locate: parseBoolean(saved.locate, DEFAULT_DIAG.locate),
  };
  if (new URLSearchParams(search).get('fps') === '1') settings.fps = true;
  // Frozen captures never show the FPS counter, even when a URL or storage asked for it.
  if (frozen) settings.fps = false;
  return settings;
}

export function saveDiagSettings(storage: DiagStorage, settings: DiagSettings): void {
  try {
    storage?.setItem(DIAG_KEY, JSON.stringify(settings));
  } catch {
    // Not remembered; the session still uses the in-memory values.
  }
}

/** A link overrides the switch only until the player changes it. Carry the new choice
 * in the address only when the browser did not save it. */
export function webGpuRestartUrl(href: string, enabled: boolean, storage: DiagStorage): URL {
  const url = new URL(href);
  if (loadDiagSettings(storage).webgpu === enabled) url.searchParams.delete('webgpu');
  else url.searchParams.set('webgpu', enabled ? '1' : '0');
  return url;
}

export function anyDiagEnabled(settings: DiagSettings): boolean {
  return settings.fps || settings.engine || settings.extended || settings.graphs || settings.locate;
}
