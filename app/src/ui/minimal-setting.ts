// The minimal HUD choice: `?minimal=`, then the saved one, then minimal on phones.
export const MINIMAL_KEY = 'bell-minimal';

/** Resolves whether minimal HUD mode should be active. */
export function resolveMinimalSetting(
  urlParam: boolean | null,
  stored: boolean | null,
  isMobile: boolean,
): boolean {
  if (urlParam !== null) return urlParam;
  if (stored !== null) return stored;
  return isMobile;
}

export function readMinimalPreference(storage?: Storage | null): boolean | null {
  try {
    // A browser can refuse access to the storage object itself.
    if (storage === undefined) storage = globalThis.localStorage;
    const value = storage?.getItem(MINIMAL_KEY);
    return value === null || value === undefined ? null : value === '1';
  } catch {
    return null;
  }
}

export function writeMinimalPreference(value: boolean, storage?: Storage | null): void {
  try {
    if (storage === undefined) storage = globalThis.localStorage;
    storage?.setItem(MINIMAL_KEY, value ? '1' : '0');
  } catch {
    // Private mode: the choice just is not remembered.
  }
}

export function isMobileOrCoarse(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
      window.innerWidth <= 768
    );
  } catch {
    return false;
  }
}
