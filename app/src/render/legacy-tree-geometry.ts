// Shared geometry helpers for runtime legacy-tree replacement: reads decoded Babylon vertex
// buffers, welds coincident vertices and returns connected components with world bounds.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { TreesManifest } from './volumetric-trees';

export type LegacyTreeRow = TreesManifest['trees'][number];

export interface Comp {
  tris: number;
  minx: number;
  maxx: number;
  miny: number;
  maxy: number;
  minz: number;
  maxz: number;
  cx: number;
  cz: number;
  material: string;
}

interface Geometry {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  indices: Uint32Array;
}

export function materialName(mesh: AbstractMesh): string {
  return mesh.material?.name ?? '';
}

export function hasTexture(mesh: AbstractMesh): boolean {
  const m = mesh.material as { albedoTexture?: unknown; diffuseTexture?: unknown } | null;
  return Boolean(m?.albedoTexture ?? m?.diffuseTexture);
}

export function isGrassClump(mesh: AbstractMesh): boolean {
  if (!mesh.isVerticesDataPresent(VertexBuffer.ColorKind)) return false;
  return !hasTexture(mesh);
}

function readGeometry(mesh: AbstractMesh): Geometry | null {
  const raw = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (!raw || raw.length < 9) return null;
  const source = raw instanceof Float32Array ? raw : Float32Array.from(raw);
  mesh.computeWorldMatrix(true);
  const m = mesh.getWorldMatrix().m;
  const count = source.length / 3;
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const z = new Float32Array(count);
  const m0 = m[0]!;
  const m1 = m[1]!;
  const m2 = m[2]!;
  const m4 = m[4]!;
  const m5 = m[5]!;
  const m6 = m[6]!;
  const m8 = m[8]!;
  const m9 = m[9]!;
  const m10 = m[10]!;
  const m12 = m[12]!;
  const m13 = m[13]!;
  const m14 = m[14]!;
  for (let i = 0; i < count; i++) {
    const px = source[i * 3]!;
    const py = source[i * 3 + 1]!;
    const pz = source[i * 3 + 2]!;
    x[i] = px * m0 + py * m4 + pz * m8 + m12;
    y[i] = px * m1 + py * m5 + pz * m9 + m13;
    z[i] = px * m2 + py * m6 + pz * m10 + m14;
  }
  const rawIdx = mesh.getIndices();
  let indices: Uint32Array;
  if (rawIdx && rawIdx.length >= 3) indices = Uint32Array.from(rawIdx);
  else {
    indices = new Uint32Array(count - (count % 3));
    for (let i = 0; i < indices.length; i++) indices[i] = i;
  }
  return { x, y, z, indices };
}

/** Welded connected components: one crown cone/octahedron or one trunk cylinder each. */
function componentsOf(geo: Geometry, material: string): Comp[] {
  const nv = geo.x.length;
  const idAt = new Map<string, number>();
  const weld = new Int32Array(nv);
  const px: number[] = [];
  const py: number[] = [];
  const pz: number[] = [];
  for (let v = 0; v < nv; v++) {
    const x = geo.x[v]!;
    const y = geo.y[v]!;
    const z = geo.z[v]!;
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
    let w = idAt.get(key);
    if (w === undefined) {
      w = px.length;
      idAt.set(key, w);
      px.push(x);
      py.push(y);
      pz.push(z);
    }
    weld[v] = w;
  }
  const nw = px.length;
  const parent = new Int32Array(nw);
  for (let i = 0; i < nw; i++) parent[i] = i;
  const find = (a: number): number => {
    let r = a;
    while (parent[r] !== r) {
      parent[r] = parent[parent[r]!]!;
      r = parent[r]!;
    }
    return r;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  const idx = geo.indices;
  for (let i = 0; i + 2 < idx.length; i += 3) {
    const a = weld[idx[i]!]!;
    const b = weld[idx[i + 1]!]!;
    const c = weld[idx[i + 2]!]!;
    union(a, b);
    union(a, c);
  }
  const byRoot = new Map<number, Comp>();
  const comps: Comp[] = [];
  for (let i = 0; i + 2 < idx.length; i += 3) {
    const a = weld[idx[i]!]!;
    const root = find(a);
    let comp = byRoot.get(root);
    if (!comp) {
      comp = {
        tris: 0,
        minx: Infinity,
        maxx: -Infinity,
        miny: Infinity,
        maxy: -Infinity,
        minz: Infinity,
        maxz: -Infinity,
        cx: 0,
        cz: 0,
        material,
      };
      byRoot.set(root, comp);
      comps.push(comp);
    }
    comp.tris++;
    for (let k = 0; k < 3; k++) {
      const v = weld[idx[i + k]!]!;
      const x = px[v]!;
      const y = py[v]!;
      const z = pz[v]!;
      if (x < comp.minx) comp.minx = x;
      if (x > comp.maxx) comp.maxx = x;
      if (y < comp.miny) comp.miny = y;
      if (y > comp.maxy) comp.maxy = y;
      if (z < comp.minz) comp.minz = z;
      if (z > comp.maxz) comp.maxz = z;
    }
  }
  for (const c of comps) {
    c.cx = (c.minx + c.maxx) / 2;
    c.cz = (c.minz + c.maxz) / 2;
  }
  return comps;
}

export function componentsFor(mesh: AbstractMesh): Comp[] {
  const geo = readGeometry(mesh);
  return geo ? componentsOf(geo, materialName(mesh)) : [];
}

export function yawFor(x: number, z: number): number {
  const raw = (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
  return (raw < 0 ? raw + 1 : raw) * Math.PI * 2;
}

export function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value;
}

export function treeRow(
  x: number,
  baseY: number,
  z: number,
  scale: number,
  speciesIndex: number,
  yaw = yawFor(x, z),
): LegacyTreeRow {
  return [x, baseY, z, scale, speciesIndex, yaw];
}
