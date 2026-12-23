// Shared assertions for code that rebuilds meshes (merge/batch/convert).
// Full checklist: docs/render-geometry.md. Regression anchor: F7 (2026-11-09),
// when merged outdoor batches lost side orientation (vanished plaza) and face
// data (see-through notebook tops).
//
// The source side is a snapshot taken through the production boundary (real
// NullEngine meshes) BEFORE the rebuild runs: removed sources are disposed and
// cannot be read afterwards.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';

/** Quantization for normal-direction comparison (float32 rounding, not lighting). */
const NORMAL_DECIMALS = 3;
/** Unit-length tolerance for rebuilt normals (float32 rounding, not lighting). */
const NORMAL_LENGTH_EPS = 1e-3;
/** Bounds comparison slack in metres (float32 vertex copies are exact or near). */
const BOUNDS_EPS_M = 1e-3;
/** Material cutoff comparison slack (values are copied verbatim). */
const CUTOFF_EPS = 1e-6;

export interface MeshMaterialFlags {
  backFaceCulling: boolean;
  transparencyMode: number | null;
  alphaCutOff: number;
  useAlphaFromDiffuseTexture: boolean;
}

/** World-space renderability facts of one source mesh, taken before rebuild. */
export interface MeshSnapshot {
  name: string;
  sideOrientation: number;
  /** World-space positions (source world transform already baked in). */
  positions: Float32Array;
  /** World-space normals, parallel to positions. */
  normals: Float32Array;
  hasUV: boolean;
  hasUV2: boolean;
  hasColors: boolean;
  minimum: [number, number, number];
  maximum: [number, number, number];
  material: MeshMaterialFlags | null;
}

export interface AssertRebuiltMeshOptions {
  /** Defaults to the source orientation; mixed-orientation batches must not exist. */
  sideOrientation?: number;
  /** Expected UV/UV2/COLOR_0 presence; each defaults to the source presence. */
  uv?: boolean;
  uv2?: boolean;
  colors?: boolean;
  /** Compare material flags when both sides carry a StandardMaterial. Default true. */
  carryMaterial?: boolean;
  /** Every source normal direction must survive in the rebuilt mesh. Default true. */
  normalsPreserved?: boolean;
  /** Checked only when specified (effect meshes must pass false). */
  isPickable?: boolean;
  /** Static batches bake world vertices and freeze. Default true. */
  frozenWorldMatrix?: boolean;
}

function fail(what: string): never {
  throw new Error(`assertRebuiltMesh: ${what}`);
}

function readKind(mesh: Mesh, kind: string): Float32Array | null {
  const data = mesh.getVerticesData(kind);
  return data ? Float32Array.from(data) : null;
}

/** Captures the source facts a rebuild must preserve. Reads live mesh data. */
export function snapshotMesh(source: Mesh): MeshSnapshot {
  source.computeWorldMatrix(true);
  const extracted = VertexData.ExtractFromMesh(source, false, true);
  extracted.transform(source.getWorldMatrix());
  const positions = extracted.positions ? Float32Array.from(extracted.positions) : null;
  const normals = extracted.normals ? Float32Array.from(extracted.normals) : null;
  if (!positions || positions.length === 0) fail(`${source.name} has no positions to preserve`);
  if (!normals || normals.length !== positions.length) {
    fail(`${source.name} has no normals parallel to its positions`);
  }
  const minimum: [number, number, number] = [Infinity, Infinity, Infinity];
  const maximum: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[i + axis]!;
      if (axis === 0) {
        if (value < minimum[0]) minimum[0] = value;
        if (value > maximum[0]) maximum[0] = value;
      } else if (axis === 1) {
        if (value < minimum[1]) minimum[1] = value;
        if (value > maximum[1]) maximum[1] = value;
      } else {
        if (value < minimum[2]) minimum[2] = value;
        if (value > maximum[2]) maximum[2] = value;
      }
    }
  }
  const material = source.material;
  return {
    name: source.name,
    sideOrientation: source.sideOrientation,
    positions,
    normals,
    hasUV: source.isVerticesDataPresent(VertexBuffer.UVKind),
    hasUV2: source.isVerticesDataPresent(VertexBuffer.UV2Kind),
    hasColors: source.isVerticesDataPresent(VertexBuffer.ColorKind),
    minimum,
    maximum,
    material:
      material instanceof StandardMaterial
        ? {
            backFaceCulling: material.backFaceCulling,
            transparencyMode: material.transparencyMode,
            alphaCutOff: material.alphaCutOff,
            useAlphaFromDiffuseTexture: material.useAlphaFromDiffuseTexture,
          }
        : null,
  };
}

function checkFinitePositions(rebuilt: Mesh): Float32Array {
  if (rebuilt.isDisposed()) fail('rebuilt mesh is disposed');
  const positions = readKind(rebuilt, VertexBuffer.PositionKind);
  if (!positions || positions.length === 0) fail(`${rebuilt.name} has no positions`);
  for (let i = 0; i < positions.length; i++) {
    if (!Number.isFinite(positions[i])) fail(`${rebuilt.name} position ${i} is not finite`);
  }
  return positions;
}

function checkNormals(rebuilt: Mesh, positions: Float32Array): Float32Array {
  const normals = readKind(rebuilt, VertexBuffer.NormalKind);
  if (!normals || normals.length !== positions.length) {
    fail(`${rebuilt.name} lost its normals (${normals?.length ?? 0} vs ${positions.length})`);
  }
  for (let i = 0; i < normals.length; i += 3) {
    const x = normals[i]!;
    const y = normals[i + 1]!;
    const z = normals[i + 2]!;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
      fail(`${rebuilt.name} normal ${i / 3} is not finite`);
    }
    if (Math.abs(Math.hypot(x, y, z) - 1) > NORMAL_LENGTH_EPS) {
      fail(`${rebuilt.name} normal ${i / 3} is not unit-length`);
    }
  }
  return normals;
}

function checkIndices(rebuilt: Mesh, vertexCount: number): void {
  const indices = rebuilt.getIndices();
  if (!indices) return;
  for (let i = 0; i < indices.length; i++) {
    const index = indices[i]!;
    if (!Number.isInteger(index) || index < 0 || index >= vertexCount) {
      fail(`${rebuilt.name} index ${i} points outside its vertices`);
    }
  }
}

function checkNormalsPreserved(
  source: MeshSnapshot,
  rebuiltName: string,
  normals: Float32Array,
): void {
  // Multiset match: a merge concatenates vertices, so every source normal
  // direction must survive at least as many times as the source used it.
  // Corrupting or dropping even one vertex normal breaks the counts.
  const key = (x: number, y: number, z: number): string =>
    `${x.toFixed(NORMAL_DECIMALS)},${y.toFixed(NORMAL_DECIMALS)},${z.toFixed(NORMAL_DECIMALS)}`;
  const remaining = new Map<string, number>();
  for (let r = 0; r < normals.length; r += 3) {
    const direction = key(normals[r]!, normals[r + 1]!, normals[r + 2]!);
    remaining.set(direction, (remaining.get(direction) ?? 0) + 1);
  }
  for (let s = 0; s < source.normals.length; s += 3) {
    const direction = key(source.normals[s]!, source.normals[s + 1]!, source.normals[s + 2]!);
    const left = (remaining.get(direction) ?? 0) - 1;
    if (left < 0)
      fail(`${rebuiltName} lost the normal direction of ${source.name} vertex ${s / 3}`);
    remaining.set(direction, left);
  }
}

function checkBounds(source: MeshSnapshot, rebuilt: Mesh, positions: Float32Array): void {
  const minimum: [number, number, number] = [Infinity, Infinity, Infinity];
  const maximum: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!;
    const y = positions[i + 1]!;
    const z = positions[i + 2]!;
    if (x < minimum[0]) minimum[0] = x;
    if (y < minimum[1]) minimum[1] = y;
    if (z < minimum[2]) minimum[2] = z;
    if (x > maximum[0]) maximum[0] = x;
    if (y > maximum[1]) maximum[1] = y;
    if (z > maximum[2]) maximum[2] = z;
  }
  // Recomputed straight from the vertices: stale bounding info (missing
  // refreshBoundingInfo) shows up as a mismatch here.
  const box = rebuilt.getBoundingInfo().boundingBox;
  for (let axis = 0; axis < 3; axis++) {
    const low = axis === 0 ? box.minimum.x : axis === 1 ? box.minimum.y : box.minimum.z;
    const high = axis === 0 ? box.maximum.x : axis === 1 ? box.maximum.y : box.maximum.z;
    if (
      Math.abs(low - minimum[axis]!) > BOUNDS_EPS_M ||
      Math.abs(high - maximum[axis]!) > BOUNDS_EPS_M
    ) {
      fail(`${rebuilt.name} bounding info is stale on axis ${axis}`);
    }
    if (source.minimum[axis]! < low - BOUNDS_EPS_M || source.maximum[axis]! > high + BOUNDS_EPS_M) {
      fail(`${rebuilt.name} bounds do not contain ${source.name}`);
    }
  }
  const sphere = rebuilt.getBoundingInfo().boundingSphere;
  const center = sphere.centerWorld;
  if (
    !Number.isFinite(sphere.radius) ||
    !Number.isFinite(center.x) ||
    !Number.isFinite(center.y) ||
    !Number.isFinite(center.z)
  ) {
    fail(`${rebuilt.name} bounding sphere is not finite`);
  }
  for (let i = 0; i < positions.length; i += 3) {
    const dx = positions[i]! - sphere.centerWorld.x;
    const dy = positions[i + 1]! - sphere.centerWorld.y;
    const dz = positions[i + 2]! - sphere.centerWorld.z;
    if (Math.hypot(dx, dy, dz) > sphere.radius + BOUNDS_EPS_M) {
      fail(`${rebuilt.name} bounding sphere misses vertex ${i / 3}`);
    }
  }
}

function checkMaterial(source: MeshSnapshot, rebuilt: Mesh): void {
  if (source.material === null) return;
  const material = rebuilt.material;
  if (!(material instanceof StandardMaterial)) {
    fail(`${rebuilt.name} lost the StandardMaterial of ${source.name}`);
  }
  const want = source.material;
  const mismatches: string[] = [];
  if (material.backFaceCulling !== want.backFaceCulling) mismatches.push('backFaceCulling');
  if (material.transparencyMode !== want.transparencyMode) mismatches.push('transparencyMode');
  if (Math.abs(material.alphaCutOff - want.alphaCutOff) > CUTOFF_EPS)
    mismatches.push('alphaCutOff');
  if (material.useAlphaFromDiffuseTexture !== want.useAlphaFromDiffuseTexture) {
    mismatches.push('useAlphaFromDiffuseTexture');
  }
  if (mismatches.length > 0)
    fail(`${rebuilt.name} dropped material flags: ${mismatches.join(', ')}`);
}

/**
 * Verifies that a rebuilt mesh kept everything its source needs for rendering:
 * orientation, normals, attribute presence, fresh bounds, material flags.
 * Accepts a live source mesh or a pre-rebuild snapshot (disposed sources
 * cannot be read, so snapshot before the rebuild runs).
 */
export function assertRebuiltMesh(
  source: Mesh | MeshSnapshot,
  rebuilt: Mesh,
  options: AssertRebuiltMeshOptions = {},
): void {
  const snapshot = 'positions' in source ? source : snapshotMesh(source);
  const positions = checkFinitePositions(rebuilt);
  const normals = checkNormals(rebuilt, positions);
  checkIndices(rebuilt, positions.length / 3);

  const orientation = options.sideOrientation ?? snapshot.sideOrientation;
  if (rebuilt.sideOrientation !== orientation) {
    fail(`${rebuilt.name} sideOrientation ${rebuilt.sideOrientation} !== ${orientation}`);
  }
  for (const [kind, label, expected] of [
    [VertexBuffer.UVKind, 'UV', options.uv ?? snapshot.hasUV],
    [VertexBuffer.UV2Kind, 'UV2', options.uv2 ?? snapshot.hasUV2],
    [VertexBuffer.ColorKind, 'COLOR', options.colors ?? snapshot.hasColors],
  ] as const) {
    if (rebuilt.isVerticesDataPresent(kind) !== expected) {
      fail(`${rebuilt.name} ${label} presence changed (expected ${expected})`);
    }
  }
  if (options.normalsPreserved !== false) checkNormalsPreserved(snapshot, rebuilt.name, normals);
  checkBounds(snapshot, rebuilt, positions);
  if (options.carryMaterial !== false) checkMaterial(snapshot, rebuilt);
  if (options.isPickable !== undefined && rebuilt.isPickable !== options.isPickable) {
    fail(`${rebuilt.name} isPickable is ${rebuilt.isPickable}, expected ${options.isPickable}`);
  }
  if (options.frozenWorldMatrix !== false && !rebuilt.isWorldMatrixFrozen) {
    fail(`${rebuilt.name} world matrix is not frozen`);
  }
}
