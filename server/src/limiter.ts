// Counts how often somebody does something: at most `most` times in `window` ms. Pure.
const MOST_KNOWN = 1000;

export interface Limiter<Key> {
  allow(key: Key, now: number): boolean;
}

export function createLimiter<Key>(most: number, window: number): Limiter<Key> {
  const known = new Map<Key, { from: number; count: number }>();
  return {
    allow(key, now) {
      const entry = known.get(key);
      if (entry && now - entry.from < window) return ++entry.count <= most;
      // Again to the end: the first ones of the map are the longest unheard.
      known.delete(key);
      known.set(key, { from: now, count: 1 });
      if (known.size > MOST_KNOWN) known.delete(known.keys().next().value as Key);
      return most > 0;
    },
  };
}
