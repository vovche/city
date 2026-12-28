// Batches ungrouped outdoor meshes per (tile, material family) so vegetation's thousands of
// per-tint materials collapse into a few dozen draw calls per tile.
//
// The exported asset gives every plant card its own material only because the tint lives in
// baseColorFactor. After classic-look those materials are StandardMaterials with the same texture
// and a different diffuseColor, so the tint can be baked into vertex colours instead. Tiles come
// from the exporter's own spatial buckets (16 m) and keep frustum culling effective: nothing is
// merged across the whole map.
import { SITE_PREFIX } from './okh-art/names';
import { bindCitySurface, surfaceName } from './okh-art/surface-plugin';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Material } from '@babylonjs/core/Materials/material';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { isFacadeMaterial } from './facade-plugin';
import { materialGroundFamily, type GroundFamily } from './ground-plugin';
import { isTreeCanopyMesh } from './lighting';
import {
  batchKey,
  batchLayer,
  exporterTile,
  fallbackTile,
  MAX_SHORT_VERTICES,
  parkedPart,
} from './batch-family';
import { batchParts, rememberBatchParts } from './batch-parts';
import type { MeshLayerId } from './layer-families';
import { copyPacked, packedPair, type PackedPair, type UniformTransform } from './packed-batch';
import { rememberZoneBatch } from './surface-match';
import { preparedGroup } from './prepared-batch';
import { runBudgeted, type TileBudget } from './tile-budget';
import { isRoofMaterial } from './roof-plugin';
import { isWaterMaterialName } from './water-plugin';

export interface BatchableWorld {
  staticMeshes: AbstractMesh[];
  outdoorMeshes: AbstractMesh[];
  outdoorRevision: number;
}

export interface BatchStats {
  /** source meshes replaced by a merged mesh */
  merged: number;
  /** merged meshes added to the scene */
  batches: number;
  /** outdoor meshes left alone (single-member groups, alpha blend, unsupported data) */
  kept: number;
}

interface Group {
  key: string;
  tile: string;
  material: StandardMaterial;
  meshes: AbstractMesh[];
  hasUv: boolean;
  hasUv2: boolean;
  hasColors: boolean;
  sideOrientation: number;
  /** Tree crowns merge only with crowns, so the shadow-caster filter (lighting.ts) keeps
   * seeing the batch as a crown and merged crowns still never cast shadows. */
  canopy: boolean;
  /** Baked city parked-car parts, merged once per tile; parked-mask.ts hides one taken car. */
  parked?: boolean;
  /** Street/ground family; carried into the batch material name so the shader still sees it. */
  ground: GroundFamily;
  /** Visibility layer (CB-L1): meshes of different layers never share a batch. */
  layer: MeshLayerId;
}

function tileOf(mesh: AbstractMesh): string {
  const bucket = exporterTile(mesh.name ?? '');
  if (bucket) return bucket;
  mesh.computeWorldMatrix(true);
  const centre = mesh.getBoundingInfo().boundingSphere.centerWorld;
  return fallbackTile(centre.x, centre.z);
}

/** Name of the per-tile merged parked-car batch (triangles stay hideable by parked-mask.ts). */
export const PARKED_CARS_MESH = 'static/okhtyrka/parked-parts';

/** Whether a material can be represented by one texture + per-vertex tint. */
function mergeable(mesh: AbstractMesh, visible: boolean): StandardMaterial | null {
  // Hero LOD nodes must keep their name/identity for the hero switch (render/hero-lod.ts).
  if (
    mesh.name.startsWith('hero_lod_') ||
    mesh.name.startsWith(SITE_PREFIX) ||
    mesh.isVerticesDataPresent('bellSleeperAxis')
  )
    return null;
  // Bitumen roofs keep their own material: the roof plugin draws seams from world position.
  const rawMaterial = mesh.material;
  if (rawMaterial && isRoofMaterial(rawMaterial)) return null;
  if (!mesh.isEnabled() || !visible) return null;
  if (mesh.getTotalVertices() === 0) return null;
  if (mesh.skeleton || mesh.morphTargetManager) return null;
  if (mesh.animations?.length || rawMaterial?.animations?.length) return null;
  // Disposing a transform parent would also release excluded children.
  if (mesh.getChildren().length) return null;
  if (mesh.isVerticesDataPresent(VertexBuffer.TangentKind)) return null;
  if (mesh.isVerticesDataPresent(VertexBuffer.UV3Kind)) return null;
  const material = mesh.material;
  if (!(material instanceof StandardMaterial)) return null;
  if (isWaterMaterialName(material.name)) return null;
  // Alpha blending is order-sensitive; keep those meshes separate.
  if (material.transparencyMode === Material.MATERIAL_ALPHABLEND) return null;
  if (material.alpha < 1) return null;
  if (
    material.opacityTexture ||
    material.emissiveTexture ||
    material.ambientTexture ||
    material.reflectionTexture ||
    material.refractionTexture ||
    material.lightmapTexture
  )
    return null;
  if (material.diffuseTexture && !mesh.isVerticesDataPresent(VertexBuffer.UVKind)) return null;
  return material;
}

/**
 * The glTF loader makes a separate Texture object for every material reference, so uniqueId is
 * useless as a family key. The image URL (plus sampling state) is the shared identity.
 */
function textureKey(texture: Texture | null): string {
  if (!texture) return '-';
  return [
    texture.url ?? texture.name ?? texture.uniqueId,
    texture.wrapU,
    texture.wrapV,
    texture.coordinatesIndex,
    texture.level,
    texture.gammaSpace ? 'gamma' : 'linear',
    texture.hasAlpha ? 'alpha' : 'opaque',
    texture.samplingMode,
  ].join(',');
}

function groupOf(mesh: AbstractMesh, material: StandardMaterial, tile: string): Group {
  const hasUv = mesh.isVerticesDataPresent(VertexBuffer.UVKind);
  const hasUv2 = mesh.isVerticesDataPresent(VertexBuffer.UV2Kind);
  const hasColors = mesh.isVerticesDataPresent(VertexBuffer.ColorKind);
  // The glTF loader points every mesh at the scene handedness (counter-clockwise here);
  // a fresh Mesh defaults to clockwise, which would cull the whole batch.
  const sideOrientation = (mesh as Mesh).sideOrientation;
  const canopy = isTreeCanopyMesh(mesh);
  const parked = parkedPart(mesh.name ?? '') !== null;
  const ground = materialGroundFamily(material);
  const layer = batchLayer(mesh.name ?? '', material.name ?? '', canopy);
  const key = batchKey({
    tile,
    parked,
    canopy,
    layer,
    ground,
    diffuseKey: textureKey(material.diffuseTexture as Texture | null),
    bumpKey: textureKey(material.bumpTexture as Texture | null),
    transparencyMode: material.transparencyMode,
    zOffset: material.zOffset,
    zOffsetUnits: material.zOffsetUnits,
    alphaCutOff: material.alphaCutOff,
    backFaceCulling: material.backFaceCulling,
    twoSidedLighting: material.twoSidedLighting,
    useAlphaFromDiffuseTexture: material.useAlphaFromDiffuseTexture,
    hasUv,
    hasUv2,
    hasColors,
    sideOrientation,
  });
  return {
    key: surfaceName(material) ? key + '|art:' + surfaceName(material) : key,
    tile,
    material,
    meshes: [mesh],
    hasUv,
    hasUv2,
    hasColors,
    sideOrientation,
    canopy,
    ...(parked ? { parked: true } : {}),
    ground,
    layer,
  };
}

function worldUniformTransform(mesh: AbstractMesh): UniformTransform | null {
  const m = mesh.getWorldMatrix().m;
  // Even a tiny rotation needs Babylon's normal transform. Check all four columns exactly.
  const scale = m[0]!;
  if (!Number.isFinite(scale) || scale <= 0) return null;
  if (m[1] !== 0 || m[2] !== 0 || m[3] !== 0) return null;
  if (m[4] !== 0 || m[5] !== scale || m[6] !== 0 || m[7] !== 0) return null;
  if (m[8] !== 0 || m[9] !== 0 || m[10] !== scale || m[11] !== 0) return null;
  if (m[15] !== 1 || !Number.isFinite(m[12]) || !Number.isFinite(m[13]) || !Number.isFinite(m[14]))
    return null;
  return [scale, m[12]!, m[13]!, m[14]!];
}

type Extracted = { mesh: AbstractMesh; count: number } & (
  | { packed: PackedPair; uniform: UniformTransform; vertices: Pick<VertexData, 'indices'> }
  | { packed?: never; uniform?: UniformTransform; vertices: VertexData }
);

function extract(group: Group, hidden: boolean): Extracted[] {
  return group.meshes.map(mesh => {
    if (hidden) mesh.computeWorldMatrix(true);
    const uniform = hidden && worldUniformTransform(mesh);
    if (uniform) {
      const count = mesh.getTotalVertices();
      if (!group.hasColors && !group.hasUv && !group.hasUv2 && mesh instanceof Mesh) {
        const packed = packedPair(mesh, count);
        if (packed)
          return {
            mesh,
            count,
            uniform,
            packed,
            vertices: { indices: mesh.getIndices(false, false) },
          };
      }
      // Borrowed buffers can belong to another live tile. Never transform them in place.
      const vertices = VertexData.ExtractFromMesh(mesh as Mesh, false, false);
      if (vertices.positions?.length === count * 3 && vertices.normals?.length === count * 3) {
        return { mesh, vertices, count, uniform };
      }
    }
    const vertices = VertexData.ExtractFromMesh(mesh as Mesh, false, true);
    if (!hidden) mesh.computeWorldMatrix(true);
    vertices.transform(mesh.getWorldMatrix());
    return { mesh, vertices, count: (vertices.positions?.length ?? 0) / 3 };
  });
}

function fillColors(
  target: Float32Array,
  offset: number,
  count: number,
  source: VertexData,
  tint: Color3,
): void {
  const existing = source.colors;
  const stride = existing ? existing.length / count : 0;
  for (let i = 0; i < count; i++) {
    const base = i * stride;
    const r = stride === 3 || stride === 4 ? existing![base]! : 1;
    const g = stride === 3 || stride === 4 ? existing![base + 1]! : 1;
    const b = stride === 3 || stride === 4 ? existing![base + 2]! : 1;
    const at = (offset + i) * 4;
    target[at] = r * tint.r;
    target[at + 1] = g * tint.g;
    target[at + 2] = b * tint.b;
    target[at + 3] = 1;
  }
}

interface BatchOutputs {
  batches: Mesh[];
  materials: StandardMaterial[];
  hidden: boolean;
}

function buildBatch(scene: Scene, group: Group, outputs: BatchOutputs): void {
  const index = outputs.batches.length;
  const parts = extract(group, outputs.hidden);
  const totalVertices = parts.reduce((sum, part) => sum + part.count, 0);
  const totalIndices = parts.reduce((sum, part) => sum + (part.vertices.indices?.length ?? 0), 0);
  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const uvs = group.hasUv ? new Float32Array(totalVertices * 2) : null;
  const uvs2 = group.hasUv2 ? new Float32Array(totalVertices * 2) : null;
  const colors = new Float32Array(totalVertices * 4);
  const indices =
    totalVertices <= MAX_SHORT_VERTICES
      ? new Uint16Array(totalIndices)
      : new Uint32Array(totalIndices);
  let vertexOffset = 0;
  let indexOffset = 0;
  const parkedParts: { part: string; start: number; count: number }[] = [];
  for (const part of parts) {
    const tint = (part.mesh.material as StandardMaterial).diffuseColor;
    if (group.parked) {
      const name = parkedPart(part.mesh.name ?? '');
      if (name) parkedParts.push({ part: name, start: vertexOffset, count: part.count });
    }
    if (part.packed) {
      copyPacked(part.packed, part.uniform, vertexOffset, positions, normals, colors, tint);
    } else {
      const source = part.vertices;
      if (part.uniform) {
        const [scale, x, y, z] = part.uniform;
        const local = source.positions!;
        const normal = source.normals!;
        for (let i = 0, at = vertexOffset * 3; i < local.length; i += 3, at += 3) {
          positions[at] = local[i]! * scale + x;
          positions[at + 1] = local[i + 1]! * scale + y;
          positions[at + 2] = local[i + 2]! * scale + z;
          // VertexData.transform scales normals without normalizing them.
          normals[at] = normal[i]! * scale;
          normals[at + 1] = normal[i + 1]! * scale;
          normals[at + 2] = normal[i + 2]! * scale;
        }
      } else {
        positions.set(source.positions ?? [], vertexOffset * 3);
        normals.set(source.normals ?? [], vertexOffset * 3);
      }
      if (uvs && source.uvs) uvs.set(source.uvs, vertexOffset * 2);
      if (uvs2 && source.uvs2) uvs2.set(source.uvs2, vertexOffset * 2);
      fillColors(colors, vertexOffset, part.count, source, tint);
    }
    const sourceIndices = part.vertices.indices ?? [];
    for (let i = 0; i < sourceIndices.length; i++) {
      indices[indexOffset + i] = sourceIndices[i]! + vertexOffset;
    }
    indexOffset += sourceIndices.length;
    vertexOffset += part.count;
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.indices = indices;
  data.colors = colors;
  if (uvs) data.uvs = uvs;
  if (uvs2) data.uvs2 = uvs2;
  // A crown batch keeps a recognisable identity (name segment + material prefix +
  // metadata) so isTreeCanopyMesh still filters it out of the shadow casters after the
  // merge; before this, `outdoor/batch/...` names made merged crowns cast again.
  const batch = new Mesh(
    group.parked
      ? PARKED_CARS_MESH
      : group.canopy
        ? `outdoor/batch/tree_canopy/${group.tile}/${index}`
        : `outdoor/batch/${group.tile}/${index}`,
    scene,
  );
  outputs.batches.push(batch);
  batch.isVisible = !outputs.hidden;
  data.applyToMesh(batch, false);
  // The sources are disposed, so remember which GLB layer(s) they came from (debug tools).
  const layers = new Set(group.meshes.map(mesh => /^static\/([^/]+)\//.exec(mesh.name ?? '')?.[1]));
  const [only] = layers;
  batch.metadata = {
    layer: layers.size === 1 && only ? only : 'mixed',
    cityLayer: group.layer,
    ...(group.canopy ? { treeCanopy: true } : {}),
    ...(group.parked ? { parkedParts } : {}),
  };
  rememberBatchParts(
    batch,
    parts.flatMap(({ mesh, vertices }) => {
      const material = mesh.material?.name ?? '';
      return batchParts(mesh) ?? [{ material, indices: vertices.indices?.length ?? 0 }];
    }),
  );
  batch.sideOrientation = group.sideOrientation;
  batch.material = batchMaterial(scene, group, outputs);
  if (
    outputs.hidden &&
    ((group.layer === 'ground' && group.ground === 'zone' && group.hasUv) ||
      (group.layer === 'roads' &&
        ((group.ground === 'asphalt-road' && group.hasUv) ||
          (group.ground === 'none' && !group.hasUv)))) &&
    !group.hasUv2 &&
    !group.hasColors &&
    !group.canopy &&
    !group.parked
  )
    rememberZoneBatch(batch, group.tile, parts, group.ground);
  batch.refreshBoundingInfo();
  batch.freezeWorldMatrix();
  batch.doNotSyncBoundingInfo = true;
}

function batchMaterial(scene: Scene, group: Group, outputs: BatchOutputs): StandardMaterial {
  const source = group.material;
  const groundTag = group.ground !== 'none' ? `[ground:${group.ground}]/` : '';
  const name = group.canopy
    ? `tree_canopy/outdoor-batch/${source.name}/${group.key}`
    : `outdoor-batch/${groundTag}${source.name}/${group.key}`;
  const material = new StandardMaterial(name, scene);
  outputs.materials.push(material);
  const configure = () => {
    // Concurrent glTF loads can raise the light limit mid-merge. Match the startup
    // shader for single-sided city tints, facades and ground zones.
    const plainTint = !source.diffuseTexture && !source.bumpTexture;
    const streamedTwoSided =
      plainTint && outputs.hidden && source.twoSidedLighting && !source.backFaceCulling;
    const singleSided =
      source.backFaceCulling &&
      !source.twoSidedLighting &&
      !source.bumpTexture &&
      (!source.diffuseTexture || isFacadeMaterial(source) || group.ground === 'zone') &&
      (outputs.hidden || group.meshes.every(mesh => mesh.name.startsWith('static/okhtyrka/')));
    if (streamedTwoSided || singleSided) {
      material.maxSimultaneousLights = Math.max(
        material.maxSimultaneousLights,
        scene.lights.length,
      );
    }
    material.diffuseColor = Color3.White();
    material.specularColor = Color3.Black();
    material.emissiveColor = Color3.Black();
    material.ambientColor = Color3.Black();
    material.diffuseTexture = source.diffuseTexture;
    material.bumpTexture = source.bumpTexture;
    material.transparencyMode = source.transparencyMode;
    material.zOffset = source.zOffset;
    material.zOffsetUnits = source.zOffsetUnits;
    material.useAlphaFromDiffuseTexture = source.useAlphaFromDiffuseTexture;
    material.alphaCutOff = source.alphaCutOff;
    material.backFaceCulling = source.backFaceCulling;
    material.twoSidedLighting = source.twoSidedLighting;
  };
  // Coalesce scene mesh scans for this new batch without blocking updates to live materials.
  if (outputs.hidden) material.atomicMaterialsUpdate(configure);
  else configure();
  const semantic = surfaceName(source);
  if (semantic) bindCitySurface(material, semantic);
  // Streamed materials are adopted and frozen after first bind by the tile owner.
  if (!outputs.hidden) {
    material.freeze();
  }
  return material;
}

function batchPlan(scene: Scene, world: BatchableWorld, intended?: Map<AbstractMesh, boolean>) {
  type Retained = NonNullable<ReturnType<typeof preparedGroup>>;
  const groups = new Map<string | AbstractMesh, Group | Retained>();
  const retained = new Set<AbstractMesh>();
  const outputs: BatchOutputs = { batches: [], materials: [], hidden: !!intended };
  const { batches } = outputs;
  const removed = new Set<AbstractMesh>();
  const shortOnly = !scene.getEngine().getCaps().uintIndices;
  let kept = 0;
  function collect(mesh: AbstractMesh) {
    const prepared = preparedGroup(mesh);
    if (prepared) {
      if (intended) groups.set(mesh, prepared);
      else kept++;
      return;
    }
    const material = mergeable(mesh, intended ? intended.get(mesh) === true : mesh.isVisible);
    if (!material) {
      kept++;
      return;
    }
    const group = groupOf(mesh, material, tileOf(mesh));
    const existing = groups.get(group.key);
    if (existing && 'meshes' in existing) existing.meshes.push(mesh);
    else groups.set(group.key, group);
  }
  function buildGroup(group: Group | Retained) {
    if ('mesh' in group) {
      const { mesh, tile, material, defaultLights } = group;
      mesh.id = mesh.name = `outdoor/batch/${tile}/${batches.length}`;
      material.maxSimultaneousLights = Math.max(defaultLights, scene.lights.length);
      retained.add(mesh);
      batches.push(mesh);
      return;
    }
    if (group.meshes.length < 2 && !group.parked) {
      kept++;
      return;
    }
    // Without OES_element_index_uint Babylon would silently truncate the merged indices.
    if (
      shortOnly &&
      group.meshes.reduce((sum, mesh) => sum + mesh.getTotalVertices(), 0) > MAX_SHORT_VERTICES
    ) {
      kept += group.meshes.length;
      return;
    }
    buildBatch(scene, group, outputs);
    for (const mesh of group.meshes) removed.add(mesh);
  }
  const survivor = (mesh: AbstractMesh) => !removed.has(mesh) && !retained.has(mesh);
  function finish(): BatchStats {
    if (batches.length) {
      world.outdoorMeshes = [...world.outdoorMeshes.filter(survivor), ...batches];
      world.staticMeshes = [...world.staticMeshes.filter(survivor), ...batches];
      world.outdoorRevision++;
      if (intended) {
        for (const mesh of removed) intended.delete(mesh);
        for (const batch of batches) if (!retained.has(batch)) intended.set(batch, true);
      }
    }
    return { merged: removed.size, batches: batches.length, kept };
  }
  function discard() {
    for (const mesh of batches) if (!retained.has(mesh)) mesh.dispose(true, false);
    for (const material of outputs.materials) material.dispose(false, false);
  }
  return { collect, groups, buildGroup, removed, finish, discard };
}

function disposeSource(mesh: AbstractMesh) {
  mesh.dispose(false, false);
}

/**
 * Replaces outdoor meshes with one merged mesh per (spatial tile, mergeable material family).
 * Must run after applyClassicLook: it bakes the converted StandardMaterial tints into vertices.
 */
export function mergeOutdoorBatches(
  scene: Scene,
  world: BatchableWorld,
  /** only these meshes (a chunk that arrived later); default: every outdoor mesh */
  candidates: readonly AbstractMesh[] = world.outdoorMeshes,
): BatchStats {
  const plan = batchPlan(scene, world);
  candidates.forEach(plan.collect);
  try {
    plan.groups.forEach(plan.buildGroup);
  } catch (error) {
    plan.discard();
    throw error;
  }
  plan.removed.forEach(disposeSource);
  return plan.finish();
}

/** Pass only a hidden tile and its original visibility. Publish surviving owners synchronously
 * after registration and warmup. The caller owns source materials and shared textures. */
export async function mergeOutdoorBatchesIncremental(
  scene: Scene,
  world: BatchableWorld,
  budget: TileBudget,
  intended: Map<AbstractMesh, boolean>,
): Promise<BatchStats> {
  const plan = batchPlan(scene, world, intended);
  await runBudgeted(world.outdoorMeshes, plan.collect, budget);
  try {
    await runBudgeted([...plan.groups.values()], plan.buildGroup, budget);
    await runBudgeted([...plan.removed], disposeSource, budget);
    const wait = budget.checkpoint();
    if (wait) await wait;
    return budget.charge(world, plan.finish);
  } catch (error) {
    plan.discard();
    throw error;
  }
}
