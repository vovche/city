// Takes triangles out of a tile mesh and puts them back. Only the index buffer changes: vertices
// can be shared with the next panel, and bounds, submeshes and materials must stay as they are.
import type { DataBuffer } from '@babylonjs/core/Buffers/dataBuffer';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { IndicesArray } from '@babylonjs/core/types';
import { raiseCasterRevision } from '../render/sun/caster-revision';
import type { PropPart } from './prop-objects';

interface Cut {
  /** The indices as loaded. They can be a view of a cached file: never written. */
  whole: IndicesArray;
  own: Uint16Array | Uint32Array;
}

export interface PieceSwitch {
  hide(part: PropPart<Mesh>): void;
  show(part: PropPart<Mesh>): void;
  /** Uploads what changed; once per frame. */
  flush(): void;
}

interface DynamicIndexEngine {
  updateDynamicIndexBuffer(buffer: DataBuffer, indices: IndicesArray): void;
}

export function createPieceSwitch(scene: Scene): PieceSwitch {
  const engine = scene.getEngine();
  const cuts = new WeakMap<Mesh, Cut>();
  const changed = new Set<Mesh>();

  const cutOf = (mesh: Mesh): Cut | null => {
    let cut = cuts.get(mesh);
    const whole = mesh.getIndices();
    if (cut || !whole || mesh.isDisposed()) return cut ?? null;
    const own = mesh.getTotalVertices() > 65535 ? new Uint32Array(whole) : new Uint16Array(whole);
    cuts.set(mesh, (cut = { whole, own }));
    return cut;
  };

  const write = ({ source, piece }: PropPart<Mesh>, visible: boolean): void => {
    const cut = cutOf(source.mesh);
    if (!cut) return;
    for (const t of piece.triangles)
      for (let c = 0; c < 3; c++) cut.own[t * 3 + c] = cut.whole[t * 3 + (visible ? c : 0)]!;
    changed.add(source.mesh);
  };

  return {
    hide(part) {
      if (part.hidden++ === 0) write(part, false);
    },
    show(part) {
      if (part.hidden > 0 && --part.hidden === 0) write(part, true);
    },
    flush() {
      if (!changed.size) return;
      let uploaded = false;
      for (const mesh of changed) {
        const buffer = mesh.isDisposed() ? null : mesh.geometry?.getIndexBuffer();
        if (!buffer) continue;
        (engine as unknown as DynamicIndexEngine).updateDynamicIndexBuffer(
          buffer,
          cuts.get(mesh)!.own,
        );
        uploaded = true;
      }
      changed.clear();
      if (uploaded) raiseCasterRevision(scene);
    },
  };
}
