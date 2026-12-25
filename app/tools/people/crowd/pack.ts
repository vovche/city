// Collects pieces and writes them in the packed form of src/render/avatars/crowd-format.ts.
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import {
  BOX_MIN,
  BOX_SIZE,
  MIX_STEPS,
  POSITION_STEPS,
  VERTEX_BYTES,
  VERTEX_WORDS,
  WEIGHT_STEPS,
  type CrowdFileSizes,
  type PieceRange,
} from '../../../src/render/avatars/crowd-format';
import { clamp01, compact, type Piece, type Vertex } from './mesh-kit';

/** Octahedral normal, 8 bits per axis. */
function packNormal([x, y, z]: Vertex['n']): number {
  const k = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
  let [u, v] = [x * k, y * k];
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
  const byte = (c: number): number => Math.round((c * 0.5 + 0.5) * 255);
  return byte(u) | (byte(v) << 8);
}

function packVertex(v: Vertex, out: Uint32Array, at: number): void {
  const [x, y, z] = v.p.map((c, i) => {
    const t = (c - BOX_MIN[i]!) / BOX_SIZE;
    if (t < 0 || t > 1) throw new Error(`vertex outside the box: ${v.p.join()}`);
    return Math.round(t * POSITION_STEPS);
  }) as [number, number, number];
  const [w0, w1] = v.weights.map(w => Math.round(clamp01(w) * WEIGHT_STEPS)) as [number, number];
  const [b0, b1, b2] = v.bones;
  out[at] = x | (y << 16);
  out[at + 1] = z | (packNormal(v.n) << 16);
  out[at + 2] =
    b0 |
    (b1 << 5) |
    (b2 << 10) |
    (v.region << 15) |
    (w0 << 20) |
    (Math.min(w1, WEIGHT_STEPS - w0) << 26);
  out[at + 3] =
    Math.round(clamp01(v.shade) * 255) |
    ((v.tint ?? 0) << 8) |
    (Math.round(clamp01(v.mix ?? 0) * MIX_STEPS) << 13);
}

export interface Packer {
  add(piece: Piece): PieceRange;
  finish(): { sizes: CrowdFileSizes; vertices: Uint8Array; indices: Uint8Array };
}

/** Vertices and indices are numbered from the given starts. */
export function createPacker(firstVertex: number, firstIndex: number): Packer {
  const words: number[] = [];
  const indices: number[] = [];
  return {
    add(source) {
      const piece = compact(source);
      const order = new Uint32Array(piece.triangles);
      const [remap, count] = MeshoptEncoder.reorderMesh(order, true, true);
      const vertices: Vertex[] = [];
      piece.vertices.forEach((v, i) => {
        if (remap[i]! < count) vertices[remap[i]!] = v;
      });
      const base = firstVertex + words.length / VERTEX_WORDS;
      const packed = new Uint32Array(vertices.length * VERTEX_WORDS);
      vertices.forEach((v, i) => packVertex(v, packed, i * VERTEX_WORDS));
      for (const word of packed) words.push(word);
      const first = firstIndex + indices.length;
      for (const i of order) indices.push(base + i);
      return { first, count: order.length };
    },
    finish() {
      const vertexCount = words.length / VERTEX_WORDS;
      const vertices = MeshoptEncoder.encodeVertexBuffer(
        new Uint8Array(new Uint32Array(words).buffer),
        vertexCount,
        VERTEX_BYTES,
      );
      const encoded = MeshoptEncoder.encodeIndexBuffer(
        new Uint8Array(new Uint32Array(indices).buffer),
        indices.length,
        4,
      );
      return {
        sizes: {
          vertices: vertexCount,
          indices: indices.length,
          vertexBytes: vertices.length,
          indexBytes: encoded.length,
        },
        vertices,
        indices: encoded,
      };
    },
  };
}
