// Cheap far LOD for parked cars: one 194-triangle silhouette per body kind (sedan / hatchback
// / van), drawn as thin instances with a shared vertex-coloured material and per-instance paint.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  CAR_DIMENSIONS,
  CAR_KINDS,
  CAR_PAINTS,
  carVertexData,
  type CarKind,
} from '../traffic/car-model';
import type { CarTransform } from './car-ground';
import { writeCarMatrix } from './car-ground';
import type { ParkedPlacement } from './parked-placement';

export interface FarParkedBucket {
  kind: CarKind;
  mesh: Mesh;
  placements: ParkedPlacement[];
  matrices: Float32Array;
  colors: Float32Array;
  visible: number;
}

export interface FarParkedLod {
  readonly buckets: FarParkedBucket[];
  rebuild(
    x: number,
    z: number,
    taken: ReadonlySet<number>,
    inRange: (placement: ParkedPlacement, x: number, z: number) => boolean,
  ): number;
  dispose(): void;
}

const FAR_MATERIAL_NAME = 'parked/far-car';

/** Deterministic paint slot for a far parked row (the row index is stable per package). */
export function farParkedPaint(index: number): number {
  return ((index % CAR_PAINTS.length) + CAR_PAINTS.length) % CAR_PAINTS.length;
}

/** Builds the three shared far-LOD thin-instance meshes (one draw call per body kind). */
export function createFarParkedLod(
  scene: Scene,
  placements: readonly ParkedPlacement[],
): FarParkedLod {
  const material = new StandardMaterial(FAR_MATERIAL_NAME, scene);
  material.diffuseColor = Color3.White();
  material.specularColor = Color3.Black();
  material.ambientColor = Color3.Black();
  material.emissiveColor = Color3.Black();
  material.backFaceCulling = false;
  const byKind = new Map<CarKind, ParkedPlacement[]>();
  for (const kind of CAR_KINDS) byKind.set(kind, []);
  for (const placement of placements) {
    const kind = placement.spec.kind;
    byKind.get(kind)?.push(placement);
  }
  const buckets: FarParkedBucket[] = [];
  for (const kind of CAR_KINDS) {
    const list = byKind.get(kind) ?? [];
    const mesh = new Mesh(`parked/far/${kind}`, scene);
    carVertexData(kind).applyToMesh(mesh);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.thinInstanceEnablePicking = false;
    mesh.doNotSyncBoundingInfo = true;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.freezeWorldMatrix();
    const matrices = new Float32Array(Math.max(1, list.length) * 16);
    for (let i = 0; i < matrices.length; i += 16) matrices[i + 15] = 1;
    const colors = new Float32Array(Math.max(1, list.length) * 4);
    for (let i = 0; i < colors.length; i += 4) colors[i + 3] = 1;
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
    mesh.thinInstanceSetBuffer('color', colors, 4, false);
    mesh.setEnabled(false);
    buckets.push({ kind, mesh, placements: list, matrices, colors, visible: 0 });
  }
  const transform: CarTransform = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    sx: 1,
    sy: 1,
    sz: 1,
  };
  return {
    buckets,
    rebuild(x, z, taken, inRange) {
      let total = 0;
      for (const bucket of buckets) {
        const dims = CAR_DIMENSIONS[bucket.kind];
        let visible = 0;
        for (const placement of bucket.placements) {
          if (taken.has(placement.index) || !inRange(placement, x, z)) continue;
          transform.x = placement.x;
          transform.y = placement.y;
          transform.z = placement.z;
          transform.yaw = placement.yaw;
          transform.pitch = placement.pitch;
          transform.roll = placement.roll;
          transform.sx = placement.width / dims.width;
          transform.sy = placement.sy;
          transform.sz = placement.length / dims.length;
          writeCarMatrix(bucket.matrices, visible, transform, true);
          const paint = CAR_PAINTS[farParkedPaint(placement.index)]!;
          const c = visible * 4;
          bucket.colors[c] = paint.r;
          bucket.colors[c + 1] = paint.g;
          bucket.colors[c + 2] = paint.b;
          bucket.colors[c + 3] = 1;
          visible++;
        }
        bucket.visible = visible;
        total += visible;
        if (visible > 0) {
          if (!bucket.mesh.isEnabled()) bucket.mesh.setEnabled(true);
          bucket.mesh.thinInstanceCount = visible;
          bucket.mesh.thinInstanceBufferUpdated('matrix');
          bucket.mesh.thinInstanceBufferUpdated('color');
        } else if (bucket.mesh.isEnabled()) {
          bucket.mesh.setEnabled(false);
        }
      }
      return total;
    },
    dispose() {
      for (const bucket of buckets) bucket.mesh.dispose(false, false);
      material.dispose(false, false);
    },
  };
}
