// Persistent sound settings (volume, mute) and the URL switches `?audio=0` / `?hud=0`.
// Storage may be missing or throw (private mode, tests): everything then falls back to defaults.

export const VOLUME_KEY = 'bell-audio-volume';
export const MUTED_KEY = 'bell-audio-muted';
export const DEFAULT_VOLUME = 0.8;

export interface AudioSettings {
  /** master volume 0..1 */
  volume: number;
  muted: boolean;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function clampVolume(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_VOLUME;
}

/** False when the URL carries `audio=0`. */
export function audioEnabledByUrl(search: string): boolean {
  return new URLSearchParams(search).get('audio') !== '0';
}

/** False when the URL carries `hud=0` (hides the sound controls, not the sound). */
export function audioControlsShown(search: string): boolean {
  return new URLSearchParams(search).get('hud') !== '0';
}

/** Saved settings; `?audio=0` forces mute for this visit without touching the saved choice. */
export function loadSettings(storage: StorageLike | null, search: string): AudioSettings {
  let volume = DEFAULT_VOLUME;
  let muted = false;
  try {
    const savedVolume = storage?.getItem(VOLUME_KEY);
    if (savedVolume !== null && savedVolume !== undefined && savedVolume !== '') {
      const parsed = Number(savedVolume);
      if (Number.isFinite(parsed)) volume = clampVolume(parsed);
    }
    muted = storage?.getItem(MUTED_KEY) === '1';
  } catch {
    // storage unavailable: defaults
  }
  if (!audioEnabledByUrl(search)) muted = true;
  return { volume, muted };
}

export function saveSettings(storage: StorageLike | null, settings: AudioSettings): void {
  try {
    storage?.setItem(VOLUME_KEY, String(settings.volume));
    storage?.setItem(MUTED_KEY, settings.muted ? '1' : '0');
  } catch {
    // not remembered
  }
}
