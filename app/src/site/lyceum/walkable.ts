// Where a body may stand: on a floor or stair, clear of walls and furniture.
import { ITEMS, footprint } from './items';
import { STOREY, SURFACES, surfaceHeight, within, type Rect } from './plan';
import { WALLS, type Wall } from './walls';

export const BODY_RADIUS = 0.3;
/** How far the floor may rise or fall between two points under one body. */
const STEP_M = 0.4;
const BODY_FROM = 0.3;
const BODY_TO = 1.6;

const SOLIDS: readonly Wall[] = [
  ...WALLS,
  ...ITEMS.filter(item => item.kind !== 'carpet').map(item => {
    const y0 = item.floor * STOREY;
    return { ...footprint(item), y0, y1: y0 + 1.2 };
  }),
];

const CELL = 2;
const cellKey = (i: number, j: number): number => i * 1000 + j;
function index<T extends Rect>(rects: readonly T[]): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const r of rects)
    for (let i = Math.floor(r.u0 / CELL); i <= Math.floor(r.u1 / CELL); i++)
      for (let j = Math.floor(r.v0 / CELL); j <= Math.floor(r.v1 / CELL); j++) {
        const list = map.get(cellKey(i, j));
        if (list) list.push(r);
        else map.set(cellKey(i, j), [r]);
      }
  return map;
}
const solids = index(SOLIDS);
const surfaces = index(SURFACES);
const at = <T>(map: Map<number, T[]>, u: number, v: number): readonly T[] =>
  map.get(cellKey(Math.floor(u / CELL), Math.floor(v / CELL))) ?? [];

/** The floor under (u, v) closest to height `y`, within a step of it. */
export function floorAt(u: number, v: number, y: number): number | null {
  let best: number | null = null;
  for (const s of at(surfaces, u, v)) {
    if (!within(s, u, v)) continue;
    const h = surfaceHeight(s, v);
    if (Math.abs(h - y) <= STEP_M && (best === null || Math.abs(h - y) < Math.abs(best - y)))
      best = h;
  }
  return best;
}

export const solidAt = (u: number, v: number, y0: number, y1: number): boolean =>
  at(solids, u, v).some(s => within(s, u, v) && s.y0 < y1 && s.y1 > y0);

const AROUND = Array.from({ length: 12 }, (_, i) => {
  const a = (i * Math.PI) / 6;
  return [Math.cos(a), Math.sin(a)] as const;
});

/** The floor height at which a body stands at (u, v), coming from height `y`; null if it cannot. */
export function standAt(u: number, v: number, y: number, radius = BODY_RADIUS): number | null {
  const h = floorAt(u, v, y);
  if (h === null || solidAt(u, v, h + BODY_FROM, h + BODY_TO)) return null;
  for (const [du, dv] of AROUND) {
    const pu = u + du * radius;
    const pv = v + dv * radius;
    if (floorAt(pu, pv, h) === null || solidAt(pu, pv, h + BODY_FROM, h + BODY_TO)) return null;
  }
  return h;
}
