// What a stored clip is worth to this build and this map (app/docs/replays.md).
import { FORMAT, OLDEST_FORMAT, type ClipMeta, type PathPoint } from './types';

/**
 * ok: same map. changed: the map was rebuilt, the way still fits. unchecked: rebuilt and not
 * verified yet. lost: the way no longer fits. newer: a later release wrote it. old: too old.
 */
export type ClipStatus = 'ok' | 'changed' | 'unchecked' | 'lost' | 'newer' | 'old';

export const playable = (status: ClipStatus): boolean => status === 'ok' || status === 'changed';

export function statusOf(meta: ClipMeta, map: string): ClipStatus {
  if (meta.format > FORMAT) return 'newer';
  if (meta.format < OLDEST_FORMAT) return 'old';
  if (!map || !meta.map || meta.map === map) return 'ok';
  if (meta.checked?.map !== map) return 'unchecked';
  return meta.checked.fits ? 'changed' : 'lost';
}

export interface MapProbe {
  groundAt(x: number, z: number): number;
  /** A building stands there now. */
  inBuilding(x: number, z: number): boolean;
}

/** How far the ground may have moved under a recorded point, m. */
const GROUND_SLACK_M = 1.5;

/** Whether the recorded way still lies on the ground and outside buildings. */
export function fitsMap(path: readonly PathPoint[], map: MapProbe): boolean {
  return path.every(
    ([x, z, ground]) =>
      Math.abs(map.groundAt(x, z) - ground) <= GROUND_SLACK_M && !map.inBuilding(x, z),
  );
}

export interface Sweep {
  /** Clips that are of no use and that nobody asked to keep. */
  drop: string[];
  /** Clips whose check against this map is new and has to be stored. */
  update: ClipMeta[];
}

/**
 * Run once the map is known. Starred clips are never removed here, nor are those of a newer
 * release: a rollback must not destroy them.
 */
export function sweep(metas: readonly ClipMeta[], map: string, probe: MapProbe | null): Sweep {
  const drop: string[] = [];
  const update: ClipMeta[] = [];
  for (const meta of metas) {
    let next = meta;
    let status = statusOf(next, map);
    if (status === 'unchecked' && probe) {
      next = { ...meta, checked: { map, fits: fitsMap(meta.path, probe) } };
      status = statusOf(next, map);
    }
    if ((status === 'lost' || status === 'old') && !meta.starred) drop.push(meta.id);
    else if (next !== meta) update.push(next);
  }
  return { drop, update };
}
