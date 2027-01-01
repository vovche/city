// Deck and ramp heights shared by the player, pedestrians, buses and traffic.
// The immutable rows of a loaded drive.json identify the map.
import { TOWN } from '../app/town';

interface BridgeSpan {
  halfWidth: number;
  /** Flat [x, z, h, …] deck/ramp profile. */
  xs: number[];
  zs: number[];
  hs: number[];
  /** Ground the deck can cover: most queries are nowhere near a bridge. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** A deck counts as under the car this far beyond its nominal half width, m. */
const DECK_MARGIN_M = 0.6;
const CELL_M = 64;
/** A deck this far above whoever asks is a roof over the way, not the way itself, m. */
export const OVERHEAD_M = TOWN.overheadM ?? 4;
/** Long spans take a separate path so a bad map cannot allocate an unbounded grid. */
const MAX_SPAN_CELLS = 128;
const profiles = new WeakMap<readonly unknown[], BridgeProfile>();
const noDeck = { heightAt: () => null };

export interface BridgeProfile {
  /**
   * Highest deck height under (x, z), or null on open ground. `from`, the height of who asks,
   * leaves out the decks that pass overhead.
   */
  heightAt(x: number, z: number, from?: number): number | null;
}

/**
 * Reads `bridges` rows `[halfWidth, x, z, h, …]` (older packages nested the profile as row[1]).
 * Malformed rows and non-finite values are skipped.
 */
export function readBridges(value: unknown): BridgeProfile {
  if (!Array.isArray(value) || !value.length) return noDeck;
  const known = profiles.get(value);
  if (known) return known;
  const columns = new Map<number, Map<number, BridgeSpan[]>>();
  const long: BridgeSpan[] = [];

  for (const row of value) {
    if (!Array.isArray(row) || typeof row[0] !== 'number' || !Number.isFinite(row[0]) || row[0] < 0)
      continue;
    const nested: unknown = row[1];
    const flat: unknown[] = Array.isArray(nested) ? nested : row;
    const start = Array.isArray(nested) ? 0 : 1;
    const span: BridgeSpan = {
      halfWidth: row[0],
      xs: [],
      zs: [],
      hs: [],
      minX: Infinity,
      maxX: -Infinity,
      minZ: Infinity,
      maxZ: -Infinity,
    };
    const reach = span.halfWidth + DECK_MARGIN_M;
    for (let i = start; i + 2 < flat.length; i += 3) {
      const x = flat[i];
      const z = flat[i + 1];
      const h = flat[i + 2];
      if (typeof x !== 'number' || typeof z !== 'number' || typeof h !== 'number') continue;
      if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(h)) continue;
      span.xs.push(x);
      span.zs.push(z);
      span.hs.push(h);
      span.minX = Math.min(span.minX, x - reach);
      span.maxX = Math.max(span.maxX, x + reach);
      span.minZ = Math.min(span.minZ, z - reach);
      span.maxZ = Math.max(span.maxZ, z + reach);
    }
    if (span.xs.length < 2) continue;
    const left = Math.floor(span.minX / CELL_M),
      right = Math.floor(span.maxX / CELL_M);
    const top = Math.floor(span.minZ / CELL_M),
      bottom = Math.floor(span.maxZ / CELL_M);
    if (
      ![left, right, top, bottom].every(Number.isSafeInteger) ||
      (right - left + 1) * (bottom - top + 1) > MAX_SPAN_CELLS
    ) {
      long.push(span);
      continue;
    }
    for (let x = left; x <= right; x++) {
      let column = columns.get(x);
      if (!column) columns.set(x, (column = new Map()));
      for (let z = top; z <= bottom; z++) {
        let cell = column.get(z);
        if (!cell) column.set(z, (cell = []));
        cell.push(span);
      }
    }
  }
  const profile: BridgeProfile = {
    heightAt(x, z, from = Infinity) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
      const local = columns.get(Math.floor(x / CELL_M))?.get(Math.floor(z / CELL_M));
      const best = local ? highestDeck(local, x, z, null, from + OVERHEAD_M) : null;
      return long.length ? highestDeck(long, x, z, best, from + OVERHEAD_M) : best;
    },
  };
  profiles.set(value, profile);
  return profile;
}

function highestDeck(
  spans: readonly BridgeSpan[],
  x: number,
  z: number,
  best: number | null,
  limit: number,
) {
  for (const span of spans) {
    if (x < span.minX || x > span.maxX || z < span.minZ || z > span.maxZ) continue;
    // Use the nearest segment within each ribbon. Only distinct decks compete by height.
    let nearest = (span.halfWidth + DECK_MARGIN_M) ** 2;
    let height: number | null = null;
    for (let i = 1; i < span.xs.length; i++) {
      const ax = span.xs[i - 1]!;
      const az = span.zs[i - 1]!;
      const ex = span.xs[i]! - ax;
      const ez = span.zs[i]! - az;
      const lengthSq = ex * ex + ez * ez;
      if (lengthSq < 1e-6) continue;
      const along = ((x - ax) * ex + (z - az) * ez) / lengthSq;
      const t = Math.min(Math.max(along, 0), 1);
      const distanceSq = (x - (ax + ex * t)) ** 2 + (z - (az + ez * t)) ** 2;
      if (distanceSq > nearest) continue;
      nearest = distanceSq;
      // A ribbon has flat landings, not a semicircle extending into the next street.
      const outside = (i === 1 && along < 0) || (i === span.xs.length - 1 && along > 1);
      height = outside ? null : span.hs[i - 1]! + (span.hs[i]! - span.hs[i - 1]!) * t;
    }
    if (height !== null && height <= limit && (best === null || height > best)) best = height;
  }
  return best;
}
