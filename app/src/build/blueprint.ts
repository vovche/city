// Vertex-coloured, depth-independent blueprint batches. Geometry and materials
// stay attached across draft moves. Empty and unchanged layers do no GPU work.
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Constants } from '@babylonjs/core/Engines/constants';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { RENDER_GROUP, type HeightAt } from './paint-layers';
import { Ink } from './plan-ink';

export function inkMaterial(scene: Scene, name: string): StandardMaterial {
  const material = new StandardMaterial(name + '/mat', scene);
  material.disableLighting = true;
  material.emissiveColor = Color3.White();
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.depthFunction = Constants.ALWAYS;
  material.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND;
  return material;
}

// Babylon may retain a number[] or pack floats in a typed array. Avoid a second
// GPU upload for colours and topology that stayed identical across a move.
function sameValues(current: ArrayLike<number> | null, next: number[]): boolean {
  if (!current || current.length !== next.length) return false;
  const packed = current instanceof Float32Array;
  for (let i = 0; i < next.length; i++) {
    const value = next[i]!;
    if (current[i] !== (packed ? Math.fround(value) : value)) return false;
  }
  return true;
}

export class Blueprint {
  private mesh?: Mesh;
  private previous: unknown;
  private empty = true;
  constructor(
    private readonly scene: Scene,
    private readonly heightAt: HeightAt,
    private readonly name: string,
    private readonly order: number,
  ) {}

  show(on: boolean): void {
    this.mesh?.setEnabled(on && !this.empty);
  }

  draw(key: unknown, paint: (ink: Ink) => void): void {
    if (key !== undefined && key === this.previous) {
      this.show(true);
      return;
    }
    this.previous = key;
    const ink = new Ink(this.heightAt);
    paint(ink);
    this.empty = !ink.indices.length;
    if (this.empty) {
      this.show(false);
      return;
    }
    if (!this.mesh) {
      const mesh = new Mesh(this.name, this.scene);
      mesh.isPickable = false;
      mesh.applyFog = false;
      mesh.hasVertexAlpha = true;
      mesh.renderingGroupId = RENDER_GROUP;
      mesh.alphaIndex = this.order;
      mesh.material = inkMaterial(this.scene, this.name);
      this.mesh = mesh;
    }
    const mesh = this.mesh;
    // Most pointer moves keep the same vertex layout. Reuse the GPU allocations,
    // updating bounds and connectivity as well as position and colour.
    if (
      mesh.getTotalVertices() * 3 === ink.positions.length &&
      mesh.getTotalIndices() === ink.indices.length
    ) {
      mesh.updateVerticesData(VertexBuffer.PositionKind, ink.positions, true);
      if (!sameValues(mesh.getVerticesData(VertexBuffer.ColorKind), ink.colors))
        mesh.updateVerticesData(VertexBuffer.ColorKind, ink.colors);
      if (!sameValues(mesh.getIndices(), ink.indices)) mesh.updateIndices(ink.indices);
    } else {
      const data = new VertexData();
      data.positions = ink.positions;
      data.indices = ink.indices;
      data.colors = ink.colors;
      data.applyToMesh(mesh, true);
    }
    this.show(true);
  }

  dispose(): void {
    this.mesh?.dispose(false, true);
    this.mesh = undefined;
  }
}
