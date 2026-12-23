// Runtime replacement of legacy GLB trees with volumetric ones: packages with trees.json use
// the manifest directly, while older packages have only merged cone/card
// geometry. This module reads those meshes' positions and sizes, hides them and returns
// bell-trees manifest rows for CityTreeSystem.addTrees().
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import {
  clamp,
  componentsFor,
  materialName,
  treeRow,
  type Comp,
  type LegacyTreeRow,
} from './legacy-tree-geometry';
import {
  TREE_SPECIES_HEIGHT_M,
  isLegacyGlbTreeMesh,
  type TreeSpecies,
  type TreesManifest,
} from './volumetric-trees';

const CANOPY_NAME = /tree_canopy_|foliage_tree/i;
const TRUNK_NAME = /tree_trunk|tree_birch/i;
const REGION_TREE_NAME = /region_tree_/i;

/** Link distance and footprint cap for merging crown pieces into one tree (matches the far LOD). */
const CANOPY_LINK_M = 3.2;
const CANOPY_MAX_DIAMETER_M = 9;
const CLUSTER_CELL_M = 8;
const TRUNK_CELL_M = 24;

/** True for every legacy tree part this module replaces (city, outer region). */
export function isLegacyTreeMesh(mesh: AbstractMesh): boolean {
  if (isLegacyGlbTreeMesh(mesh)) return true;
  const name = mesh.name ?? '';
  const mat = materialName(mesh);
  return REGION_TREE_NAME.test(name) || REGION_TREE_NAME.test(mat);
}

function dominantMaterial(tally: ReadonlyMap<string, number>): string {
  let best = '';
  let bestTris = -1;
  for (const [name, tris] of tally) {
    if (tris > bestTris || (tris === bestTris && name < best)) {
      best = name;
      bestTris = tris;
    }
  }
  return best.toLowerCase();
}

function citySpecies(material: string, height: number, radius: number): TreeSpecies {
  if (material.includes('canopy_d')) return 'birch';
  if (material.includes('canopy_c')) return 'poplar';
  if (material.includes('canopy_e')) return 'linden';
  if (material.includes('foliage_tree'))
    return height / Math.max(radius, 0.2) >= 2 ? 'spruce' : 'linden';
  return height / Math.max(radius, 0.2) >= 2.1 ? 'spruce' : 'oak';
}

function regionTrees(mesh: AbstractMesh): LegacyTreeRow[] {
  const mat = materialName(mesh).toLowerCase();
  const species: TreeSpecies = mat.includes('region_tree_b') ? 'oak' : 'spruce';
  const speciesIndex = species === 'oak' ? 1 : 0;
  const rows: LegacyTreeRow[] = [];
  for (const comp of componentsFor(mesh)) {
    const height = comp.maxy - comp.miny;
    if (height < 2) continue;
    const scale = clamp(height / TREE_SPECIES_HEIGHT_M[species], 0.25, 2.2);
    rows.push(treeRow(comp.cx, comp.miny, comp.cz, scale, speciesIndex));
  }
  return rows;
}

/** Clusters crown cones/octahedra into one tree per source trunk cluster (tile_world algorithm). */
function cityCanopyTrees(canopyComps: Comp[], trunkComps: Comp[]): LegacyTreeRow[] {
  if (canopyComps.length === 0) return [];
  const trunkGrid = new Map<string, Comp[]>();
  for (const c of trunkComps) {
    const key = `${Math.floor(c.cx / TRUNK_CELL_M)},${Math.floor(c.cz / TRUNK_CELL_M)}`;
    const cell = trunkGrid.get(key);
    if (cell) cell.push(c);
    else trunkGrid.set(key, [c]);
  }
  const groundAt = (b: {
    minx: number;
    maxx: number;
    minz: number;
    maxz: number;
  }): number | null => {
    const pad = 2;
    let best: number | null = null;
    for (
      let ix = Math.floor((b.minx - pad) / TRUNK_CELL_M);
      ix <= Math.floor((b.maxx + pad) / TRUNK_CELL_M);
      ix++
    ) {
      for (
        let iz = Math.floor((b.minz - pad) / TRUNK_CELL_M);
        iz <= Math.floor((b.maxz + pad) / TRUNK_CELL_M);
        iz++
      ) {
        for (const c of trunkGrid.get(`${ix},${iz}`) ?? []) {
          if (
            c.cx < b.minx - pad ||
            c.cx > b.maxx + pad ||
            c.cz < b.minz - pad ||
            c.cz > b.maxz + pad
          )
            continue;
          if (best === null || c.miny < best) best = c.miny;
        }
      }
    }
    return best;
  };
  canopyComps.sort(
    (a, b) =>
      a.cx - b.cx ||
      a.cz - b.cz ||
      a.miny - b.miny ||
      a.maxx - b.maxx ||
      a.maxz - b.maxz ||
      a.material.localeCompare(b.material),
  );
  interface Cluster {
    cx: number;
    cz: number;
    minx: number;
    maxx: number;
    miny: number;
    maxy: number;
    minz: number;
    maxz: number;
    tally: Map<string, number>;
    bucket: string;
  }
  const buckets = new Map<string, Cluster[]>();
  const cellKey = (x: number, z: number): string =>
    `${Math.floor(x / CLUSTER_CELL_M)},${Math.floor(z / CLUSTER_CELL_M)}`;
  const addBucket = (c: Cluster): void => {
    const key = cellKey(c.cx, c.cz);
    c.bucket = key;
    const list = buckets.get(key);
    if (list) list.push(c);
    else buckets.set(key, [c]);
  };
  const moveBucket = (c: Cluster): void => {
    const key = cellKey(c.cx, c.cz);
    if (key === c.bucket) return;
    const old = buckets.get(c.bucket);
    const at = old?.indexOf(c) ?? -1;
    if (old && at >= 0) old.splice(at, 1);
    addBucket(c);
  };
  const clusters: Cluster[] = [];
  for (const c of canopyComps) {
    let best: Cluster | null = null;
    let bestDist = Infinity;
    const gx = Math.floor(c.cx / CLUSTER_CELL_M);
    const gz = Math.floor(c.cz / CLUSTER_CELL_M);
    for (let ix = gx - 1; ix <= gx + 1; ix++) {
      for (let iz = gz - 1; iz <= gz + 1; iz++) {
        for (const cl of buckets.get(`${ix},${iz}`) ?? []) {
          const d = Math.hypot(c.cx - cl.cx, c.cz - cl.cz);
          if (d > CANOPY_LINK_M || d >= bestDist) continue;
          if (
            Math.max(cl.maxx, c.maxx) - Math.min(cl.minx, c.minx) > CANOPY_MAX_DIAMETER_M ||
            Math.max(cl.maxz, c.maxz) - Math.min(cl.minz, c.minz) > CANOPY_MAX_DIAMETER_M
          )
            continue;
          best = cl;
          bestDist = d;
        }
      }
    }
    if (best) {
      best.tally.set(c.material, (best.tally.get(c.material) ?? 0) + c.tris);
      best.minx = Math.min(best.minx, c.minx);
      best.maxx = Math.max(best.maxx, c.maxx);
      best.miny = Math.min(best.miny, c.miny);
      best.maxy = Math.max(best.maxy, c.maxy);
      best.minz = Math.min(best.minz, c.minz);
      best.maxz = Math.max(best.maxz, c.maxz);
      best.cx = (best.minx + best.maxx) / 2;
      best.cz = (best.minz + best.maxz) / 2;
      moveBucket(best);
    } else {
      const created: Cluster = {
        cx: c.cx,
        cz: c.cz,
        minx: c.minx,
        maxx: c.maxx,
        miny: c.miny,
        maxy: c.maxy,
        minz: c.minz,
        maxz: c.maxz,
        tally: new Map([[c.material, c.tris]]),
        bucket: '',
      };
      clusters.push(created);
      addBucket(created);
    }
  }
  const rows: LegacyTreeRow[] = [];
  for (const cl of clusters) {
    const ground = groundAt(cl);
    const baseY = ground ?? cl.miny - (cl.maxy - cl.miny) * 0.12;
    const height = Math.max(cl.maxy - baseY, 1);
    const radius = Math.max(cl.maxx - cl.minx, cl.maxz - cl.minz) / 2;
    const species = citySpecies(dominantMaterial(cl.tally), height, radius);
    const scale = clamp(height / TREE_SPECIES_HEIGHT_M[species], 0.2, 2.2);
    rows.push(
      treeRow(
        cl.cx,
        baseY,
        cl.cz,
        scale,
        species === 'spruce'
          ? 0
          : species === 'oak'
            ? 1
            : species === 'poplar'
              ? 2
              : species === 'birch'
                ? 3
                : 4,
      ),
    );
  }
  return rows;
}

export interface LegacyTreeExtraction {
  trees: TreesManifest['trees'];
  legacy: AbstractMesh[];
}

/** Reads legacy tree positions/sizes and lists the meshes to hide; does not mutate the scene. */
export function extractLegacyTrees(meshes: readonly AbstractMesh[]): LegacyTreeExtraction {
  const legacy: AbstractMesh[] = [];
  const region: AbstractMesh[] = [];
  const canopy: AbstractMesh[] = [];
  const trunks: AbstractMesh[] = [];
  for (const mesh of meshes) {
    if (!isLegacyTreeMesh(mesh)) continue;
    legacy.push(mesh);
    const name = mesh.name ?? '';
    const mat = materialName(mesh);
    if (REGION_TREE_NAME.test(name) || REGION_TREE_NAME.test(mat)) region.push(mesh);
    else if (CANOPY_NAME.test(name) || CANOPY_NAME.test(mat)) canopy.push(mesh);
    else if (TRUNK_NAME.test(name) || TRUNK_NAME.test(mat)) trunks.push(mesh);
  }
  const trees: LegacyTreeRow[] = [];
  for (const mesh of region) trees.push(...regionTrees(mesh));
  {
    const canopyComps: Comp[] = [];
    for (const mesh of canopy) canopyComps.push(...componentsFor(mesh));
    const trunkComps: Comp[] = [];
    for (const mesh of trunks) trunkComps.push(...componentsFor(mesh));
    trees.push(...cityCanopyTrees(canopyComps, trunkComps));
    if (canopyComps.length === 0 && trunkComps.length > 0) {
      for (const comp of trunkComps) {
        const height = comp.maxy - comp.miny;
        if (height < 1.5) continue;
        trees.push(treeRow(comp.cx, comp.miny, comp.cz, clamp(height / 5.5, 0.3, 1.5), 4));
      }
    }
  }
  return { trees, legacy };
}

/** Hides legacy tree meshes (used when a package already ships trees.json). */
export function hideLegacyTrees(meshes: readonly AbstractMesh[]): number {
  let hidden = 0;
  for (const mesh of meshes) {
    if (!isLegacyTreeMesh(mesh)) continue;
    if (mesh.isEnabled()) mesh.setEnabled(false);
    if (mesh.isVisible) mesh.isVisible = false;
    hidden++;
  }
  return hidden;
}
