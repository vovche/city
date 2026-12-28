// WebGL 1 has no integer textures or gl_VertexID. Give each visible person an ordinary mesh
// and bind a view of their pose as uniforms on each draw. Only a new outfit or LOD needs unpacking.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Material } from '@babylonjs/core/Materials/material';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';
import { registerPerMeshPlugin, type PerMeshPlugin } from '../fast-draws';
import type { CrowdData } from './crowd-data';
import {
  ANCHOR_BASE,
  BOX_MIN,
  BOX_SIZE,
  MIX_STEPS,
  POSITION_STEPS,
  VERTEX_WORDS,
  WEIGHT_STEPS,
  type PieceRange,
} from './crowd-format';
import { CrowdPlugin, ROW_TEXELS, SECOND_HAND_BIT } from './crowd-material';
import type { CrowdRenderer } from './crowd-renderer';
import { createCrowdShadows } from './crowd-shadow';

class RowPlugin extends CrowdPlugin implements PerMeshPlugin {
  readonly poses = new Map<AbstractMesh, Float32Array>();

  constructor(material: Material) {
    super(material, null);
    registerPerMeshPlugin(material, this);
  }

  override getAttributes(attributes: string[]): void {
    attributes.push('bellBones', 'bellMix', 'bellSurface');
  }

  override getUniforms() {
    return { externalUniforms: ['bellPose'] };
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    part: SubMesh,
  ): void {
    this.bindMesh(ubo, scene, part);
  }

  readsMesh(part: SubMesh): boolean {
    return this.poses.has(part.getMesh());
  }

  bindMesh(_ubo: UniformBuffer, _scene: Scene, part: SubMesh): void {
    const pose = this.poses.get(part.getMesh());
    if (pose) part.effect?.setFloatArray4('bellPose', pose);
  }
}

interface Piece {
  range: PieceRange;
  secondHand: boolean;
}

interface Body {
  mesh: Mesh;
  drawn: Piece[];
  wanted: Piece[];
}

function dress(mesh: Mesh, pieces: Piece[], data: CrowdData): void {
  // A single outfit fits in 16 bits even when the file's global vertex numbers do not.
  const indices = new Uint16Array(pieces.reduce((sum, p) => sum + p.range.count, 0));
  const local = new Map<number, number>();
  let count = 0;
  for (const { range, secondHand } of pieces) {
    const hand = secondHand ? SECOND_HAND_BIT : 0;
    for (let i = range.first; i < range.first + range.count; i++) {
      const key = data.indices[i]! | hand;
      let id = local.get(key);
      if (id === undefined) {
        id = local.size;
        local.set(key, id);
      }
      indices[count++] = id;
    }
  }

  const rest = new Float32Array(local.size * 3);
  const bones = new Float32Array(local.size * 4);
  const mix = new Float32Array(local.size * 4);
  const surface = new Float32Array(local.size * 3);
  const { vertices } = data;
  for (const [key, id] of local) {
    const at = (key & ~SECOND_HAND_BIT) * VERTEX_WORDS;
    const x = vertices[at]!,
      y = vertices[at + 1]!,
      z = vertices[at + 2]!,
      w = vertices[at + 3]!;
    rest[id * 3] = BOX_MIN[0] + ((x & 65535) * BOX_SIZE) / POSITION_STEPS;
    rest[id * 3 + 1] = BOX_MIN[1] + ((x >>> 16) * BOX_SIZE) / POSITION_STEPS;
    rest[id * 3 + 2] = BOX_MIN[2] + ((y & 65535) * BOX_SIZE) / POSITION_STEPS;
    surface[id * 3] = ((y >>> 16) & 255) / 127.5 - 1;
    surface[id * 3 + 1] = (y >>> 24) / 127.5 - 1;
    surface[id * 3 + 2] = (w & 255) / 255;
    const first = z & 31;
    bones[id * 4] = first + (first >= ANCHOR_BASE && key & SECOND_HAND_BIT ? 1 : 0);
    bones[id * 4 + 1] = (z >>> 5) & 31;
    bones[id * 4 + 2] = (z >>> 10) & 31;
    bones[id * 4 + 3] = ((z >>> 15) & 31) | ((w >>> 14) & 32);
    mix[id * 4] = ((z >>> 20) & 63) / WEIGHT_STEPS;
    mix[id * 4 + 1] = (z >>> 26) / WEIGHT_STEPS;
    mix[id * 4 + 2] = ((w >>> 8) & 31) | ((w >>> 15) & 32);
    mix[id * 4 + 3] = ((w >>> 13) & 63) / MIX_STEPS;
  }
  mesh.setVerticesData('position', rest);
  mesh.setVerticesData('bellBones', bones, false, 4);
  mesh.setVerticesData('bellMix', mix, false, 4);
  mesh.setVerticesData('bellSurface', surface, false, 3);
  mesh.setIndices(indices);
}

export function createWebGL1Crowd(
  scene: Scene,
  data: CrowdData,
  material: Material,
  rows: Float32Array,
  rowCount: number,
): Omit<CrowdRenderer, 'rows' | 'setGround' | 'setLook'> {
  const plugin = new RowPlugin(material);
  const bodies: Body[] = [];
  function body(row: number): Body {
    if (bodies[row]) return bodies[row];
    const mesh = new Mesh(row ? `${material.name}-${row}` : material.name, scene);
    if (row) mesh.parent = bodies[0]!.mesh;
    mesh.material = material;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.doNotSyncBoundingInfo = true;
    mesh.receiveShadows = true;
    mesh.isVisible = false;
    mesh.freezeWorldMatrix();
    const at = row * ROW_TEXELS * 4;
    plugin.poses.set(mesh, rows.subarray(at, at + ROW_TEXELS * 4));
    return (bodies[row] = { mesh, drawn: [], wanted: [] });
  }
  const mesh = body(0).mesh;
  const shadows = createCrowdShadows(scene, rows, rowCount);
  return {
    mesh,
    shadows,
    setArt: texture => plugin.setArt(texture),
    uploadRows: (from, to) => shadows.uploadRows?.(from, to),
    // Near geometry is read directly from the decoded arrays in dress().
    uploadGeometry() {},
    beginList() {
      for (const body of bodies) if (body) body.wanted.length = 0;
    },
    add(range, row, secondHand = false) {
      body(row).wanted.push({ range, secondHand });
    },
    endList() {
      for (const body of bodies) {
        if (!body) continue;
        const { mesh, wanted, drawn } = body;
        mesh.isVisible = wanted.length > 0;
        if (!mesh.isVisible) continue;
        if (
          wanted.length === drawn.length &&
          wanted.every(
            (piece, i) =>
              piece.range === drawn[i]!.range && piece.secondHand === drawn[i]!.secondHand,
          )
        )
          continue;
        dress(mesh, wanted, data);
        body.drawn = wanted;
        body.wanted = drawn;
      }
    },
    dispose() {
      shadows.dispose();
      mesh.dispose();
      material.dispose();
    },
  };
}
