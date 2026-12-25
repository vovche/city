// Collects the triangles of an interior into a few buckets, one mesh each. Every vertex carries
// its painted colour already multiplied by the light that falls on it.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { Region } from '../cathedral/atlas';

export type Vec = readonly [number, number, number];

export type Rgb = readonly [number, number, number];

export interface Paint {
  color: Rgb;
  /** 0 matt .. 1 polished metal. */
  gloss?: number;
  /** A picture of the atlas; uv then run 0..1 over it. */
  region?: Region;
  /** Shines by itself: windows, lamps. */
  glow?: boolean;
  /** Fine mottling of plaster or stone, 0..1. */
  grain?: number;
}

export interface Vertex {
  p: Vec;
  n: Vec;
  uv?: readonly [number, number];
}

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: Vec): Vec => scale(a, 1 / (Math.hypot(...a) || 1));

interface Bucket {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  /** x: share of the atlas picture, y: grain. */
  extra: number[];
  indices: number[];
}

/** `lightAt` bakes the light of the room `zone` into each vertex. */
export function createBuilder<Z extends string>(
  white: Region,
  lightAt: (zone: Z, p: Vec, n: Vec) => readonly [number, number, number],
  start: Z,
) {
  const bucket: Bucket = {
    positions: [],
    normals: [],
    uvs: [],
    colors: [],
    extra: [],
    indices: [],
  };
  let zone: Z = start;

  const vertex = (v: Vertex, paint: Paint): number => {
    const region = paint.region ?? white;
    const [s, t] = paint.region ? (v.uv ?? [0, 0]) : [0.5, 0.5];
    const light = paint.glow ? [1, 1, 1] : lightAt(zone, v.p, v.n);
    bucket.positions.push(...v.p);
    bucket.normals.push(...v.n);
    bucket.uvs.push(
      region.u0 + (region.u1 - region.u0) * s,
      region.v0 + (region.v1 - region.v0) * t,
    );
    bucket.colors.push(
      paint.color[0] * light[0]!,
      paint.color[1] * light[1]!,
      paint.color[2] * light[2]!,
      paint.gloss ?? 0,
    );
    bucket.extra.push(paint.glow ? 1 : 0, paint.grain ?? 0);
    return bucket.positions.length / 3 - 1;
  };

  /** A sheet of `nu` × `nv` cells; `at` gives the point, its normal and its picture place. */
  const sheet = (at: (s: number, t: number) => Vertex, nu: number, nv: number, paint: Paint) => {
    const first: number[] = [];
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) first.push(vertex(at(i / nu, j / nv), paint));
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = first[j * (nu + 1) + i]!;
        const b = a + 1;
        const c = a + nu + 1;
        bucket.indices.push(a, b, c, b, c + 1, c);
      }
  };

  const steps = (length: number, size: number): number => Math.max(1, Math.ceil(length / size));

  /**
   * A flat four-cornered face: origin, then the edge to the right and the edge up. It looks
   * towards `right × up`. `cell` is the largest step between lit vertices.
   */
  const face = (o: Vec, right: Vec, up: Vec, paint: Paint, cell = 0.8): void => {
    const n = unit(cross(right, up));
    sheet(
      (s, t) => ({ p: add(o, add(scale(right, s), scale(up, t))), n, uv: [s, t] }),
      steps(Math.hypot(...right), cell),
      steps(Math.hypot(...up), cell),
      paint,
    );
  };

  /** A box by its lowest and highest corner; the bottom is left out. */
  const box = (lo: Vec, hi: Vec, paint: Paint, cell = 0.8): void => {
    const [x0, y0, z0] = lo;
    const [x1, y1, z1] = hi;
    const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
    face([x0, y0, z1], [w, 0, 0], [0, h, 0], paint, cell);
    face([x1, y0, z0], [-w, 0, 0], [0, h, 0], paint, cell);
    face([x1, y0, z1], [0, 0, -d], [0, h, 0], paint, cell);
    face([x0, y0, z0], [0, 0, d], [0, h, 0], paint, cell);
    face([x0, y1, z1], [w, 0, 0], [0, 0, -d], paint, cell);
    if (y0 > 2.5) face([x0, y0, z0], [w, 0, 0], [0, 0, d], paint, cell);
  };

  /** A turned body around the vertical axis through `c`: rings of (radius, height). */
  const lathe = (
    c: Vec,
    rings: readonly (readonly [number, number])[],
    paint: Paint,
    sides = 10,
  ) => {
    for (let i = 1; i < rings.length; i++) {
      const [r0, y0] = rings[i - 1]!;
      const [r1, y1] = rings[i]!;
      const slope = Math.atan2(r0 - r1, y1 - y0);
      sheet(
        (s, t) => {
          const a = -s * Math.PI * 2;
          const r = r0 + (r1 - r0) * t;
          const out = Math.cos(slope);
          return {
            p: [c[0] + Math.cos(a) * r, c[1] + y0 + (y1 - y0) * t, c[2] + Math.sin(a) * r],
            n: [Math.cos(a) * out, Math.sin(slope), Math.sin(a) * out],
            uv: [s, t],
          };
        },
        sides,
        1,
        paint,
      );
    }
  };

  /** A round rod along the points. */
  const tube = (path: readonly Vec[], radius: number, paint: Paint, sides = 5): void => {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!;
      const b = path[i]!;
      const along = unit(sub(b, a));
      const side = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const other = cross(along, side);
      sheet(
        (s, t) => {
          const angle = s * Math.PI * 2;
          const n = add(scale(side, Math.cos(angle)), scale(other, Math.sin(angle)));
          return { p: add(t ? b : a, scale(n, radius)), n };
        },
        sides,
        1,
        paint,
      );
    }
  };

  return {
    sheet,
    face,
    box,
    lathe,
    tube,
    steps,
    /** Which room's light the next triangles get. */
    room(next: Z): void {
      zone = next;
    },
    toMesh(name: string, scene: Scene): Mesh {
      const mesh = new Mesh(name, scene);
      const data = new VertexData();
      data.positions = bucket.positions;
      data.normals = bucket.normals;
      data.uvs = bucket.uvs;
      data.colors = bucket.colors;
      data.uvs2 = bucket.extra;
      data.indices = bucket.indices;
      data.applyToMesh(mesh);
      return mesh;
    },
  };
}

export type Builder<Z extends string = string> = ReturnType<typeof createBuilder<Z>>;
