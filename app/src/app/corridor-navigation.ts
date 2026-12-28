import raw from './corridor-atlas.json';
import { indexSettlements } from './corridor-places';
import type { DriveSurface } from '../drive/drive';
import { nearestRoadSpot, type RoadLine } from '../drive/tow';
import { createStreetLocator, type StreetSource } from '../drive/street-locator';
import { DEFAULT_CITY_MAP_BOUNDS, type CityMapBounds, type CityPlace } from '../drive/city-places';

export { insideCorridorPlace } from './corridor-places';

type Point = readonly [number, number];
export type CorridorName = string;
type Atlas = {
  route: Point[];
  access?: Record<string, Point[]>;
  places: [number, string, number, number, number][];
  boundaries?: Record<string, Point[][][]>;
  roads: [number, number[]][];
  streets?: StreetSource['streets'];
  railways?: Point[][];
};
export const corridorAtlas = raw as unknown as Record<CorridorName, Atlas>;
export const inOkhtyrkaMap = (x: number, z: number) => {
  const { x0, z0, size } = DEFAULT_CITY_MAP_BOUNDS;
  return x >= x0 && x <= x0 + size && z >= z0 && z <= z0 + size;
};

function atlasBounds(): CityMapBounds {
  let x0 = -36000,
    z0 = -68000,
    x1 = x0 + 152000,
    z1 = z0 + 152000;
  const pad = 2000;
  for (const { route, places, access } of Object.values(corridorAtlas)) {
    for (const [x, z] of [
      ...route,
      ...Object.values(access ?? {}).flat(),
      ...places.map(([, , x, z]) => [x, z] as const),
    ]) {
      x0 = Math.min(x0, x - pad);
      z0 = Math.min(z0, z - pad);
      x1 = Math.max(x1, x + pad);
      z1 = Math.max(z1, z + pad);
    }
  }
  return { x0, z0, size: Math.max(x1 - x0, z1 - z0), px: 8192 };
}

export const CORRIDOR_BOUNDS = atlasBounds();

export interface RoutePoint {
  x: number;
  z: number;
  yaw: number;
  metres: number;
  distance: number;
}
export class CorridorRoute {
  readonly length: number;
  readonly segments: {
    x: number;
    z: number;
    dx: number;
    dz: number;
    length: number;
    start: number;
  }[] = [];
  constructor(points: readonly Point[]) {
    let start = 0;
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1]!;
      const [bx, bz] = points[i]!;
      const dx = bx - x,
        dz = bz - z;
      const length = Math.hypot(dx, dz);
      if (!length) continue;
      this.segments.push({ x, z, dx, dz, length, start });
      start += length;
    }
    this.length = start;
  }

  at(metres: number): RoutePoint {
    const m = Math.max(0, Math.min(this.length, metres));
    // A point exactly at a bend takes the heading of the incoming segment.
    let low = 0;
    let high = this.segments.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      const segment = this.segments[mid]!;
      if (segment.start + segment.length < m) low = mid + 1;
      else high = mid;
    }
    const seg = this.segments[low]!;
    const t = (m - seg.start) / seg.length;
    return {
      x: seg.x + seg.dx * t,
      z: seg.z + seg.dz * t,
      yaw: Math.atan2(-seg.dx, -seg.dz),
      metres: m,
      distance: 0,
    };
  }

  nearest(x: number, z: number): RoutePoint {
    let nearest = this.segments[0]!;
    let share = 0;
    let best = Infinity;
    for (const seg of this.segments) {
      const t = Math.max(
        0,
        Math.min(1, ((x - seg.x) * seg.dx + (z - seg.z) * seg.dz) / seg.length ** 2),
      );
      const px = seg.x + seg.dx * t,
        pz = seg.z + seg.dz * t;
      const distance = Math.hypot(px - x, pz - z);
      if (distance < best) {
        nearest = seg;
        share = t;
        best = distance;
        if (best === 0) break;
      }
    }
    return {
      x: nearest.x + nearest.dx * share,
      z: nearest.z + nearest.dz * share,
      yaw: Math.atan2(-nearest.dx, -nearest.dz),
      metres: nearest.start + nearest.length * share,
      distance: best,
    };
  }
}

export const corridorRoutes = Object.fromEntries(
  Object.entries(corridorAtlas).map(([id, atlas]) => [id, new CorridorRoute(atlas.route)]),
);

type Settlement = CityPlace & { radius: number; corridor: CorridorName; boundary?: Point[][][] };

const index = new Map<number, Settlement>();
for (const [corridor, atlas] of Object.entries(corridorAtlas)) {
  for (const [id, name, x, z, radius] of atlas.places) {
    if (index.has(id)) continue;
    index.set(id, {
      id: `corridor-${id}`,
      name,
      x,
      z,
      radius,
      corridor,
      boundary: atlas.boundaries?.[id],
      kind: 'village',
      category: 'settlement',
      subtitle: 'Населений пункт',
      distanceM: Math.hypot(x, z),
    });
  }
}
export const corridorPlaces = [...index.values()].sort((a, b) => a.distanceM - b.distanceM);

export const { namesAt: settlementNamesAt, nearest: corridorSettlement } =
  indexSettlements(corridorPlaces);

let surveyStreets: ReturnType<typeof createStreetLocator> | undefined;

export function corridorStreet(x: number, z: number): string | null {
  surveyStreets ??= createStreetLocator({
    streets: Object.values(corridorAtlas).flatMap(atlas => atlas.streets ?? []),
  });
  return surveyStreets.nearest(x, z);
}

export function corridorLanding(place: CityPlace) {
  const target = corridorPlaces.find(p => p.id === place.id);
  if (!target) return null;
  const { corridor } = target;
  const branch = corridorAtlas[corridor]!.access?.[target.name];
  const position =
    branch && branch.length >= 2
      ? new CorridorRoute(branch).nearest(target.x, target.z)
      : corridorRoutes[corridor]!.nearest(target.x, target.z);
  return { ...position, corridor };
}

const roads = Object.values(corridorAtlas).flatMap(({ roads }) =>
  roads.map(([major, path]) => {
    const xs = path.filter((_, i) => i % 2 === 0);
    const zs = path.filter((_, i) => i % 2 === 1);
    return {
      major,
      path,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
  }),
);

const PIN_RADIUS_M = 100;

/** Only for a free click on the travel map. Use full street geometry inside the city package. */
export function mapRoadSpot(
  surface: Pick<DriveSurface, 'roads' | 'regionRoads'> | null,
  x: number,
  z: number,
) {
  const candidates: RoadLine[] = [...(surface?.roads ?? []), ...(surface?.regionRoads ?? [])];
  if (
    !inOkhtyrkaMap(x - PIN_RADIUS_M, z - PIN_RADIUS_M) ||
    !inOkhtyrkaMap(x + PIN_RADIUS_M, z + PIN_RADIUS_M)
  ) {
    for (const { route, access } of Object.values(corridorAtlas)) {
      candidates.push(['primary', route]);
      for (const path of Object.values(access ?? {})) candidates.push(['secondary', path]);
    }
    for (const { path, minX, maxX, minZ, maxZ } of roads) {
      if (
        x + PIN_RADIUS_M < minX ||
        x - PIN_RADIUS_M > maxX ||
        z + PIN_RADIUS_M < minZ ||
        z - PIN_RADIUS_M > maxZ
      )
        continue;
      const points: Point[] = [];
      for (let i = 0; i < path.length; i += 2) points.push([path[i]!, path[i + 1]!]);
      candidates.push(['street', points]);
    }
  }
  const spot = nearestRoadSpot(candidates, x, z);
  return spot && Math.hypot(spot.x - x, spot.z - z) <= PIN_RADIUS_M ? spot : null;
}

const railways = Object.values(corridorAtlas).flatMap(atlas =>
  (atlas.railways ?? []).map(path => ({
    path,
    minX: Math.min(...path.map(([x]) => x)),
    maxX: Math.max(...path.map(([x]) => x)),
    minZ: Math.min(...path.map(([, z]) => z)),
    maxZ: Math.max(...path.map(([, z]) => z)),
  })),
);

export function paintCorridorRoads(
  ctx: CanvasRenderingContext2D,
  project: (x: number, z: number) => { sx: number; sy: number },
  area: { minX: number; maxX: number; minZ: number; maxZ: number },
  detailed: boolean,
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const visible = roads.filter(
    r => r.minX <= area.maxX && r.maxX >= area.minX && r.minZ <= area.maxZ && r.maxZ >= area.minZ,
  );
  for (const major of detailed ? [0, 1] : [1]) {
    ctx.beginPath();
    for (const { path, major: kind } of visible) {
      if (kind !== major) continue;
      for (let i = 0; i < path.length; i += 2) {
        const { sx, sy } = project(path[i]!, path[i + 1]!);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
    }
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.strokeStyle = major ? '#dfc168' : '#a0ae9b';
    ctx.stroke();
  }
  if (detailed) {
    ctx.beginPath();
    for (const rail of railways) {
      if (
        rail.minX > area.maxX ||
        rail.maxX < area.minX ||
        rail.minZ > area.maxZ ||
        rail.maxZ < area.minZ
      )
        continue;
      rail.path.forEach(([x, z], i) => {
        const { sx, sy } = project(x, z);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
    }
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = '#a39b91';
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const { route, access } of Object.values(corridorAtlas)) {
    for (const path of [route, ...Object.values(access ?? {})]) {
      ctx.beginPath();
      path.forEach(([x, z], i) => {
        const { sx, sy } = project(x, z);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.lineWidth = detailed ? 3.6 : 2.1;
      ctx.strokeStyle = '#ffdd83';
      ctx.stroke();
    }
  }
  ctx.restore();
}
