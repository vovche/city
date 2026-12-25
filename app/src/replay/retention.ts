// How many clips are kept and which go first: the oldest that nobody has starred.
import type { ClipMeta } from './types';

export const MAX_CLIPS = 30;
export const MAX_BYTES = 20 * 1024 * 1024;
/** Starred clips are never evicted, so there is a limit to them too. */
export const MAX_STARRED = 20;
/** Share of the site's storage quota replays may take where the browser tells it. */
const QUOTA_SHARE = 0.2;

export const budgetOf = (quota: number | undefined): number =>
  quota ? Math.min(MAX_BYTES, Math.floor(quota * QUOTA_SHARE)) : MAX_BYTES;

export interface Room {
  /** False: the new clip does not fit beside the starred ones; nothing is evicted then. */
  fits: boolean;
  evict: string[];
}

export function makeRoom(
  metas: readonly ClipMeta[],
  size: number,
  budget = MAX_BYTES,
  most = MAX_CLIPS,
): Room {
  let count = metas.length;
  let bytes = metas.reduce((sum, meta) => sum + meta.size, 0);
  const evict: string[] = [];
  const old = metas.filter(meta => !meta.starred).sort((a, b) => a.created - b.created);
  while (count + 1 > most || bytes + size > budget) {
    const next = old.shift();
    if (!next) return { fits: false, evict: [] };
    evict.push(next.id);
    count--;
    bytes -= next.size;
  }
  return { fits: true, evict };
}

export const mayStar = (metas: readonly ClipMeta[]): boolean =>
  metas.filter(meta => meta.starred).length < MAX_STARRED;
