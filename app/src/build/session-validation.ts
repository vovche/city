// Validate v2 as one document before replacing anything. Silently dropping a road, zone
// or tree operation from a full overlay would change the next bake.
import { roofSwatch, treeSwatch, wallSwatch } from './palette';
import {
  validPoints,
  validRoad,
  validTreeArea,
  validZones,
  type RoadEdit,
  type TreeArea,
  type ZoneEdit,
  osmId,
  ROAD_FENCES,
} from './plan';
import { polygonProblem } from './polygon';
import type { EditSession, Pt } from './session-data';

type Row = Record<string, unknown>;
const object = (row: unknown): row is Row =>
  row !== null && typeof row === 'object' && !Array.isArray(row);
const fields = (row: Row, keys: string) =>
  Object.keys(row).every(k => keys.split(' ').includes(k) && row[k] !== null);
const optionalNumber = (row: Row, keys: string) =>
  keys.split(' ').every(k => !(k in row) || Number.isFinite(row[k]));
const colours = (row: Row) =>
  (!('wall' in row) || !!wallSwatch(row.wall as string)) &&
  (!('roof' in row) || !!roofSwatch(row.roof as string));

/** JSON.parse has already checked syntax; preserve the two facts it erases: duplicate
 * object keys (including escapes), and the generator's integer-only version/levels. */
export function validJsonKeys(text: string): boolean {
  const stack: Set<string>[] = [];
  const tokens = /[{}]|"(?:[^"\\]|\\.)*"/g;
  for (let token = tokens.exec(text); token; token = tokens.exec(text)) {
    if (token[0] === '{') {
      stack.push(new Set());
      continue;
    }
    if (token[0] === '}') {
      stack.pop();
      continue;
    }
    const end = tokens.lastIndex;
    let at = end;
    while (at < text.length && /\s/.test(text[at]!)) at++;
    if (text[at] !== ':') continue;
    const key = JSON.parse(token[0]) as string;
    const seen = stack.at(-1)!;
    if (seen.has(key)) return false;
    seen.add(key);
    if ((key === 'version' || key === 'levels') && !/^\s*[0-9]+\s*[,}]/.test(text.slice(at + 1)))
      return false;
  }
  return true;
}

function ring(value: unknown): Pt[] | null {
  if (!validPoints(value, 3, 201)) return null;
  const a = value[0]!,
    b = value.at(-1)!;
  const pts = value.length > 3 && a[0] === b[0] && a[1] === b[1] ? value.slice(0, -1) : value;
  return polygonProblem(pts) ? null : pts;
}

export function editableBuildingId(id: string): boolean {
  return osmId(id) || /^(infill|edit)\/[1-9][0-9]*$/.test(id);
}

function validBuilding(r: Row, id: string): boolean {
  if (!editableBuildingId(id)) return false;
  if ('remove' in r) return r.remove === true && fields(r, 'id remove');
  return (
    fields(r, 'id dx dz yaw length width wall roof') &&
    optionalNumber(r, 'dx dz yaw length width') &&
    colours(r) &&
    [r.length, r.width].every(n => n === undefined || (typeof n === 'number' && n >= 0.5 && n <= 2))
  );
}

function validAdded(r: Row, id: string): boolean {
  return (
    /^edit\/[1-9][0-9]*$/.test(id) &&
    fields(r, 'id x z yaw length width levels wall roof') &&
    colours(r) &&
    Number.isFinite(r.x) &&
    Number.isFinite(r.z) &&
    optionalNumber(r, 'yaw') &&
    [r.length, r.width].every(n => typeof n === 'number' && n >= 4 && n <= 80) &&
    (r.levels === undefined ||
      (typeof r.levels === 'number' &&
        Number.isInteger(r.levels) &&
        r.levels >= 1 &&
        r.levels <= 12))
  );
}

function validFence(r: Row): boolean {
  if (
    !fields(r, 'id pts type height') ||
    !validPoints(r.pts, 2, 400) ||
    !optionalNumber(r, 'height') ||
    !ROAD_FENCES.some(f => f.name === r.type)
  )
    return false;
  const pts = r.pts;
  return pts.every(([x, z], i) => !i || Math.hypot(x - pts[i - 1]![0], z - pts[i - 1]![1]) >= 0.3);
}

export function parsePlan(file: Row): Pick<EditSession, 'treeAreas' | 'roads' | 'zones'> | null {
  if (!fields(file, 'format version base buildings added trees fences roads zones')) return null;
  if (
    'base' in file &&
    (!object(file.base) ||
      !fields(file.base, 'worldHash') ||
      typeof file.base.worldHash !== 'string')
  )
    return null;
  const result: { roads: RoadEdit[]; zones: ZoneEdit[]; treeAreas: TreeArea[] } = {
    roads: [],
    zones: [],
    treeAreas: [],
  };
  const objects = new Set<string>();
  for (const key of ['buildings', 'added', 'fences', 'trees', 'roads', 'zones']) {
    const ids = key === 'roads' || key === 'zones' ? new Set<string>() : objects;
    const rows = file[key] ?? [];
    if (!Array.isArray(rows)) return null;
    for (const r of rows) {
      if (!object(r) || typeof r.id !== 'string' || !r.id || ids.has(r.id)) return null;
      const id = r.id;
      ids.add(id);
      switch (key) {
        case 'buildings':
          if (!validBuilding(r, id)) return null;
          break;
        case 'added':
          if (!validAdded(r, id)) return null;
          break;
        case 'fences':
          if (!validFence(r)) return null;
          break;
        case 'trees': {
          if (r.op === 'add') {
            if (
              !fields(r, 'id op x z kind') ||
              !Number.isFinite(r.x) ||
              !Number.isFinite(r.z) ||
              typeof r.kind !== 'string' ||
              !treeSwatch(r.kind)
            )
              return null;
            break;
          }
          if (file.version !== 2) return null;
          const poly = ring(r.poly);
          if (!poly) return null;
          const area = { ...r, id, poly } as TreeArea;
          if (!validTreeArea(area)) return null;
          result.treeAreas.push(
            area.op === 'clear'
              ? { id, op: 'clear', poly }
              : { id, op: 'scatter', poly, kind: area.kind, perHa: area.perHa },
          );
          break;
        }
        case 'roads': {
          const road = { ...r, id } as RoadEdit;
          if (!fields(r, 'id kind pts surface name fences remove') || !validRoad(road)) return null;
          result.roads.push(road);
          break;
        }
        case 'zones': {
          const poly = ring(r.poly);
          if (!fields(r, 'id kind poly plot gableShare fences') || !poly) return null;
          result.zones.push({ ...r, id, poly } as ZoneEdit);
        }
      }
    }
  }
  return validZones(result.zones) ? result : null;
}
