// Frame a selected street, a parcel or the visible difference, without changing
// the layers, the edit history or the camera heading.
import type { LayerState } from '../render/layers';
import { clampAltitude } from './city-camera';
import { quadCentre, type Pt } from './geometry';
import { roofSwatch, treeSwatch } from './palette';
import { ZONE_COLOUR } from './plan';
import type { SessionStore } from './session-store';
import type { ViewState } from './view-state';
import { bounds } from './polygon';

interface MapMark {
  at: Pt;
  hex: string;
  points: readonly Pt[];
}
const RED = '#ff3326';
const AMBER = '#ffa640';

/** One source of coordinates and visibility for the minimap and the camera.
 * Missing baked objects are red, just like the demolition strokes. */
export function planMarks(
  store: SessionStore,
  visible: Readonly<LayerState>,
  view: ViewState,
): MapMark[] {
  const marks: MapMark[] = [];
  const { changed, removed } = store.diff;
  const { conflicts } = store.plan.diagnostics;
  if (visible.buildings) {
    const ids = new Set([...changed.buildings, ...removed.buildings].map(b => b.id));
    for (const id of conflicts.keys()) ids.add(id);
    for (const id of ids) {
      const index = store.indexOf(id);
      if (index < 0 || view.isHidden({ kind: 'building', index })) continue;
      const edit = store.editOf(index);
      const points = store.current()[index]!;
      const hex =
        edit.remove || conflicts.has(id) ? RED : (edit.roof && roofSwatch(edit.roof)?.hex) || AMBER;
      marks.push({ at: quadCentre(points), points, hex });
    }
    const modified = new Set(changed.added.map(a => a.id));
    for (const a of [
      ...store.added.filter(a => modified.has(a.id) || conflicts.has(a.id)),
      ...removed.added,
    ]) {
      if (view.isHidden({ kind: 'placed', id: a.id })) continue;
      const points = store.addedQuad(a);
      marks.push({
        at: quadCentre(points),
        points,
        hex: conflicts.has(a.id) || !modified.has(a.id) ? RED : AMBER,
      });
    }
  }
  for (const part of [changed, removed]) {
    const gone = part === removed;
    const mark = (points: readonly Pt[], colour: string) => {
      if (points[0]) marks.push({ at: points[0], points, hex: gone ? RED : colour });
    };
    if (visible.roads)
      for (const road of part.roads ?? []) {
        const pts = road.pts ?? store.packageRoads.find(r => r.id === road.id)?.pts;
        if (pts) mark(pts, road.remove ? RED : '#288dd1');
      }
    if (visible.ground) for (const z of part.zones ?? []) mark(z.poly, ZONE_COLOUR[z.kind]);
    if (visible.fences)
      for (const f of part.fences)
        if (!view.isHidden({ kind: 'placed', id: f.id })) mark(f.pts, '#c9a26a');
    if (visible.trees) {
      for (const a of part.treeAreas ?? []) mark(a.poly, a.op === 'clear' ? RED : '#269369');
      for (const t of part.trees)
        if (!view.isHidden({ kind: 'placed', id: t.id }))
          mark([[t.x, t.z]], treeSwatch(t.kind)?.hex ?? '#2a6b1f');
    }
  }
  return marks;
}

export function changePoints(
  store: SessionStore,
  visible: Readonly<LayerState>,
  view: ViewState,
): Pt[] {
  return planMarks(store, visible, view).flatMap(m => m.points);
}

const DETAIL_M = 110;
const MARGIN = 1.12;
const COMPACT_PX = 640;
// Leave room for the two docks and the category bar. Portrait stacks the docks.
// Use the vertical FOV with a conservative nadir extent even at street tilt.
export function planFrame(
  points: readonly Pt[],
  alpha: number,
  fov: number,
  width: number,
  height: number,
) {
  if (!points.length || width <= 0 || height <= 0) return null;
  const c = Math.cos(alpha),
    s = Math.sin(alpha);
  const box = bounds(points.map(([x, z]) => [x * c + z * s, z * c - x * s]));
  const forward = (box.maxX + box.minX) / 2,
    side = (box.maxZ + box.minZ) / 2;
  const short = height <= 520;
  const portrait = width <= COMPACT_PX && !short;
  const usableWidth = portrait ? width * 0.91 : Math.max(width - 640, width * 0.42);
  const usableHeight = height * (portrait ? 0.32 : short ? 0.55 : 0.7);
  const metresPerPixel = Math.max(
    (box.maxZ - box.minZ) / usableWidth,
    (box.maxX - box.minX) / usableHeight,
  );
  const altitude = clampAltitude(
    Math.max(DETAIL_M, (metresPerPixel * height * MARGIN) / (2 * Math.tan(fov / 2))),
  );
  return { x: forward * c - side * s, z: forward * s + side * c, altitude };
}
