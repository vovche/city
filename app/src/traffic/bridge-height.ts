// Pure bridge deck lookup for traffic: mirrors the free-drive car, which follows
// `drive.json.bridges` instead of the DEM. Kept apart so the logic is testable without Babylon.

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

export interface BridgeProfile {
  /** Highest deck height under (x, z), or null on open ground. */
  heightAt(x: number, z: number): number | null;
}

/**
 * Reads `bridges` rows `[halfWidth, x, z, h, …]` (older packages nested the profile as row[1]).
 * Malformed rows and non-finite values are skipped.
 */
export function readBridges(value: unknown): BridgeProfile {
  const spans: BridgeSpan[] = [];
  if (Array.isArray(value)) {
    for (const row of value) {
      if (!Array.isArray(row) || typeof row[0] !== 'number' || !Number.isFinite(row[0])) continue;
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
      if (span.xs.length >= 2) spans.push(span);
    }
  }
  return {
    heightAt(x, z) {
      let best: number | null = null;
      for (const span of spans) {
        if (x < span.minX || x > span.maxX || z < span.minZ || z > span.maxZ) continue;
        const limit = span.halfWidth + DECK_MARGIN_M;
        for (let i = 1; i < span.xs.length; i++) {
          const ax = span.xs[i - 1]!;
          const az = span.zs[i - 1]!;
          const ex = span.xs[i]! - ax;
          const ez = span.zs[i]! - az;
          const lengthSq = ex * ex + ez * ez;
          if (lengthSq < 1e-6) continue;
          const t = Math.min(Math.max(((x - ax) * ex + (z - az) * ez) / lengthSq, 0), 1);
          if (Math.hypot(x - (ax + ex * t), z - (az + ez * t)) > limit) continue;
          const h = span.hs[i - 1]! + (span.hs[i]! - span.hs[i - 1]!) * t;
          if (best === null || h > best) best = h;
        }
      }
      return best;
    },
  };
}
