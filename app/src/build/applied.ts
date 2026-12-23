// A package may already contain the full overlay. Keep that immutable baseline distinct
// from the current session. The blueprint compares canonical records, never raw bytes.
import { applyEdit, type Quad } from './geometry';
import {
  EMPTY_SESSION,
  normalise,
  parseEdits,
  type BuildingEdit,
  type EditSession,
} from './session';

export async function readApplied(
  driveUrl: string,
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<EditSession> {
  const url = driveUrl.replace(/[^/?#]+(?=[?#]|$)/, 'edits.applied.json');
  const response = await request(url, { cache: 'no-cache' });
  if (response.status === 404) return EMPTY_SESSION;
  if (!response.ok) throw Error('edits.applied.json · HTTP ' + response.status);
  const text = await response.text();
  // A missing optional file on a Vite history fallback returns the HTML entry.
  if (
    response.headers.get('content-type')?.includes('text/html') &&
    /^\s*<!doctype html/i.test(text)
  )
    return EMPTY_SESSION;
  // The package is authoritative. A tolerant v1 import could silently omit a
  // baked object and turn it into an accidental deletion on the next save.
  const parsed = parseEdits(text, true);
  if (!parsed) throw Error('Некоректний файл edits.applied.json');
  return parsed.session;
}

export interface SessionDiff {
  changed: EditSession;
  removed: EditSession;
}

function changes<T extends { id: string }>(now: readonly T[] = [], then: readonly T[] = []): T[] {
  const original = new Map(then.map(item => [item.id, JSON.stringify(item)]));
  return now.filter(item => original.get(item.id) !== JSON.stringify(item));
}

function subtract(a: EditSession, b: EditSession): EditSession {
  return {
    buildings: changes(a.buildings, b.buildings),
    added: changes(a.added, b.added),
    trees: changes(a.trees, b.trees),
    fences: changes(a.fences, b.fences),
    treeAreas: changes(a.treeAreas, b.treeAreas),
    roads: changes(a.roads, b.roads),
    zones: changes(a.zones, b.zones),
  };
}

export function sessionDiff(current: EditSession, baseline: EditSession): SessionDiff {
  const a = normalise(current),
    b = normalise(baseline);
  const changed = subtract(a, b);
  // Only missing records count as deletions. Replacements are drawn once at the new location.
  const removed = subtract(b, a);
  for (const key of [
    'buildings',
    'added',
    'trees',
    'fences',
    'treeAreas',
    'roads',
    'zones',
  ] as const) {
    const ids = new Set((changed[key] ?? []).map(row => row.id));
    const rows = removed[key]!;
    for (let i = rows.length - 1; i >= 0; i--) if (ids.has(rows[i]!.id)) rows.splice(i, 1);
  }
  return { changed, removed };
}

/** The package outlines already have the baked transform. Recover the local reference
 * rectangle before applying the editable offsets, so reopening does not move it twice. */
export function originalQuad(baked: Quad, edit: BuildingEdit | undefined): Quad {
  if (!edit || edit.remove) return baked;
  const dx = edit.dx ?? 0,
    dz = edit.dz ?? 0,
    yaw = edit.yaw ?? 0;
  return applyEdit(baked, {
    dx: -dx,
    dz: -dz,
    yaw: -yaw,
    length: 1 / (edit.length ?? 1),
    width: 1 / (edit.width ?? 1),
  });
}
