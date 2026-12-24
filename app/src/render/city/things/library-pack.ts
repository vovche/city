// Packs the parts of things.glb into the buffers of the layer. Pure, runs in the worker.
import type { PageLook } from '../page-format';
import type { SourcePart, TileSource } from '../page-source';
import {
  LEVEL_COUNT,
  PAINTED_BIT,
  PLACE_STEPS,
  UV_STEPS,
  VERTEX_BYTES,
  WEAR,
  type LibraryJson,
  type ThingLibrary,
  type ThingModel,
} from './library-types';

const FAR = '_far';
const MOST_VERTICES = 65536;

const wearOf = (material: string): number =>
  /^(metal|roof_seam|roof_metal)/.test(material)
    ? WEAR.metal
    : /^wood/.test(material)
      ? WEAR.wood
      : material.startsWith('glass_film')
        ? WEAR.film
        : WEAR.none;

/** A direction as two signed bytes: the corners of an octahedron folded flat. */
export function foldNormal(x: number, y: number, z: number): [number, number] {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / sum;
  let v = z / sum;
  if (y < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
  return [Math.round(u * 127), Math.round(v * 127)];
}

/** The same material in another paint: a row of the look table like any other. */
const repainted = (look: PageLook, hex: string): PageLook => ({
  ...look,
  name: `${look.name.slice(0, look.name.lastIndexOf('__'))}__${hex.replace('#', '')}`,
});

export function packLibrary({ parts, looks }: TileSource, json: LibraryJson): ThingLibrary {
  const all = [...looks];
  const byNode = new Map<string, SourcePart[]>();
  for (const part of parts) {
    const list = byNode.get(part.node);
    if (list) list.push(part);
    else byNode.set(part.node, [part]);
  }
  // Corners are shared inside a part only, so parts simply follow each other.
  const used = parts.map(part => usedVertices(part));
  const total = used.reduce((sum, { order }) => sum + order.length, 0);
  if (total > MOST_VERTICES) throw new Error(`The library has ${total} corners, 65536 fit`);
  const vertices = new ArrayBuffer(total * VERTEX_BYTES);
  const view = new DataView(vertices);
  const indices = new Uint16Array(parts.reduce((sum, part) => sum + part.indices.length, 0));
  let vertex = 0;
  let index = 0;

  function write(part: SourcePart, painted: boolean): void {
    const { order, renamed } = used[parts.indexOf(part)]!;
    const wear = wearOf(part.material);
    for (const [n, from] of order.entries()) {
      const o = (vertex + n) * VERTEX_BYTES;
      for (let k = 0; k < 3; k++)
        view.setInt16(o + k * 2, Math.round(part.positions[from * 3 + k]! * PLACE_STEPS), true);
      view.setInt16(o + 6, part.look + (painted ? PAINTED_BIT : 0), true);
      const [u, v] = foldNormal(
        part.normals[from * 3]!,
        part.normals[from * 3 + 1]!,
        part.normals[from * 3 + 2]!,
      );
      view.setInt8(o + 8, u);
      view.setInt8(o + 9, v);
      view.setUint8(o + 10, part.ambient?.[from] ?? 255);
      view.setUint8(o + 11, wear);
      view.setInt16(o + 12, Math.round((part.uv?.[from * 2] ?? 0) * UV_STEPS), true);
      view.setInt16(o + 14, Math.round((part.uv?.[from * 2 + 1] ?? 0) * UV_STEPS), true);
    }
    for (const from of part.indices) indices[index++] = vertex + renamed[from]!;
    vertex += order.length;
  }

  const models = Object.entries(json.things).map(([name, about]): ThingModel => {
    const first: number[] = [];
    const count: number[] = [];
    for (let level = 0; level < LEVEL_COUNT; level++) {
      const start = index;
      for (const part of byNode.get(level ? name + FAR : name) ?? [])
        write(part, part.material === about.paint);
      first.push(start);
      count.push(index - start);
    }
    const base = looks.find(look => look.name === about.paint);
    // The first paint is the one of the model.
    const paints = base
      ? (about.paints ?? []).slice(1).map(hex => all.push(repainted(base, hex)) - 1)
      : [];
    const box = [...about.box[0], ...about.box[1]] as const;
    const whole = [box[0], box[2], box[3], box[5]] as const;
    const solid = about.feel === 'solid' ? (about.solid ?? whole) : null;
    return { name, feel: about.feel, box, solid, first, count, paints };
  });
  return { vertices, indices, models, looks: all };
}

/** The corners a part uses, in the order of their first use, and their new numbers. */
function usedVertices({ indices, positions }: SourcePart): {
  order: number[];
  renamed: Int32Array;
} {
  const renamed = new Int32Array(positions.length / 3).fill(-1);
  const order: number[] = [];
  for (const from of indices) if (renamed[from] === -1) renamed[from] = order.push(from) - 1;
  return { order, renamed };
}
