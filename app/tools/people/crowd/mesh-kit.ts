// Small modelling kit of the crowd bake: pieces of skinned geometry and the shapes they are made of.
// Rest pose of the MakeHuman rig: metres, y up, the face looks to +z.
export type Vec3 = [number, number, number];

/** Up to three bones (index into PEOPLE_BONES or an anchor) with weights that sum to 1. */
export interface Skin {
  bones: [number, number, number];
  weights: [number, number, number];
}

export interface Vertex extends Skin {
  p: Vec3;
  n: Vec3;
  /** What colours it: REGION of crowd-format.ts. */
  region: number;
  /** A second colour and its share, 0 … 1. */
  tint?: number;
  mix?: number;
  /** Baked occlusion, 0 black … 1 open. */
  shade: number;
}

export interface Piece {
  vertices: Vertex[];
  /** Three indices per triangle, counter-clockwise from outside. */
  triangles: number[];
}

export const rigid = (bone: number): Skin => ({ bones: [bone, 0, 0], weights: [1, 0, 0] });

/** Two bones: `t` = 0 all `a`, 1 all `b`. */
export const between = (a: number, b: number, t: number): Skin => ({
  bones: [a, b, 0],
  weights: [1 - t, t, 0],
});

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(...a) || 1));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const smooth = (from: number, to: number, x: number): number => {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

export function join(...pieces: Piece[]): Piece {
  const out: Piece = { vertices: [], triangles: [] };
  for (const piece of pieces) {
    const base = out.vertices.length;
    out.vertices.push(...piece.vertices);
    for (const i of piece.triangles) out.triangles.push(base + i);
  }
  return out;
}

/** Area-weighted normals; vertices at one place share them unless `region` differs. */
export function smoothNormals(piece: Piece, weld = true): Piece {
  const { vertices, triangles } = piece;
  const sums = new Map<string, Vec3>();
  const keys = vertices.map((v, i) =>
    weld ? `${v.region}:${v.p.map(c => Math.round(c * 1e5)).join(',')}` : String(i),
  );
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t]!, triangles[t + 1]!, triangles[t + 2]!];
    const pa = vertices[a]!.p;
    const face = cross(sub(vertices[b]!.p, pa), sub(vertices[c]!.p, pa));
    for (const i of [a, b, c]) {
      const key = keys[i]!;
      sums.set(key, add(sums.get(key) ?? [0, 0, 0], face));
    }
  }
  vertices.forEach((v, i) => {
    v.n = normalize(sums.get(keys[i]!) ?? [0, 1, 0]);
  });
  return piece;
}

/** What a shape gives a vertex besides its place. */
export interface Paint {
  skin: Skin | ((p: Vec3) => Skin);
  region: number;
  shade?: number;
}

function vertexAt(p: Vec3, paint: Paint): Vertex {
  const skin = typeof paint.skin === 'function' ? paint.skin(p) : paint.skin;
  return {
    p,
    n: [0, 1, 0],
    bones: [...skin.bones],
    weights: [...skin.weights],
    region: paint.region,
    shade: paint.shade ?? 1,
  };
}

/**
 * Rows of points joined to a surface. `closed` joins the last column to the first; rows go away from
 * the pole so that columns running counter-clockwise from above face outwards.
 */
export function grid(rows: Vec3[][], closed: boolean, paint: Paint): Piece {
  const width = rows[0]!.length;
  const vertices = rows.flatMap(row => row.map(p => vertexAt(p, paint)));
  const triangles: number[] = [];
  const same = (a: number, b: number): boolean =>
    Math.hypot(...sub(vertices[a]!.p, vertices[b]!.p)) < 1e-6;
  const push = (a: number, b: number, c: number): void => {
    if (!same(a, b) && !same(b, c) && !same(a, c)) triangles.push(a, b, c);
  };
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let c = 0; c < (closed ? width : width - 1); c++) {
      const right = (c + 1) % width;
      const [a, b] = [r * width + c, r * width + right];
      const [d, e] = [(r + 1) * width + c, (r + 1) * width + right];
      push(a, d, e);
      push(a, e, b);
    }
  }
  return smoothNormals({ vertices, triangles });
}

/** Ring around `axis` (0 = towards +z, growing towards +x). */
export function ring(centre: Vec3, rx: number, rz: number, columns: number, from = 0): Vec3[] {
  return Array.from({ length: columns }, (_, i) => {
    const a = from + (i / columns) * Math.PI * 2;
    return [centre[0] + Math.sin(a) * rx, centre[1], centre[2] + Math.cos(a) * rz] as Vec3;
  });
}

/** Lathe around a vertical axis: `[y, radius]` from top to bottom. */
export function lathe(centre: Vec3, profile: [number, number][], columns: number, paint: Paint) {
  return grid(
    profile.map(([y, r]) => ring([centre[0], centre[1] + y, centre[2]], r, r, columns)),
    true,
    paint,
  );
}

export function ellipsoid(centre: Vec3, radii: Vec3, columns: number, rows: number, paint: Paint) {
  return grid(
    Array.from({ length: rows + 1 }, (_, i) => {
      const a = (i / rows) * Math.PI;
      const y = centre[1] + Math.cos(a) * radii[1];
      const k = i === 0 || i === rows ? 0 : Math.sin(a);
      return ring([centre[0], y, centre[2]], radii[0] * k, radii[2] * k, columns);
    }),
    true,
    paint,
  );
}

/** Tube along a path with a radius per point and closed ends. */
export function tube(path: Vec3[], radii: number[], columns: number, paint: Paint): Piece {
  const rows: Vec3[][] = [];
  let side: Vec3 = [1, 0, 0];
  path.forEach((p, i) => {
    const along = normalize(
      sub(path[Math.min(i + 1, path.length - 1)]!, path[Math.max(0, i - 1)]!),
    );
    if (Math.abs(dot(side, along)) > 0.9) side = Math.abs(along[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
    side = normalize(sub(side, scale(along, dot(side, along))));
    const up = cross(along, side);
    const row = Array.from({ length: columns }, (_, c) => {
      const a = (c / columns) * Math.PI * 2;
      const out = add(scale(side, Math.cos(a)), scale(up, -Math.sin(a)));
      return add(p, scale(out, radii[i]!));
    });
    if (i === 0) rows.push(row.map(() => p));
    rows.push(row);
    if (i === path.length - 1) rows.push(row.map(() => p));
  });
  return grid(rows, true, paint);
}

/** Rounded box from horizontal superellipse slices. */
export function softBox(centre: Vec3, size: Vec3, paint: Paint, columns = 8): Piece {
  const slice = (y: number, k: number): Vec3[] =>
    Array.from({ length: columns }, (_, i) => {
      const a = ((i + 0.5) / columns) * Math.PI * 2;
      const power = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.45;
      return [
        centre[0] + (power(Math.sin(a)) * size[0] * k) / 2,
        centre[1] + y * size[1],
        centre[2] + (power(Math.cos(a)) * size[2] * k) / 2,
      ] as Vec3;
    });
  return grid(
    [
      slice(0.5, 0),
      slice(0.5, 0.8),
      slice(0.38, 1),
      slice(-0.38, 1),
      slice(-0.5, 0.8),
      slice(-0.5, 0),
    ],
    true,
    paint,
  );
}

export function transform(piece: Piece, move: (p: Vec3) => Vec3): Piece {
  for (const v of piece.vertices) v.p = move(v.p);
  return smoothNormals(piece);
}

/** Turns the inside out: for shapes mirrored along one axis. */
export function flip(piece: Piece): Piece {
  for (let t = 0; t < piece.triangles.length; t += 3) {
    const { triangles } = piece;
    [triangles[t + 1], triangles[t + 2]] = [triangles[t + 2]!, triangles[t + 1]!];
  }
  return smoothNormals(piece);
}

export const mirrorX = (piece: Piece): Piece =>
  flip(transform(structuredClone(piece), ([x, y, z]) => [-x, y, z]));

/** Drops vertices no triangle uses. */
export function compact(piece: Piece): Piece {
  const vertices: Vertex[] = [];
  const at = new Map<number, number>();
  const triangles = piece.triangles.map(i => {
    let to = at.get(i);
    if (to === undefined) {
      to = vertices.length;
      at.set(i, to);
      vertices.push(piece.vertices[i]!);
    }
    return to;
  });
  return { vertices, triangles };
}
