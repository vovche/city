// Vertices of the finished model: creased smooth normals, welding, levels of detail and baked
// ambient occlusion.
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { partClassByte, type PartClass } from '../../src/traffic/car-parts';
import { areaNormal, dot, sub, unit, type Triangle, type Vec3 } from './soup';
import { skyAccess } from './visibility';

/** Edges sharper than this stay sharp. */
const CREASE_COS = Math.cos((38 * Math.PI) / 180);
const WELD_PER_M = 5000;
/** Triangles of each level; the nearest one is what the original has, up to the ceiling. */
export const LEVEL_TRIANGLES = [14_000, 4_500, 1_500] as const;
/** Largest surface error of each level, as a share of the car's length. */
const LEVEL_ERRORS = [0.0006, 0.006, 0.03] as const;
const NORMAL_WEIGHT = 0.35;
const UV_WEIGHT = 0.8;
const OCCLUSION_DARKEST = 0.34;

export interface ModelTriangle extends Triangle {
  part: PartClass;
  colour: readonly [number, number, number];
}

export interface CarMesh {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  /** RGBA bytes: tint with occlusion, part class. */
  colours: Uint8Array;
  /** Finest level first; a coarser level uses only the first vertices. */
  levels: { indices: Uint32Array; vertices: number }[];
}

const positionKey = (p: Vec3): string => p.map(v => Math.round(v * WELD_PER_M)).join();

/** Averages the faces around a corner that belong to the same smooth sheet. */
function smoothNormals(triangles: readonly ModelTriangle[]): void {
  const around = new Map<string, { face: Vec3; weighted: Vec3 }[]>();
  const faces = triangles.map(triangle => {
    const weighted = areaNormal(triangle);
    const face = unit(weighted);
    const { corners } = triangle;
    corners.forEach(({ p }, i) => {
      const next = unit(sub(corners[(i + 1) % 3]!.p, p));
      const previous = unit(sub(corners[(i + 2) % 3]!.p, p));
      const angle = Math.acos(Math.min(1, Math.max(-1, dot(next, previous))));
      const entry = { face, weighted: weighted.map(v => v * angle) as Vec3 };
      const key = positionKey(p);
      const list = around.get(key);
      if (list) list.push(entry);
      else around.set(key, [entry]);
    });
    return face;
  });
  triangles.forEach(({ corners }, i) => {
    for (const corner of corners) {
      const sum: Vec3 = [0, 0, 0];
      for (const { face, weighted } of around.get(positionKey(corner.p))!)
        if (dot(face, faces[i]!) > CREASE_COS) for (let c = 0; c < 3; c++) sum[c]! += weighted[c]!;
      corner.n = unit(sum);
    }
  });
}

interface Vertices {
  positions: number[];
  /** nx, ny, nz, u, v. */
  attributes: number[];
  colours: number[];
  indices: number[];
}

function weld(triangles: readonly ModelTriangle[]): Vertices {
  const ids = new Map<string, number>();
  const out: Vertices = { positions: [], attributes: [], colours: [], indices: [] };
  for (const { corners, part, colour } of triangles) {
    const rgba = [...colour.map(v => Math.round(v * 255)), partClassByte(part)];
    const corner = corners.map(({ p, n, uv }) => {
      const normal = n.map(v => Math.round(v * 40)).join();
      const place = uv.map(v => Math.round(v * 8192)).join();
      const key = `${positionKey(p)}|${normal}|${place}|${rgba.join()}`;
      let id = ids.get(key);
      if (id === undefined) {
        ids.set(key, (id = out.positions.length / 3));
        out.positions.push(...p);
        out.attributes.push(...n, ...uv);
        out.colours.push(...rgba);
      }
      return id;
    });
    if (new Set(corner).size === 3) out.indices.push(...corner);
  }
  return out;
}

export async function buildMesh(
  triangles: readonly ModelTriangle[],
  occlusionDarkest = OCCLUSION_DARKEST,
): Promise<CarMesh> {
  await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
  smoothNormals(triangles);
  const welded = weld(triangles);
  const positions = new Float32Array(welded.positions);
  const attributes = new Float32Array(welded.attributes);
  const weights = [NORMAL_WEIGHT, NORMAL_WEIGHT, NORMAL_WEIGHT, UV_WEIGHT, UV_WEIGHT];
  let indices: Uint32Array = new Uint32Array(welded.indices);
  const levels = LEVEL_TRIANGLES.map((count, level) => {
    const target = Math.min(count * 3, indices.length);
    const flags = level === 0 ? (['Prune'] as const) : (['Prune', 'Permissive'] as const);
    [indices] = MeshoptSimplifier.simplifyWithAttributes(
      indices,
      positions,
      3,
      attributes,
      5,
      weights,
      null,
      target,
      LEVEL_ERRORS[level]!,
      [...flags],
    );
    return indices.slice();
  });

  // Coarse levels first in the vertex buffer, so that each level reads a prefix of it.
  const order: number[] = [];
  const place = new Map<number, number>();
  const counts = new Array<number>(levels.length).fill(0);
  for (let level = levels.length - 1; level >= 0; level--) {
    for (const id of levels[level]!)
      if (!place.has(id)) {
        place.set(id, order.length);
        order.push(id);
      }
    counts[level] = order.length;
  }
  const gather = (from: ArrayLike<number>, width: number, first: number, size: number): number[] =>
    order.flatMap(id => Array.from({ length: size }, (_, c) => from[id * width + first + c]!));
  const mesh: CarMesh = {
    positions: new Float32Array(gather(positions, 3, 0, 3)),
    normals: new Float32Array(gather(attributes, 5, 0, 3)),
    uvs: new Float32Array(gather(attributes, 5, 3, 2)),
    colours: new Uint8Array(gather(welded.colours, 4, 0, 4)),
    levels: levels.map((level, i) => ({
      indices: level.map(id => place.get(id)!),
      vertices: counts[i]!,
    })),
  };
  bakeOcclusion(mesh, occlusionDarkest);
  return mesh;
}

function bakeOcclusion(mesh: CarMesh, darkest: number): void {
  const { positions, normals, colours, levels } = mesh;
  const at = (from: Float32Array, i: number): Vec3 => [
    from[i * 3]!,
    from[i * 3 + 1]!,
    from[i * 3 + 2]!,
  ];
  const [finest] = levels;
  const triangles: Triangle[] = [];
  for (let t = 0; t < finest!.indices.length; t += 3) {
    const corner = (k: number) => {
      const id = finest!.indices[t + k]!;
      return { p: at(positions, id), n: at(normals, id), uv: [0, 0] as [number, number] };
    };
    triangles.push({ corners: [corner(0), corner(1), corner(2)], material: '', image: -1 });
  }
  const count = positions.length / 3;
  const points = Array.from({ length: count }, (_, i) => at(positions, i));
  const directions = Array.from({ length: count }, (_, i) => at(normals, i));
  skyAccess(triangles, points, directions).forEach((open, i) => {
    const light = darkest + (1 - darkest) * Math.min(1, open * 1.15);
    for (let c = 0; c < 3; c++) colours[i * 4 + c] = Math.round(colours[i * 4 + c]! * light);
  });
}
