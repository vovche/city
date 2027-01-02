// Collects pieces and writes them in the packed form of src/render/avatars/crowd-format.ts.
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import {
  VERTEX_BYTES,
  VERTEX_WORDS,
  type CrowdFileSizes,
  type PieceRange,
} from '../../../src/render/avatars/crowd-format';
import { packVertex } from '../../../src/render/avatars/crowd-vertex';
import { compact, type Piece, type Vertex } from './mesh-kit';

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
