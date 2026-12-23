// Near-camera NB3 leaf sprigs on the real branch tips of the volumetric city trees. The crown
// cards stay the silhouette; this only adds real-size twigs (metres from the art catalog) where
// the trunk's two primary branches end. One thin-instanced draw per species and variant.
import { Constants } from '@babylonjs/core/Engines/constants';
import { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import type { Scene } from '@babylonjs/core/scene';
import { cityArt, type CityArt } from './okh-art/textures';
import type { Quality } from './quality-levels';
import { TreeFogPlugin, type TreeRangeState } from './tree-fog-plugin';

/** Catalog atlas per tree species; species not listed (spruce) get no sprigs. */
const SPRIG_ATLAS: Readonly<Record<string, string>> = {
  oak: 'oak',
  poplar: 'poplar',
  willow: 'willow',
  birch: 'birch',
  linden: 'lime',
};
/** Atlas cells in use: two per species keep the worst case at ten draw calls. */
const VARIANTS = [0, 2] as const;
export const SPRIG_DISTANCE_M: Record<Quality, number> = {
  low: 20,
  medium: 30,
  high: 45,
  film: 60,
};
export const SPRIG_MAX_TREES = 160;
const RESCAN_MOVE_M = 6;
const FAN_RADIANS = 0.7;
const ALPHA_CUTOFF = 0.4;

export interface BranchTip {
  readonly start: readonly [number, number, number];
  readonly end: readonly [number, number, number];
}

type Row = readonly [number, number, number, number, number, number];

export interface TreeSprigOptions {
  branches: readonly BranchTip[];
  species: readonly string[];
  range: TreeRangeState;
  rowsInBox(minX: number, minZ: number, maxX: number, maxZ: number): readonly Row[];
  writeMatrix(target: Float32Array, slot: number, row: Row): void;
}

export interface TreeSprigs {
  /** Cheap unless the camera moved, the quality changed or the tree set changed. */
  update(x: number, z: number, quality: Quality, revision: number): void;
  warmMeshes(): Mesh[];
  dispose(): void;
}

/**
 * Three twigs per branch tip, each two crossed quads through its stem. The catalog pivot (stem
 * base, image top-left origin) lands exactly on the tip.
 */
export function buildSprigVertexData(
  branches: readonly BranchTip[],
  metres: number,
  [pu, pv]: readonly [number, number],
  weeping: boolean,
): VertexData {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = Vector3.Up();
  for (const { start, end } of branches) {
    const tip = Vector3.FromArray(end);
    let main = tip.subtract(Vector3.FromArray(start)).normalize();
    if (weeping) main = new Vector3(main.x * 0.6, -1, main.z * 0.6).normalize();
    const side = Vector3.Cross(main, up).normalize();
    for (const angle of [-FAN_RADIANS, 0, FAN_RADIANS]) {
      const axis = main
        .scale(Math.cos(angle))
        .add(side.scale(Math.sin(angle)))
        .normalize();
      const right = Vector3.Cross(axis, up).normalize();
      for (const across of [right, Vector3.Cross(right, axis).normalize()]) {
        const base = positions.length / 3;
        for (const [u, v] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ] as const) {
          const p = tip.add(across.scale((u - pu) * metres)).add(axis.scale((pv - v) * metres));
          positions.push(p.x, p.y, p.z);
          // Lit from the sky like the crown around it, identically from both sides.
          normals.push(0, 1, 0);
          uvs.push(u, v);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }
  const data = new VertexData();
  data.positions = positions;
  data.normals = normals;
  data.uvs = uvs;
  data.indices = indices;
  return data;
}

interface Draw {
  mesh: Mesh;
  material: PBRMaterial;
  release: () => void;
  ready: boolean;
  count: number;
}

const variantOf = (x: number, z: number): number =>
  (Math.imul(Math.round(x * 10), 374761393) ^ Math.imul(Math.round(z * 10), 668265263)) >>> 31;

export function createTreeSprigs(scene: Scene, options: TreeSprigOptions): TreeSprigs {
  const draws = new Map<string, Draw>();
  let placeholder: RawTexture | undefined;
  let last: { x: number; z: number; quality: Quality; revision: number } | undefined;
  let disposed = false;

  function material(name: string): PBRMaterial {
    const out = new PBRMaterial(name, scene);
    out.metadata = { volumetricTree: true };
    out.albedoColor = Color3.White();
    out.useAlphaFromAlbedoTexture = true;
    out.transparencyMode = Material.MATERIAL_ALPHATEST;
    out.alphaCutOff = ALPHA_CUTOFF;
    out.backFaceCulling = false;
    out.twoSidedLighting = false;
    // Response of the crown foliage, so twigs do not glint against it.
    out.roughness = 0.88;
    out.metallic = 0;
    out.metallicF0Factor = 0.35;
    (out as unknown as { alphaToCoverage?: boolean }).alphaToCoverage = true;
    new TreeFogPlugin(out, options.range);
    return out;
  }

  function mesh(name: string, data: VertexData, surface: PBRMaterial): Mesh {
    const out = new Mesh(name, scene);
    data.applyToMesh(out);
    out.material = surface;
    out.isPickable = false;
    out.thinInstanceEnablePicking = false;
    out.receiveShadows = true;
    out.metadata = { volumetricTree: true };
    return out;
  }

  const entryOf = (art: CityArt, key: string) => {
    const entry = art.catalog.textures[key];
    return entry?.metres && entry.pivotUV ? entry : undefined;
  };

  function drawFor(art: CityArt, species: string, variant: number): Draw | undefined {
    const id = `${species}/${variant}`;
    const known = draws.get(id);
    if (known) return known;
    const key = `atlas-${SPRIG_ATLAS[species]}-sprigs/${variant}`;
    const entry = entryOf(art, key);
    if (!entry) return;
    const surface = material(`tree_sprig_${species}_${variant}`);
    const draw: Draw = {
      mesh: mesh(
        `volumetric-trees/sprigs/${id}`,
        buildSprigVertexData(options.branches, entry.metres!, entry.pivotUV!, species === 'willow'),
        surface,
      ),
      material: surface,
      release: () => {},
      ready: false,
      count: 0,
    };
    draw.mesh.setEnabled(false);
    draws.set(id, draw);
    draw.release = art.watch(key, texture => {
      if (disposed) return;
      texture.gammaSpace = true;
      texture.hasAlpha = true;
      surface.albedoTexture = texture;
      draw.ready = true;
      draw.mesh.setEnabled(draw.count > 0);
    });
    return draw;
  }

  return {
    update(x, z, quality, revision) {
      if (disposed) return;
      const art = cityArt(scene);
      if (!art) return;
      if (
        last &&
        last.quality === quality &&
        last.revision === revision &&
        Math.hypot(x - last.x, z - last.z) < RESCAN_MOVE_M
      )
        return;
      last = { x, z, quality, revision };
      const radius = SPRIG_DISTANCE_M[quality];
      const near = options
        .rowsInBox(x - radius, z - radius, x + radius, z + radius)
        .map(row => ({ row, distance: Math.hypot(row[0] - x, row[2] - z) }))
        .filter(t => t.distance <= radius && SPRIG_ATLAS[options.species[t.row[4]]!])
        .sort((a, b) => a.distance - b.distance)
        .slice(0, SPRIG_MAX_TREES);
      const rows = new Map<Draw, Row[]>();
      for (const { row } of near) {
        const variant = VARIANTS[variantOf(row[0], row[2])]!;
        const draw = drawFor(art, options.species[row[4]]!, variant);
        if (!draw) continue;
        let list = rows.get(draw);
        if (!list) rows.set(draw, (list = []));
        list.push(row);
      }
      for (const draw of draws.values()) {
        const list = rows.get(draw) ?? [];
        draw.count = list.length;
        if (list.length) {
          const matrices = new Float32Array(list.length * 16);
          list.forEach((row, i) => options.writeMatrix(matrices, i, row));
          draw.mesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
        }
        // An empty thin-instance buffer would draw the bare template at the origin.
        draw.mesh.setEnabled(draw.ready && list.length > 0);
      }
    },
    warmMeshes() {
      const art = cityArt(scene);
      const entry = art && entryOf(art, 'atlas-oak-sprigs/0');
      if (disposed || !entry) return [];
      // All sprig materials share one shader; compile it before the first twig is near.
      placeholder ??= new RawTexture(new Uint8Array(4), 1, 1, Constants.TEXTUREFORMAT_RGBA, scene);
      placeholder.name = 'tree_sprig_placeholder';
      placeholder.hasAlpha = true;
      let warm = draws.get('warm');
      if (!warm) {
        const surface = material('tree_sprig_warm');
        surface.albedoTexture = placeholder;
        warm = {
          mesh: mesh(
            'volumetric-trees/sprigs/warm',
            buildSprigVertexData(options.branches, entry.metres!, entry.pivotUV!, false),
            surface,
          ),
          material: surface,
          release: () => {},
          ready: false,
          count: 0,
        };
        warm.mesh.setEnabled(false);
        draws.set('warm', warm);
      }
      const clone = mesh(
        'volumetric-trees/warm/sprigs',
        buildSprigVertexData(options.branches, entry.metres!, entry.pivotUV!, false),
        warm.material,
      );
      const matrix = new Float32Array(16);
      options.writeMatrix(matrix, 0, [0, -10000, 0, 1, 0, 0]);
      clone.thinInstanceSetBuffer('matrix', matrix, 16, true);
      return [clone];
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const draw of draws.values()) {
        draw.release();
        draw.mesh.dispose(false, false);
        draw.material.dispose(true, false);
      }
      draws.clear();
      placeholder?.dispose();
    },
  };
}
