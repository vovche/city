// Measures a body with rays, so that hair, hats and skirts fit it, and bakes soft occlusion.
import { add, dot, normalize, scale, sub, type Piece, type Vec3 } from './mesh-kit';

/** Floats per triangle: corner, two edges, centre, radius. */
const STRIDE = 13;
const EPSILON = 1e-12;

export interface Probe {
  /** Distance to the last surface the ray leaves through; 0 when it meets nothing. */
  farthest(origin: Vec3, direction: Vec3, reach: number): number;
  /** Tells whether anything stands within `reach` of `origin` in a direction. */
  around(origin: Vec3, reach: number): (direction: Vec3) => boolean;
}

export function createProbe(pieces: Piece[]): Probe {
  const list: number[] = [];
  for (const { vertices, triangles } of pieces)
    for (let t = 0; t < triangles.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map(k => vertices[triangles[t + k]!]!.p) as [Vec3, Vec3, Vec3];
      const centre = scale(add(add(a, b), c), 1 / 3);
      const radius = Math.max(...[a, b, c].map(p => Math.hypot(...sub(p, centre))));
      list.push(...a, ...sub(b, a), ...sub(c, a), ...centre, radius);
    }
  const f = new Float64Array(list);
  const count = f.length / STRIDE;

  /** Distance along the ray, 0 for a miss. */
  const hit = (tri: number, o: Vec3, d: Vec3): number => {
    const i = tri * STRIDE;
    const tx = f[i + 9]! - o[0];
    const ty = f[i + 10]! - o[1];
    const tz = f[i + 11]! - o[2];
    const along = tx * d[0] + ty * d[1] + tz * d[2];
    const radius = f[i + 12]!;
    // Most triangles are away from the ray: the sphere around them rejects those.
    if (along < -radius || tx * tx + ty * ty + tz * tz - along * along > radius * radius) return 0;
    const [bx, by, bz] = [f[i + 3]!, f[i + 4]!, f[i + 5]!];
    const [cx, cy, cz] = [f[i + 6]!, f[i + 7]!, f[i + 8]!];
    const px = d[1] * cz - d[2] * cy;
    const py = d[2] * cx - d[0] * cz;
    const pz = d[0] * cy - d[1] * cx;
    const det = bx * px + by * py + bz * pz;
    if (Math.abs(det) < EPSILON) return 0;
    const sx = o[0] - f[i]!;
    const sy = o[1] - f[i + 1]!;
    const sz = o[2] - f[i + 2]!;
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) return 0;
    const qx = sy * bz - sz * by;
    const qy = sz * bx - sx * bz;
    const qz = sx * by - sy * bx;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) return 0;
    return Math.max(0, (cx * qx + cy * qy + cz * qz) / det);
  };
  return {
    farthest(origin, direction, reach) {
      let far = 0;
      for (let tri = 0; tri < count; tri++) {
        const distance = hit(tri, origin, direction);
        if (distance > far && distance <= reach) far = distance;
      }
      return far;
    },
    around(origin, reach) {
      const near: number[] = [];
      for (let tri = 0; tri < count; tri++) {
        const i = tri * STRIDE;
        const away = Math.hypot(
          f[i + 9]! - origin[0],
          f[i + 10]! - origin[1],
          f[i + 11]! - origin[2],
        );
        if (away <= reach + f[i + 12]!) near.push(tri);
      }
      return direction =>
        near.some(tri => {
          const distance = hit(tri, origin, direction);
          return distance > 1e-4 && distance <= reach;
        });
    },
  };
}

const OCCLUSION_REACH_M = 0.28;
const OCCLUSION_RAYS = 40;
const OCCLUSION_LIFT_M = 0.004;
/** The darkest a hidden corner gets: people must stay friendly, not dirty. */
const DARKEST = 0.45;

/** Even spread of directions over a sphere. */
const SPHERE: Vec3[] = Array.from({ length: OCCLUSION_RAYS * 2 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / (OCCLUSION_RAYS * 2);
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.399963;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

export function bakeOcclusion(piece: Piece, occluder: Probe): void {
  const seen = new Map<string, number>();
  for (const v of piece.vertices) {
    const key = [...v.p, ...v.n].map(c => Math.round(c * 500)).join();
    let open = seen.get(key);
    if (open === undefined) {
      const from = add(v.p, scale(normalize(v.n), OCCLUSION_LIFT_M));
      const blocked = occluder.around(from, OCCLUSION_REACH_M);
      let sum = 0;
      let clear = 0;
      for (const d of SPHERE) {
        const facing = dot(d, v.n);
        if (facing <= 0) continue;
        sum += facing;
        if (!blocked(d)) clear += facing;
      }
      open = DARKEST + (1 - DARKEST) * (sum > 0 ? clear / sum : 1) ** 0.8;
      seen.set(key, open);
    }
    v.shade *= open;
  }
}
