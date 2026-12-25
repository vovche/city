// Reads what humans/export.py wrote for one body: dense geometry, one record per part.
import { readFileSync } from 'node:fs';
import type { Piece, Vec3, Vertex } from './mesh-kit';
import { join, smoothNormals } from './mesh-kit';

type Field = 'position' | 'index' | 'bones' | 'weights' | 'region' | 'tint' | 'mix' | 'shade';
type MeshRecord = Record<Field, number> & { material: string; vertices: number; triangles: number };

export interface DensePart {
  name: string;
  /** Everything but the eyes. */
  piece: Piece;
  eyes: Piece | null;
}
export interface DenseShape {
  /** Place of every bone in the body, m. */
  bones: Vec3[];
  parts: Map<string, DensePart>;
}

/** Steps per metre. */
const WELD_STEPS = 1e4;

/** Seams of the texture disappear, borders between colours stay. */
function readMesh(file: ArrayBuffer, record: MeshRecord): Piece {
  const { vertices: count, triangles } = record;
  const floats = (field: Field, n: number) => new Float32Array(file, record[field], count * n);
  const words = (field: Field, n: number) => new Uint32Array(file, record[field], count * n);
  const position = floats('position', 3);
  const weights = floats('weights', 3);
  const bones = words('bones', 3);
  const [region, tint] = [words('region', 1), words('tint', 1)];
  const [mix, shade] = [floats('mix', 1), floats('shade', 1)];
  const vertices: Vertex[] = [];
  const known = new Map<string, number>();
  const remap = Array.from({ length: count }, (_, i) => {
    const three = (from: ArrayLike<number>): Vec3 => [
      from[i * 3]!,
      from[i * 3 + 1]!,
      from[i * 3 + 2]!,
    ];
    const p = three(position);
    const key = `${region[i]}:${p.map(c => Math.round(c * WELD_STEPS)).join()}`;
    let at = known.get(key);
    if (at === undefined) {
      at = vertices.length;
      known.set(key, at);
      vertices.push({
        p,
        n: [0, 1, 0],
        bones: three(bones),
        weights: three(weights),
        region: region[i]!,
        tint: tint[i]!,
        mix: mix[i]!,
        shade: shade[i]!,
      });
    }
    return at;
  });
  const index = new Uint32Array(file, record.index, triangles * 3);
  const out: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [remap[index[t]!]!, remap[index[t + 1]!]!, remap[index[t + 2]!]!];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  return smoothNormals({ vertices, triangles: out });
}

export function readShape(dir: string, key: string): DenseShape {
  const bytes = readFileSync(`${dir}/${key}.bin`);
  const file = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer;
  const { rest, parts } = JSON.parse(readFileSync(`${dir}/${key}.json`, 'utf8')) as {
    rest: Vec3[];
    parts: { name: string; meshes: MeshRecord[] }[];
  };
  const read = (records: MeshRecord[]): Piece => join(...records.map(m => readMesh(file, m)));
  return {
    bones: rest,
    parts: new Map(
      parts.map(({ name, meshes }) => {
        const eyes = meshes.filter(m => m.material === 'eye');
        const piece = read(meshes.filter(m => m.material !== 'eye'));
        return [name, { name, piece, eyes: eyes.length > 0 ? read(eyes) : null }];
      }),
    ),
  };
}
