// Numbers of the build ribbon: pure functions of the package and the session (no DOM).
import type { Pt } from './geometry';
import type { EditSession } from './session';

export interface BuildStats {
  /** standing buildings: the package's, minus the removed ones, plus the added ones */
  buildings: number;
  /** total length of the drive.json road polylines, kilometres */
  roadsKm: number;
  /** objects the session holds (edited and removed buildings, added buildings, fences, trees) */
  changes: number;
}

/** Length of a polyline, metres. */
export function polylineLengthM(pts: readonly Pt[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++)
    total += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return total;
}

/** Sum of the polyline lengths, kilometres. */
export function roadsLengthKm(roads: readonly { pts: readonly Pt[] }[]): number {
  return roads.reduce((sum, road) => sum + polylineLengthM(road.pts), 0) / 1000;
}

/**
 * @param baseBuildings buildings of the package that can be edited (rows with an id)
 * @param roadsKm precomputed length of the effective road network
 */
export function computeStats(
  baseBuildings: number,
  session: EditSession,
  roadsKm: number,
): BuildStats {
  const removed = session.buildings.filter(b => b.remove === true).length;
  return {
    buildings: baseBuildings - removed + session.added.length,
    roadsKm,
    changes:
      session.buildings.length +
      session.added.length +
      session.fences.length +
      session.trees.length +
      (session.treeAreas?.length ?? 0) +
      (session.roads?.length ?? 0) +
      (session.zones?.length ?? 0),
  };
}

/** "Будинків 11 391" style number: thin grouping, no decimals. */
export function formatCount(value: number): string {
  return Math.round(value).toLocaleString('uk-UA');
}

/** "214,3" kilometres with one decimal. */
export function formatKm(value: number): string {
  return value.toLocaleString('uk-UA', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
