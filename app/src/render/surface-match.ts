import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformTransform } from './batch-arrays';
import { groundFamily } from './ground-family';
import { TileFlag, type TilePart } from './tile-binary';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { isGroundSurface, isWaterSurface, type PreparedSurface } from '../drive/surface-arrays';
import { materialGroundFamily } from './ground-plugin';
import { preparedGroup } from './prepared-batch';
import type { PreparedTileSurfaces } from './tile-surfaces';

type Signature = PreparedTileSurfaces['groundSignature'];

type Family = 'zone' | 'asphalt-road' | 'none';

interface ZoneSource {
  ground: Family;
  origin: symbol;
  row: number;
  name: string;
  material: string;
  image: string | null;
  flags: number;
  texture: string | null;
  geometry: number;
  positionBuffer: number;
  vertices: number;
  indices: number;
  uniform: UniformTransform;
}

const sources = new WeakMap<AbstractMesh, ZoneSource>();
// A weak key lets us check the borrowed index view without keeping its packet alive.
const indexOwners = new WeakMap<object, ZoneSource>();
const zones = new WeakMap<
  AbstractMesh,
  {
    ground: Family;
    texture: string | null;
    textureId: number | undefined;
    positionBuffer: number;
    rows: number[];
    tile: string;
    prefix: string;
    name: string;
    material: string;
    materialId: number;
    geometry: number;
  }
>();

// Atlas finalization can swap in the cached texture. Classic look deliberately
// resets gammaSpace, so compare the remaining sampling state across that step.
function atlasState(t: Texture) {
  return [
    t.url ?? t.uniqueId,
    t.wrapU,
    t.wrapV,
    t.coordinatesIndex,
    t.level,
    t.hasAlpha,
    t.samplingMode,
  ].join('|');
}

export function rememberZoneSource(
  mesh: Mesh,
  part: TilePart,
  row: number,
  origin: symbol,
  texture: Texture | null,
) {
  const { name, material, image, flags, values: v } = part;
  if (image instanceof Uint8Array || flags & TileFlag.mask || v[9] !== 1) return;
  const ground = groundFamily(material, '');
  if (ground !== 'zone' && ground !== 'asphalt-road' && ground !== 'none') return;
  const plain = ground === 'none';
  if (
    plain
      ? image !== null ||
        texture ||
        part.uv ||
        flags & ~TileFlag.twoSided ||
        !isGroundSurface(material)
      : typeof image !== 'string' || !texture || !part.uv || !(flags & TileFlag.packed)
  )
    return;
  if (!(v[3]! > 0 && v[3] === v[4] && v[4] === v[5])) return;
  const source: ZoneSource = {
    ground,
    origin,
    row,
    name,
    material,
    image,
    flags,
    texture: texture ? atlasState(texture) : null,
    geometry: mesh.geometry!.uniqueId,
    positionBuffer: mesh.getVertexBuffer('position')!.uniqueId,
    vertices: part.positions.length / (plain ? 3 : 4),
    indices: part.indices.length,
    uniform: [v[3]!, v[0]!, v[1]!, v[2]!],
  };
  sources.set(mesh, source);
  indexOwners.set(part.indices, source);
}

interface ZoneInput {
  mesh: AbstractMesh;
  count: number;
  uniform?: UniformTransform;
  vertices: { indices?: ArrayLike<number> | null };
}

function matchesTexture(material: StandardMaterial, expected: string | null) {
  const t = material.diffuseTexture as Texture | null;
  return (
    !material.bumpTexture && (t ? !t.gammaSpace && atlasState(t) === expected : expected === null)
  );
}

export function rememberZoneBatch(batch: Mesh, tile: string, parts: ZoneInput[], ground: Family) {
  const first = sources.get(parts[0]!.mesh);
  if (!first || parts.length < 2) return;
  const names = new Set<string>();
  const rows: number[] = [];
  for (const { mesh, count, uniform, vertices } of parts) {
    const source = sources.get(mesh);
    const material = mesh.material as StandardMaterial;
    if (
      !source ||
      source.ground !== ground ||
      names.has(source.name) ||
      source.origin !== first.origin ||
      source.image !== first.image ||
      source.flags !== first.flags ||
      source.row <= (rows.at(-1) ?? -1) ||
      mesh.name !== source.name ||
      mesh.id !== source.name ||
      material.name !== source.material ||
      !matchesTexture(material, source.texture) ||
      material.alpha !== 1 ||
      material.backFaceCulling === !!(source.flags & TileFlag.twoSided) ||
      (mesh as Mesh).geometry?.uniqueId !== source.geometry ||
      mesh.getVertexBuffer('position')?.uniqueId !== source.positionBuffer ||
      count !== source.vertices ||
      vertices.indices?.length !== source.indices ||
      indexOwners.get(vertices.indices) !== source ||
      !uniform ||
      source.uniform.some((value, i) => value !== uniform[i])
    )
      return;
    names.add(source.name);
    rows.push(source.row);
  }
  const marker = ground === 'none' ? '' : `[ground:${ground}]/`;
  zones.set(batch, {
    ground,
    texture: first.texture,
    textureId: (batch.material as StandardMaterial).diffuseTexture?.uniqueId,
    positionBuffer: batch.getVertexBuffer('position')!.uniqueId,
    rows,
    tile,
    prefix: `outdoor-batch/${marker}${first.material}/`,
    name: batch.name,
    material: batch.material!.name,
    materialId: batch.material!.uniqueId,
    geometry: batch.geometry!.uniqueId,
  });
}

function matches(member: Signature['members'][number], mesh: AbstractMesh) {
  if (
    !member ||
    !mesh.material ||
    member.vertices !== mesh.getTotalVertices() ||
    member.indices !== mesh.getTotalIndices()
  )
    return false;
  const group = preparedGroup(mesh);
  const zone = zones.get(mesh);
  if (zone || member.zoneRows !== undefined) {
    const rows = member.zoneRows;
    if (
      !zone ||
      !Array.isArray(rows) ||
      rows.length !== zone.rows.length ||
      zone.rows.some((row, i) => row !== rows[i]) ||
      member.batchTile !== zone.tile ||
      member.name !== `outdoor/batch/${zone.tile}/` ||
      member.material !== zone.prefix ||
      mesh.name !== zone.name ||
      mesh.id !== zone.name ||
      !mesh.name.startsWith(member.name) ||
      mesh.material.uniqueId !== zone.materialId ||
      mesh.material.name !== zone.material ||
      !zone.material.startsWith(zone.prefix) ||
      (mesh as Mesh).geometry?.uniqueId !== zone.geometry ||
      mesh.getVertexBuffer('position')?.uniqueId !== zone.positionBuffer ||
      (mesh.material as StandardMaterial).diffuseTexture?.uniqueId !== zone.textureId ||
      !matchesTexture(mesh.material as StandardMaterial, zone.texture) ||
      materialGroundFamily(mesh.material) !== zone.ground ||
      mesh.metadata?.cityLayer !== (zone.ground === 'zone' ? 'ground' : 'roads')
    )
      return false;
  } else if (member.material !== mesh.material.name) return false;
  else if (group) {
    const prefix = `outdoor/batch/${group.tile}/`;
    if (
      member.batchTile !== group.tile ||
      member.name !== prefix ||
      group.material !== mesh.material ||
      mesh.name !== mesh.id ||
      !mesh.name.startsWith(prefix) ||
      !/^(0|[1-9]\d*)$/.test(mesh.name.slice(prefix.length))
    )
      return false;
  } else if (member.batchTile !== null || member.name !== mesh.name) return false;
  const matrix = mesh.computeWorldMatrix(true).m;
  if (!Array.isArray(member.world) || member.world.length !== 16) return false;
  for (let i = 0; i < 16; i++)
    if (!Number.isFinite(member.world[i]) || member.world[i] !== matrix[i]) return false;
  return true;
}

function accepts(
  kind: PreparedSurface['kind'],
  tile: PreparedSurface | null,
  signature: Signature,
  meshes: AbstractMesh[],
) {
  if (!Array.isArray(signature?.members) || signature.members.length !== meshes.length)
    return false;
  if (tile === null) {
    if (signature.triangleCount !== 0) return false;
  } else if (
    tile?.kind !== kind ||
    !(tile.triangles instanceof Float32Array) ||
    !tile.triangles.length ||
    signature.triangleCount !== tile.triangles.length / 9 ||
    !meshes.length
  )
    return false;
  let waterFaces = 0;
  for (const [i, mesh] of meshes.entries()) {
    const member = signature.members[i]!;
    if (!matches(member, mesh)) return false;
    // Matched counts come from the final meshes. Only ground filters degenerate faces.
    if (kind === 'water') waterFaces += Math.floor(member.indices / 3);
  }
  return kind !== 'water' || waterFaces === signature.triangleCount;
}

/** Omitted layers require live extraction. Explicit null installs an empty layer.
 * Compare post-look structure only. stagePreparedTile validates the grid before publication. */
export function matchTileSurfaces(plan: unknown, finalMeshes: readonly AbstractMesh[]) {
  const result: { ground?: PreparedSurface | null; water?: PreparedSurface | null } = {};
  if (!plan || typeof plan !== 'object') return result;
  const { ground, water, groundSignature, waterSignature } = plan as PreparedTileSurfaces;
  const roads: AbstractMesh[] = [],
    wet: AbstractMesh[] = [];
  for (const mesh of finalMeshes) {
    const m = mesh.material;
    if (m && (materialGroundFamily(m) !== 'none' || isGroundSurface(m.name ?? '')))
      roads.push(mesh);
    if (isWaterSurface(mesh.name ?? '', m?.name ?? '')) wet.push(mesh);
  }
  if (accepts('ground', ground, groundSignature, roads)) result.ground = ground;
  if (accepts('water', water, waterSignature, wet)) result.water = water;
  return result;
}
