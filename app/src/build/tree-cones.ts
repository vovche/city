// One shared faceted cone, one transform and palette colour per newly planted tree.
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { inkMaterial } from './blueprint';
import { disc } from './geometry';
import { OUTLINE_LIFT_M, RENDER_GROUP, type HeightAt } from './paint-layers';
import { treeSwatch } from './palette';
import type { TreeEdit } from './session';

const SIDES = 9;
const CANOPY_HEIGHT_RATIO = 3.5;

function cone(scene: Scene): Mesh {
  const mesh = new Mesh('edit/tree', scene);
  mesh.isPickable = false;
  mesh.applyFog = false;
  mesh.renderingGroupId = RENDER_GROUP;
  mesh.alphaIndex = -4;
  mesh.material = inkMaterial(scene, mesh.name);
  mesh.thinInstanceEnablePicking = false;
  const positions: number[] = [],
    indices: number[] = [],
    colors: number[] = [];
  const ring = disc(0, 0, 1, SIDES);
  for (let i = 0; i < SIDES; i++) {
    const a = ring[i]!,
      b = ring[(i + 1) % SIDES]!;
    const light = 0.85 + 0.2 * a[0];
    positions.push(a[0], 0, a[1], b[0], 0, b[1], 0, 1, 0);
    for (const k of [light, light, 1.3]) colors.push(k, k, k, 1);
    indices.push(3 * i, 3 * i + 1, 3 * i + 2);
  }
  const shape = new VertexData();
  shape.positions = positions;
  shape.indices = indices;
  shape.colors = colors;
  shape.applyToMesh(mesh);
  return mesh;
}

export class TreeCones {
  private mesh?: Mesh;
  private key = '';
  constructor(
    private readonly scene: Scene,
    private readonly heightAt: HeightAt,
  ) {}

  set(key: string, trees: readonly Pick<TreeEdit, 'x' | 'z' | 'kind'>[]): void {
    if (key === this.key) return;
    this.key = key;
    if (trees.length === 0) {
      this.mesh?.setEnabled(false);
      return;
    }
    const mesh = (this.mesh ??= cone(this.scene));
    const matrices = new Float32Array(16 * trees.length);
    const colors = new Float32Array(4 * trees.length);
    trees.forEach(({ x, z, kind }, i) => {
      const swatch = treeSwatch(kind);
      const r = swatch?.radius ?? 2;
      const tint = Color3.FromHexString(swatch?.hex ?? '#258c57');
      matrices.set(
        [
          r,
          0,
          0,
          0,
          0,
          r * CANOPY_HEIGHT_RATIO,
          0,
          0,
          0,
          0,
          r,
          0,
          x,
          this.heightAt(x, z) + OUTLINE_LIFT_M,
          z,
          1,
        ],
        16 * i,
      );
      colors.set([tint.r, tint.g, tint.b, 1], 4 * i);
    });
    mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
    mesh.thinInstanceSetBuffer('color', colors, 4, true);
    mesh.setEnabled(true);
  }

  dispose(): void {
    this.mesh?.dispose(false, true);
  }
}
