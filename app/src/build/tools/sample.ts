// Copy the settings of a visible object. Sampling never changes the session,
// copies an ID or joins an edit that is already in progress.
import { longAxisFirst, quadSize, type Pt } from '../geometry';
import { ROAD_KINDS, privatePolicy, type RoadKind } from '../plan';
import { insidePolygon, polygonArea } from '../polygon';
import { pickRoad } from '../road-graph';
import { ADDED_MAX_M, ADDED_MIN_M } from '../session-data';
import type { ToolManager } from '../tool-manager';
import { MAX_RADIUS, MIN_RADIUS } from './nature-tool';
import { groveAt } from './plan-target';

const side = (m: number) => Math.min(ADDED_MAX_M, Math.max(ADDED_MIN_M, m));
const FLOOR_M = 3;

export function sampleSettings(host: ToolManager, p: Pt): boolean {
  const { tool, store, options, visible } = host;
  if (host.drafting || store.session.inChange) return false;
  const session = store.session.value;
  if (tool === 'zone') {
    const zone = visible.ground && session.zones?.find(z => insidePolygon(p, z.poly));
    if (!zone) return false;
    host.zone.cancel();
    host.zone.kind = zone.kind;
    host.zone.policy = privatePolicy(zone);
    host.zone.drawing = true;
  } else if (tool === 'road') {
    const road = visible.roads && pickRoad(p, store.roads);
    if (!road || !Object.hasOwn(ROAD_KINDS, road.kind)) return false;
    const edit = session.roads?.find(r => r.id === road.id);
    host.road.cancel();
    host.road.name = '';
    host.road.style = {
      kind: road.kind as RoadKind,
      ...(edit?.surface && { surface: edit.surface }),
      ...(edit?.fences && { fences: { ...edit.fences } }),
    };
    host.road.drawing = true;
  } else if (tool === 'brush') {
    const grove = groveAt(host, p, 'scatter');
    if (grove?.op !== 'scatter') return false;
    options.tree = grove.kind;
    host.brush.perHa = Math.min(400, Math.max(10, Math.round(grove.perHa)));
    host.brush.radius = Math.min(
      MAX_RADIUS,
      Math.max(MIN_RADIUS, Math.round(Math.sqrt(polygonArea(grove.poly) / Math.PI))),
    );
  } else if (tool === 'building' || tool === 'tree' || tool === 'fence') {
    const pick = host.selection.pick(p);
    if (!pick) return false;
    if (pick.kind === 'building') {
      if (tool !== 'building') return false;
      const q = longAxisFirst(store.current()[pick.index]!);
      const size = quadSize(q);
      options.length = side(size.length);
      options.width = side(size.width);
      options.yaw = Math.atan2(q[0][1] - q[1][1], q[1][0] - q[0][0]);
      options.levels = Math.min(12, Math.max(1, Math.round(store.lifts[pick.index]! / FLOOR_M)));
      // The package has no palette for the original, only explicit edits have colours.
      const { wall, roof } = store.editOf(pick.index);
      if (wall) options.wall = wall;
      if (roof) options.roof = roof;
    } else if (tool === 'building') {
      const a = store.addedById(pick.id);
      if (!a) return false;
      const { length, width, levels, yaw, wall, roof } = a;
      Object.assign(options, {
        length,
        width,
        levels,
        yaw,
        wall: wall ?? options.wall,
        roof: roof ?? options.roof,
      });
    } else if (tool === 'tree') {
      const tree = store.treeById(pick.id);
      if (!tree) return false;
      options.tree = tree.kind;
    } else {
      const f = store.fenceById(pick.id);
      if (!f) return false;
      options.fence = f.type;
      options.fenceHeight = f.height;
    }
  } else return false;
  host.selection.select(null);
  host.setNotice(null);
  host.refresh();
  return true;
}
