/** One thin-instanced mesh per detail cell: created on demand, filled from the visible patches. */
import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { layerBit } from '../layers';
import { DETAILS, PATCH_M, type Placement } from './detail-field';
import { overlaps, type Tile } from './detail-tiles';
import type { CityArt } from './textures';

/** Per cell; a type has four. */
const CAPACITY = 1000;
const FLOATS_PER_MATRIX = 16;
/** Depth bias pulling decals in front of the road (polygon offset factor and units). */
const DECAL_Z_OFFSET = -2;
const DECAL_Z_OFFSET_UNITS = -4;
/** Texture alpha below which a card pixel is discarded. */
const CARD_ALPHA_CUTOFF = 0.35;
/** Lift decals off the asphalt; sink cards so slopes leave no gap. */
const DECAL_LIFT_M = 0.012;
const CARD_SINK_M = 0.03;
/** Ragged view edge: minimum share of the radius, added span, and rank scrambler (unitless). */
const EDGE_MIN_RATIO = 0.8;
const EDGE_SPAN_RATIO = 0.2;
const EDGE_RANK_SCRAMBLE = 7.31;
/** An unused batch is released this many view radii from where it was last seen. */
const RELEASE_RADII = 2;

export interface Patch {
  px: number;
  pz: number;
  items: Placement[];
}

interface Draw {
  mesh: Mesh;
  material: StandardMaterial;
  data: Float32Array;
  release: () => void;
  textured: boolean;
  count: number;
  /** Camera position at the last commit that showed it. */
  usedX: number;
  usedZ: number;
}

/** Two crossed cards, or one flat quad. UV (0,0) is the top left of the source image. */
function geometry(flat: boolean, metres: number, [u, v]: [number, number]) {
  const positions: number[] = [];
  const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  const indices = [0, 1, 2, 0, 2, 3];
  if (flat) {
    const h = metres / 2;
    positions.push(-h, 0, h, h, 0, h, h, 0, -h, -h, 0, -h);
  } else {
    const left = -u * metres,
      right = (1 - u) * metres,
      top = v * metres,
      bottom = -(1 - v) * metres;
    positions.push(left, top, 0, right, top, 0, right, bottom, 0, left, bottom, 0);
    positions.push(0, top, left, 0, top, right, 0, bottom, right, 0, bottom, left);
    uvs.push(...uvs);
    indices.push(4, 5, 6, 4, 6, 7);
  }
  const data = new VertexData();
  data.positions = positions;
  data.uvs = uvs;
  data.indices = indices;
  // Light foliage like the ground it grows from, from either side.
  data.normals = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
  return data;
}

export function createDetailBatches(scene: Scene, art: CityArt) {
  const draws: (Draw | undefined)[] = DETAILS.map(() => undefined);

  function draw(i: number): Draw | undefined {
    if (draws[i]) return draws[i];
    const { key, flat } = DETAILS[i]!;
    const entry = art.catalog.textures[key];
    if (!entry?.metres || !entry.pivotUV) return;
    const mesh = new Mesh('city-detail/' + key, scene);
    geometry(flat, entry.metres, entry.pivotUV).applyToMesh(mesh);
    const layer = flat ? 'roads' : 'ground';
    mesh.metadata = { cityLayer: layer };
    // The layer system classifies only next frame; a hidden layer must not flash.
    mesh.layerMask = layerBit(layer);
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.doNotSyncBoundingInfo = true;
    mesh.freezeWorldMatrix();
    mesh.setEnabled(false);
    const material = new StandardMaterial('city-detail/' + key, scene);
    material.specularColor = Color3.Black();
    material.backFaceCulling = false;
    material.twoSidedLighting = false;
    material.useAlphaFromDiffuseTexture = true;
    if (flat) {
      material.transparencyMode = Material.MATERIAL_ALPHABLEND;
      material.disableDepthWrite = true;
      material.zOffset = DECAL_Z_OFFSET;
      material.zOffsetUnits = DECAL_Z_OFFSET_UNITS;
    } else {
      material.transparencyMode = Material.MATERIAL_ALPHATEST;
      material.alphaCutOff = CARD_ALPHA_CUTOFF;
    }
    mesh.material = material;
    const data = new Float32Array(CAPACITY * FLOATS_PER_MATRIX);
    mesh.thinInstanceSetBuffer('matrix', data, FLOATS_PER_MATRIX, false);
    mesh.thinInstanceCount = 0;
    const out: Draw = {
      mesh,
      material,
      data,
      release: () => {},
      textured: false,
      count: 0,
      usedX: 0,
      usedZ: 0,
    };
    draws[i] = out;
    // Loads only once something of this kind is in view.
    out.release = art.watch(key, texture => {
      texture.hasAlpha = true;
      material.diffuseTexture = texture;
      out.textured = true;
      mesh.setEnabled(out.count > 0);
    });
    return out;
  }

  function drop(i: number) {
    const target = draws[i];
    if (!target) return;
    target.release();
    target.mesh.dispose();
    target.material.dispose(false, false);
    draws[i] = undefined;
  }

  const matrix = new Matrix();
  const rotation = new Quaternion();
  const tilt = new Quaternion();
  const scaling = new Vector3();
  const position = new Vector3();
  const normal = new Vector3();

  /** `pending` tiles are not indexed yet: patches under them stay hidden. */
  function commit(
    x: number,
    z: number,
    { radius, keep }: { radius: number; keep: number },
    patches: ReadonlyMap<number, Patch>,
    pending: readonly Tile[],
  ) {
    const visible: { item: Placement; d: number }[] = [];
    for (const { px, pz, items } of patches.values()) {
      const x0 = px * PATCH_M,
        z0 = pz * PATCH_M;
      // Unindexed geometry could cover anything here.
      if (pending.some(t => overlaps(t.bounds, x0, z0, x0 + PATCH_M, z0 + PATCH_M))) continue;
      for (const item of items) {
        if (item.rank >= keep) continue;
        const d = Math.hypot(item.x - x, item.z - z);
        // A ragged edge; every lower profile remains a subset of the higher ones.
        if (
          d <
          radius * (EDGE_MIN_RATIO + EDGE_SPAN_RATIO * ((item.rank * EDGE_RANK_SCRAMBLE) % 1))
        )
          visible.push({ item, d });
      }
    }
    // Capacity overflow drops the farthest.
    visible.sort((a, b) => a.d - b.d);
    const counts = DETAILS.map(() => 0);
    for (const { item } of visible) {
      const n = counts[item.detail]!;
      const target = n < CAPACITY ? draw(item.detail) : undefined;
      if (!target) continue;
      const flat = DETAILS[item.detail]!.flat;
      Quaternion.RotationYawPitchRollToRef(item.yaw, 0, 0, rotation);
      if (flat) {
        normal.set(item.nx, item.ny, item.nz);
        Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, normal, tilt);
        tilt.multiplyToRef(rotation, rotation);
      }
      scaling.setAll(item.scale);
      position.set(item.x, item.y + (flat ? DECAL_LIFT_M : -CARD_SINK_M), item.z);
      Matrix.ComposeToRef(scaling, rotation, position, matrix);
      matrix.copyToArray(target.data, n * FLOATS_PER_MATRIX);
      counts[item.detail] = n + 1;
    }
    for (const [i, target] of draws.entries()) {
      if (!target) continue;
      target.count = counts[i]!;
      if (target.count) {
        target.usedX = x;
        target.usedZ = z;
      } else if (Math.hypot(x - target.usedX, z - target.usedZ) > radius * RELEASE_RADII) {
        // Far from where it was last seen, so turning back does not refetch at once.
        drop(i);
        continue;
      }
      target.mesh.thinInstanceCount = target.count;
      target.mesh.thinInstanceBufferUpdated('matrix');
      target.mesh.setEnabled(target.textured && target.count > 0);
    }
  }

  function clear() {
    draws.forEach((_, i) => drop(i));
  }

  return { commit, clear };
}
