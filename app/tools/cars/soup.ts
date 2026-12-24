// Triangle soup of one car while it is being processed: every triangle owns its three corners, so
// parts can be dropped, turned over and reclassified before the vertices are welded again.
import type { SourceCar } from './gltf-read';

export type Vec3 = [number, number, number];

export interface Corner {
  p: Vec3;
  n: Vec3;
  uv: [number, number];
}

export interface Triangle {
  corners: [Corner, Corner, Corner];
  material: string;
  image: number;
}

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function unit(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]);
  return length > 1e-12 ? [v[0] / length, v[1] / length, v[2] / length] : [0, 1, 0];
}

/** Twice the area along the normal; counter-clockwise corners face the viewer (glTF). */
export function areaNormal({ corners: [a, b, c] }: Triangle): Vec3 {
  return cross(sub(b.p, a.p), sub(c.p, a.p));
}

export function centre({ corners: [a, b, c] }: Triangle): Vec3 {
  return [0, 1, 2].map(i => (a.p[i]! + b.p[i]! + c.p[i]!) / 3) as Vec3;
}

/** Turns the triangle over, normals included. */
export function flipped({ corners: [a, b, c], ...rest }: Triangle): Triangle {
  const turn = ({ p, n, uv }: Corner): Corner => ({ p, n: [-n[0], -n[1], -n[2]], uv });
  return { ...rest, corners: [turn(a), turn(c), turn(b)] };
}

export interface Bounds {
  min: Vec3;
  max: Vec3;
}

export function boundsOf(triangles: Iterable<Triangle>): Bounds {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { corners } of triangles)
    for (const { p } of corners)
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i]!, p[i]!);
        max[i] = Math.max(max[i]!, p[i]!);
      }
  return { min, max };
}

/**
 * The car in game axes: turned by quarter turns until the nose points at −z, scaled to metres,
 * standing on y = 0 and centred in x and z.
 */
export function gameTriangles(
  car: SourceCar,
  { turns, scale, drop }: { turns: number; scale: number; drop?: RegExp },
): Triangle[] {
  const cos = Math.round(Math.cos((turns * Math.PI) / 2));
  const sin = Math.round(Math.sin((turns * Math.PI) / 2));
  const turn = (v: Float64Array, i: number, k: number): Vec3 => [
    (v[i]! * cos + v[i + 2]! * sin) * k,
    v[i + 1]! * k,
    (-v[i]! * sin + v[i + 2]! * cos) * k,
  ];
  const triangles: Triangle[] = [];
  for (const { material, image, positions, normals, uvs, indices } of car.parts) {
    if (drop?.test(material)) continue;
    const corner = (i: number): Corner => ({
      p: turn(positions, i * 3, scale),
      n: turn(normals, i * 3, 1),
      uv: [uvs[i * 2]!, uvs[i * 2 + 1]!],
    });
    for (let t = 0; t < indices.length; t += 3)
      triangles.push({
        corners: [corner(indices[t]!), corner(indices[t + 1]!), corner(indices[t + 2]!)],
        material,
        image,
      });
  }
  const { min, max } = boundsOf(triangles);
  const shift: Vec3 = [-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2];
  for (const { corners } of triangles)
    for (const { p } of corners) for (let i = 0; i < 3; i++) p[i]! += shift[i]!;
  return triangles;
}

/** Groups triangles that share a corner position (rounded to 0.5 mm). */
export function components(triangles: readonly Triangle[]): Triangle[][] {
  const parents: number[] = [];
  const find = (i: number): number => {
    while (parents[i] !== i) i = parents[i] = parents[parents[i]!]!;
    return i;
  };
  const ids = new Map<string, number>();
  const corner = ({ p }: Corner): number => {
    const key = p.map(v => Math.round(v * 2000)).join();
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = parents.push(parents.length) - 1));
    return id;
  };
  const roots = triangles.map(({ corners }) => {
    const [a, b, c] = corners.map(corner) as [number, number, number];
    parents[find(b)] = find(a);
    parents[find(c)] = find(a);
    return a;
  });
  const groups = new Map<number, Triangle[]>();
  triangles.forEach((triangle, i) => {
    const root = find(roots[i]!);
    const group = groups.get(root);
    if (group) group.push(triangle);
    else groups.set(root, [triangle]);
  });
  return [...groups.values()];
}
