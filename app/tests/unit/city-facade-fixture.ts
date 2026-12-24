// Five invented blocks in the materials of the facade contract (facade-contract.ts), as a small
// GLB: every style and every kind of side once, plain floats, metres, y up. The same bytes serve
// the unit tests and, put into a tile, the pictures of the wall shader.
import {
  FACADE_KIND,
  facadeU,
  facadeV,
  type FacadeKind,
  type FacadeStyle,
} from '../../src/render/city/facade-contract';

interface Block {
  style: FacadeStyle;
  hex: string;
  bays: number;
  bayM: number;
  deepBays: number;
  floors: number;
  floorM: number;
  /** Kinds of the front, the back and the short sides; ground: of the front's first floor. */
  front: FacadeKind;
  back: FacadeKind;
  side: FacadeKind;
  ground?: FacadeKind;
}

const K = FACADE_KIND;
export const FACADE_BLOCKS: readonly Block[] = [
  {
    style: 'panel',
    hex: 'ffffff',
    bays: 8,
    bayM: 3.2,
    deepBays: 4,
    floors: 9,
    floorM: 2.8,
    front: K.stairs,
    back: K.loggias,
    side: K.blind,
  },
  {
    style: 'brick',
    hex: 'ffffff',
    bays: 6,
    bayM: 3.2,
    deepBays: 4,
    floors: 5,
    floorM: 3,
    front: K.windows,
    back: K.loggias,
    side: K.windows,
    ground: K.shop,
  },
  {
    style: 'silicate',
    hex: 'ffffff',
    bays: 6,
    bayM: 3,
    deepBays: 4,
    floors: 3,
    floorM: 3.3,
    front: K.civic,
    back: K.stairs,
    side: K.civic,
  },
  {
    style: 'plaster',
    hex: 'd9b98a',
    bays: 5,
    bayM: 3,
    deepBays: 3,
    floors: 2,
    floorM: 3,
    front: K.windows,
    back: K.windows,
    side: K.blind,
  },
  {
    style: 'hall',
    hex: 'b9c3c6',
    bays: 4,
    bayM: 6,
    deepBays: 2,
    floors: 2,
    floorM: 3.2,
    front: K.hall,
    back: K.hall,
    side: K.blind,
  },
];
export const GAP_M = 7;
const PLINTH_M = 0.6;

interface Mesh {
  positions: number[];
  normals: number[];
  uv: number[];
  indices: number[];
}

/** One side from its left lower corner, seen from outside; across: to its right. */
function side(
  mesh: Mesh,
  from: readonly [number, number, number],
  across: readonly [number, number],
  wide: number,
  high: number,
  uv: readonly [left: number, right: number, low: number, top: number],
): void {
  const first = mesh.positions.length / 3;
  for (const [a, b] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ] as const) {
    mesh.positions.push(
      from[0] + across[0] * wide * a,
      from[1] + high * b,
      from[2] + across[1] * wide * a,
    );
    mesh.normals.push(-across[1], 0, across[0]);
    mesh.uv.push(a ? uv[1] : uv[0], b ? uv[3] : uv[2]);
  }
  mesh.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

function blockMeshes(block: Block, x: number): Map<string, Mesh> {
  const wall: Mesh = { positions: [], normals: [], uv: [], indices: [] };
  const roof: Mesh = { positions: [], normals: [], uv: [], indices: [] };
  const wide = block.bays * block.bayM;
  const deep = block.deepBays * block.bayM;
  const top = block.floors * block.floorM;
  const add = (
    from: readonly [number, number],
    across: readonly [number, number],
    bays: number,
    kind: FacadeKind,
    low: number,
    high: number,
  ): void =>
    side(
      wall,
      [from[0], low * block.floorM, from[1]],
      across,
      bays * block.bayM,
      (high - low) * block.floorM,
      [facadeU(kind, 0), facadeU(kind, bays), facadeV(low), facadeV(high)],
    );
  const foot = -PLINTH_M / block.floorM;
  if (block.ground !== undefined) add([x, 0], [1, 0], block.bays, block.ground, foot, 1);
  add([x, 0], [1, 0], block.bays, block.front, block.ground === undefined ? foot : 1, block.floors);
  add([x + wide, -deep], [-1, 0], block.bays, block.back, foot, block.floors);
  add([x + wide, 0], [0, -1], block.deepBays, block.side, foot, block.floors);
  add([x, -deep], [0, 1], block.deepBays, block.side, foot, block.floors);
  roof.positions.push(x, top, 0, x + wide, top, 0, x + wide, top, -deep, x, top, -deep);
  roof.normals.push(...[0, 1, 2, 3].flatMap(() => [0, 1, 0]));
  roof.uv.push(0, 0, wide, 0, wide, deep, 0, deep);
  roof.indices.push(0, 1, 2, 0, 2, 3);
  return new Map([
    [`facade_${block.style}__${block.hex}`, wall],
    ['roof_felt__ffffff', roof],
  ]);
}

const COMPONENT = { float: 5126, short: 5123 } as const;

/** The blocks side by side along x, their fronts to +z, as GLB bytes. */
export function facadeGlb(): Uint8Array {
  const chunks: Uint8Array[] = [];
  let length = 0;
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [] as number[] }],
    nodes: [] as object[],
    meshes: [] as object[],
    materials: [] as object[],
    accessors: [] as object[],
    bufferViews: [] as object[],
    buffers: [{ byteLength: 0 }],
  };
  const accessor = (values: Float32Array | Uint16Array, type: string, bounds?: object): number => {
    const bytes = new Uint8Array(Math.ceil(values.byteLength / 4) * 4);
    bytes.set(new Uint8Array(values.buffer, values.byteOffset, values.byteLength));
    json.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: values.byteLength });
    chunks.push(bytes);
    length += bytes.length;
    const sizes: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3 };
    return (
      json.accessors.push({
        bufferView: json.bufferViews.length - 1,
        componentType: values instanceof Float32Array ? COMPONENT.float : COMPONENT.short,
        count: values.length / sizes[type]!,
        type,
        ...bounds,
      }) - 1
    );
  };
  let x = 0;
  for (const block of FACADE_BLOCKS) {
    for (const [name, mesh] of blockMeshes(block, x)) {
      const axis = (k: number): number[] => mesh.positions.filter((_, i) => i % 3 === k);
      const bounds = {
        min: [0, 1, 2].map(k => Math.min(...axis(k))),
        max: [0, 1, 2].map(k => Math.max(...axis(k))),
      };
      const primitive = {
        attributes: {
          POSITION: accessor(Float32Array.from(mesh.positions), 'VEC3', bounds),
          NORMAL: accessor(Float32Array.from(mesh.normals), 'VEC3'),
          TEXCOORD_0: accessor(Float32Array.from(mesh.uv), 'VEC2'),
        },
        indices: accessor(Uint16Array.from(mesh.indices), 'SCALAR'),
        material:
          json.materials.push({
            name,
            pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.88 },
          }) - 1,
      };
      const node =
        json.nodes.push({
          name: `${block.style}-${name}`,
          mesh: json.meshes.push({ primitives: [primitive] }) - 1,
        }) - 1;
      json.scenes[0]!.nodes.push(node);
    }
    x += block.bays * block.bayM + GAP_M;
  }
  json.buffers[0]!.byteLength = length;
  const text = new TextEncoder().encode(JSON.stringify(json));
  const head = Math.ceil(text.length / 4) * 4;
  const glb = new Uint8Array(12 + 8 + head + 8 + length).fill(0x20);
  const view = new DataView(glb.buffer);
  [0x46546c67, 2, glb.length, head, 0x4e4f534a].forEach((word, i) =>
    view.setUint32(i * 4, word, true),
  );
  glb.set(text, 20);
  view.setUint32(20 + head, length, true);
  view.setUint32(24 + head, 0x004e4942, true);
  let at = 28 + head;
  for (const bytes of chunks) {
    glb.set(bytes, at);
    at += bytes.length;
  }
  return glb;
}
