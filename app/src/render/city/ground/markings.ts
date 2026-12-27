// The map contains flat 22 cm centre dashes placed at one height above the
// bare terrain. Follow the actual carriageway, even where it runs downhill.
import { ZEBRA_HALF_M } from '../../../drive/speed-bumps';
import { surfaceTopAt, type PreparedSurface } from '../../../drive/surface-arrays';
import points from '../../../traffic/road-rule-points.json';
import type { SourcePart } from '../page-source';
import { connectedRibbons } from './ribbons';

const DASH_M = 0.22;
const HALF_M = 0.073; // finished width, mirrored in the painted edge in ground-fragment
const WIDTH_ERROR_M = 0.035; // map compression of the original 22 cm ends
const LIFT_M = 0.009;
// Do not pull a marking between decks on a bridge.
const MAX_CHANGE_M = 0.55;

/** Each half of a rectangular dash has one short edge at the end. */
function cap({ positions: p, indices }: SourcePart, t: number) {
  const a = indices[t]! * 3,
    b = indices[t + 1]! * 3,
    c = indices[t + 2]! * 3;
  if (p[a + 1] !== p[b + 1] || p[a + 1] !== p[c + 1]) return;
  for (let i = 0; i < 3; i++) {
    const j = indices[t + i]! * 3,
      k = indices[t + ((i + 1) % 3)]! * 3;
    const dx = p[k]! - p[j]!,
      dz = p[k + 2]! - p[j + 2]!;
    if (Math.abs(Math.hypot(dx, dz) - DASH_M) < WIDTH_ERROR_M)
      return {
        x: (p[k]! + p[j]!) * 0.5,
        z: (p[k + 2]! + p[j + 2]!) * 0.5,
        dx,
        dz,
      };
  }
}

/** Returns true to omit both triangles across a pedestrian crossing. */
function dash(part: SourcePart, a: number, b: number, ground: PreparedSurface) {
  const start = cap(part, a),
    end = cap(part, b);
  if (!start || !end) return false;
  const dx = end.x - start.x,
    dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  if (length < 1.46 || length > 4.25) return false;
  const hx = dx / length,
    hz = dz / length;
  if (
    Math.abs(hx * start.dx + hz * start.dz) > WIDTH_ERROR_M ||
    Math.abs(hx * end.dx + hz * end.dz) > WIDTH_ERROR_M
  )
    return false;
  const x = (start.x + end.x) * 0.5,
    z = (start.z + end.z) * 0.5;
  // Include the gaps between stripes. The crossing can be oblique to the street.
  const clearance = length * 0.5 + ZEBRA_HALF_M + 0.55;
  for (const [cx, cz] of points.zebras)
    if ((cx! - x) ** 2 + (cz! - z) ** 2 < clearance * clearance) return true;

  const { indices, positions: p, normals, uv } = part;
  const corners: { v: number; px: number; pz: number; y: number; u: number; side: number }[] = [];
  let from = 0,
    to = 0,
    starts = 0;
  for (const base of [a, b])
    for (let i = 0; i < 3; i++) {
      const v = indices[base + i]!,
        j = 3 * v;
      if (corners.some(c => c.v === v)) continue;
      const rx = p[j]! - x,
        rz = p[j + 2]! - z;
      const u = rx * hx + rz * hz < 0 ? -1 : 1,
        side = rz * hx - rx * hz < 0 ? -1 : 1;
      const px = x + u * dx * 0.5 - side * hz * HALF_M,
        pz = z + u * dz * 0.5 + side * hx * HALF_M;
      const road = surfaceTopAt(ground, px, pz);
      if (!road || road.kind !== 'asphalt' || Math.abs(road.y - p[j + 1]!) > MAX_CHANGE_M)
        return false;
      // Each end comes from two corners, possibly duplicated along the diagonal.
      if (u < 0) {
        from += road.y;
        starts++;
      } else to += road.y;
      corners.push({ v, px, pz, u, side, y: road.y + LIFT_M });
    }
  if (!starts || starts === corners.length) return false;
  const slope = (to / (corners.length - starts) - from / starts) / length;
  for (const { v, px, pz, y, u, side } of corners) {
    p.set([px, y, pz], v * 3);
    normals.set([-slope * hx, 1, -slope * hz], v * 3);
    if (uv) {
      uv.set([u, side], v * 2);
      part.ribbon![v] = 1;
    }
  }
  return false;
}

export function drapeDashes(part: SourcePart, ground: PreparedSurface): void {
  const { indices } = part;
  const { of, count } = connectedRibbons(part);
  // Only components of exactly two triangles qualify. The same material
  // includes clipped zebra stripes, bridge lines and entire sports pitches.
  const pairs = Array.from({ length: count }, (): number[] => []);
  for (let t = 0; t + 2 < indices.length; t += 3) pairs[of[indices[t]!]!]!.push(t);
  const omit = new Uint8Array(count);
  part.ribbon = new Uint8Array(of.length);
  for (let i = 0; i < count; i++) {
    const pair = pairs[i]!;
    if (pair.length === 2 && dash(part, pair[0]!, pair[1]!, ground)) omit[i] = 1;
  }
  if (!omit.includes(1)) return;
  let write = 0;
  for (let i = 0; i < indices.length; i++)
    if (!omit[of[indices[i]!]!]) indices[write++] = indices[i]!;
  part.indices = indices.subarray(0, write);
}
