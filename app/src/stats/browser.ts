// The statistics in a real browser: what the page knows about itself. Without the engine, because the
// start screen uses it too.
import { BUILD_LABEL } from '../ui/build-info';
import { loadPreferences } from '../ui/preferences';
import { STATS_URL } from './address';
import type { About, StatsPage } from './packet';
import { countsAsPlay, reportOpen, tabName, type StatsOptions } from './stats';

function storageOf(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return globalThis[kind] ?? null;
  } catch {
    return null;
  }
}

export type PageStats = Omit<StatsOptions, 'about'> & Pick<About, 'build' | 'device'>;

/** What both the opening and the game need; null where nothing may be counted. */
export function pageStats(): PageStats | null {
  if (!STATS_URL || !countsAsPlay(location, navigator.webdriver)) return null;
  const storage = storageOf('localStorage');
  return {
    url: STATS_URL,
    storage,
    tab: tabName(storageOf('sessionStorage')),
    on: loadPreferences(storage).stats,
    build: BUILD_LABEL,
    device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'desk',
  };
}

/** Pressed by the player or done by the game itself (restart.ts): no new visit. */
function reloaded(): boolean {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return entry?.type === 'reload';
}

/** Counts the opened page. */
export function reportPage(page: StatsPage): void {
  const options = pageStats();
  if (!options || reloaded()) return;
  const { build, device } = options;
  const quality = loadPreferences(options.storage as Storage | null).quality ?? 'auto';
  reportOpen(page, {
    ...options,
    about: () => ({ build, device, map: '', quality }),
    referrer: document.referrer,
    host: location.hostname,
  });
}
