// Procedural yard and courtyard trees for the Okhtyrka city. The package's trees.json keeps only
// the mapped (OSM/legacy) trees, so private-sector streets and Soviet block courtyards read bare.
// From drive.json alone (building OBBs, road centre lines, the DEM) this plants fruit/garden trees
// beside small houses and broken rows along apartment blocks, never over a building or a road.
// Deterministic: the same package always grows the same trees.
import { terrainHeight, type TerrainGrid } from '../drive/terrain-grid';
import { OLD_SPECIES as TREE_SPECIES } from './forest/species';
import type { TreeSpecies, TreesManifest } from './volumetric-trees';

type TreeRow = TreesManifest['trees'][number];

export interface YardTreeInput {
  terrain: TerrainGrid;
  /** drive.json city building OBBs: [x0,z0,x1,z1,x2,z2,x3,z3, …]. */
  buildings: readonly (readonly number[])[];
  /** drive.json roads: [class, [[x,z], …]]. */
  roads: readonly (readonly [string, readonly (readonly number[])[]])[];
  /** Trees that already exist (manifest rows), kept at a distance. */
  existing?: readonly TreeRow[];
}

/** Footprint above which a building counts as an apartment block, m². */
const BLOCK_AREA_M2 = 300;
/** Trees per small house: cumulative chances of 0, 1, 2 (the rest get 3). */
const HOUSE_TREE_ODDS = [0.2, 0.55, 0.88] as const;
/** Distance of a house tree from the wall it stands beside, m. */
const HOUSE_TREE_GAP_M: readonly [number, number] = [3, 9];
/** Courtyard rows: distance from the long wall and spacing along it, m. */
const BLOCK_ROW_GAP_M: readonly [number, number] = [6.5, 10];
const BLOCK_ROW_SPACING_M: readonly [number, number] = [8, 13];
/** Share of row slots left empty (broken rows look planted, not generated). */
const BLOCK_ROW_GAP_CHANCE = 0.3;
/** Clear space between a crown edge and any wall, m. */
const WALL_CLEARANCE_M = 0.8;
/** Minimum distance between two trees' trunks, m. */
const TREE_SPACING_M = 4.5;
/** Crown radius per species at scale 1, m (matches volumetric-trees SPECIES_SHAPES). */
const CROWN_RADIUS_M: Record<TreeSpecies, number> = {
  spruce: 2.9,
  oak: 3.8,
  poplar: 1.8,
  birch: 2.4,
  linden: 3.5,
  willow: 4.2,
};
/** Road centre-line clearance (half the carriageway plus verge), m. */
const ROAD_CLEARANCE_M: Record<string, number> = {
  primary: 9.5,
  secondary: 8.5,
  tertiary: 7.5,
  unclassified: 6.5,
  residential: 5.5,
  living_street: 5,
  pedestrian: 4,
};
const DEFAULT_ROAD_CLEARANCE_M = 6;
/** Spatial hash cell for buildings, roads and trees, m. */
const GRID_M = 48;

/** [species, weight, scaleMin, scaleMax]: fruit trees are small oaks/lindens. */
type Mix = readonly (readonly [TreeSpecies, number, number, number])[];
const HOUSE_MIX: Mix = [
  ['oak', 0.34, 0.5, 0.78],
  ['linden', 0.22, 0.55, 0.85],
  ['birch', 0.14, 0.7, 1.0],
  ['spruce', 0.1, 0.45, 0.75],
  ['poplar', 0.12, 0.8, 1.1],
  ['willow', 0.08, 0.6, 0.85],
];
const BLOCK_MIX: Mix = [
  ['poplar', 0.3, 0.9, 1.25],
  ['linden', 0.3, 0.8, 1.15],
  ['birch', 0.25, 0.85, 1.2],
  ['oak', 0.15, 0.8, 1.1],
];

function hash01(a: number, b: number, salt: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function pickMix(mix: Mix, r: number, r2: number): { species: TreeSpecies; scale: number } {
  let acc = 0;
  for (const [species, weight, lo, hi] of mix) {
    acc += weight;
    if (r <= acc) return { species, scale: lo + (hi - lo) * r2 };
  }
  const last = mix[mix.length - 1]!;
  return { species: last[0], scale: last[2] };
}

class Grid<T> {
  private readonly cells = new Map<string, T[]>();
  add(minX: number, minZ: number, maxX: number, maxZ: number, item: T): void {
    for (let cx = Math.floor(minX / GRID_M); cx <= Math.floor(maxX / GRID_M); cx++) {
      for (let cz = Math.floor(minZ / GRID_M); cz <= Math.floor(maxZ / GRID_M); cz++) {
        const key = `${cx},${cz}`;
        const list = this.cells.get(key);
        if (list) list.push(item);
        else this.cells.set(key, [item]);
      }
    }
  }
  near(x: number, z: number): readonly T[] {
    return this.cells.get(`${Math.floor(x / GRID_M)},${Math.floor(z / GRID_M)}`) ?? [];
  }
}

/** Distance from a point to a convex quad (0 inside, either winding). */
function quadDistance(q: readonly number[], x: number, z: number): number {
  let best = Number.POSITIVE_INFINITY;
  let positive = 0;
  for (let i = 0; i < 4; i++) {
    const ax = q[i * 2]!;
    const az = q[i * 2 + 1]!;
    const bx = q[((i + 1) % 4) * 2]!;
    const bz = q[((i + 1) % 4) * 2 + 1]!;
    if ((bx - ax) * (z - az) - (bz - az) * (x - ax) >= 0) positive++;
    best = Math.min(best, segmentDistance(ax, az, bx, bz, x, z));
  }
  return positive === 0 || positive === 4 ? 0 : best;
}

function segmentDistance(ax: number, az: number, bx: number, bz: number, x: number, z: number) {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / l2, 0), 1) : 0;
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}

/** Plans yard/courtyard trees as manifest rows (species index into TREE_SPECIES). */
export function planYardTrees(input: YardTreeInput): TreeRow[] {
  const buildings = new Grid<number>();
  input.buildings.forEach((b, i) => {
    if (b.length < 8) return;
    const xs = [b[0]!, b[2]!, b[4]!, b[6]!];
    const zs = [b[1]!, b[3]!, b[5]!, b[7]!];
    buildings.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), i);
  });
  const roads = new Grid<readonly [number, number, number, number, number]>();
  for (const [kind, pts] of input.roads) {
    const clear = ROAD_CLEARANCE_M[kind] ?? DEFAULT_ROAD_CLEARANCE_M;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i]!;
      const [bx, bz] = pts[i + 1]!;
      if (ax === undefined || az === undefined || bx === undefined || bz === undefined) continue;
      const pad = clear + 6;
      roads.add(
        Math.min(ax, bx) - pad,
        Math.min(az, bz) - pad,
        Math.max(ax, bx) + pad,
        Math.max(az, bz) + pad,
        [ax, az, bx, bz, clear],
      );
    }
  }
  const trees = new Grid<readonly [number, number]>();
  for (const row of input.existing ?? [])
    trees.add(row[0], row[2], row[0], row[2], [row[0], row[2]]);

  const out: TreeRow[] = [];
  const tryPlant = (x: number, z: number, species: TreeSpecies, scale: number, seed: number) => {
    const crown = CROWN_RADIUS_M[species] * scale * 0.75;
    for (const i of buildings.near(x, z)) {
      if (quadDistance(input.buildings[i]!, x, z) < crown + WALL_CLEARANCE_M) return;
    }
    for (const [ax, az, bx, bz, clear] of roads.near(x, z)) {
      if (segmentDistance(ax, az, bx, bz, x, z) < clear + crown * 0.5) return;
    }
    for (const [tx, tz] of trees.near(x, z)) {
      if (Math.hypot(tx - x, tz - z) < TREE_SPACING_M) return;
    }
    trees.add(x, z, x, z, [x, z]);
    const yaw = hash01(seed, 7, 31) * Math.PI * 2;
    const y = terrainHeight(input.terrain, x, z);
    out.push([x, y, z, scale, TREE_SPECIES.indexOf(species), yaw]);
  };

  input.buildings.forEach((b, i) => {
    // Walls and towers of a landmark model have no yard to plant.
    if (b.length < 8 || b[10] === 1) return;
    const p0x = b[0]!;
    const p0z = b[1]!;
    const ux = b[2]! - p0x;
    const uz = b[3]! - p0z;
    const vx = b[6]! - p0x;
    const vz = b[7]! - p0z;
    const lu = Math.hypot(ux, uz);
    const lv = Math.hypot(vx, vz);
    if (lu < 1 || lv < 1) return;
    const cx = (b[0]! + b[2]! + b[4]! + b[6]!) / 4;
    const cz = (b[1]! + b[3]! + b[5]! + b[7]!) / 4;
    // Unit axes: `a` along the longer side, `n` across it.
    const long = lu >= lv;
    const ax = (long ? ux : vx) / (long ? lu : lv);
    const az = (long ? uz : vz) / (long ? lu : lv);
    const halfA = (long ? lu : lv) / 2;
    const halfN = (long ? lv : lu) / 2;
    const nx = -az;
    const nz = ax;
    if (lu * lv >= BLOCK_AREA_M2) {
      for (const side of [-1, 1]) {
        const gap =
          BLOCK_ROW_GAP_M[0] + (BLOCK_ROW_GAP_M[1] - BLOCK_ROW_GAP_M[0]) * hash01(i, side, 3);
        const spacing =
          BLOCK_ROW_SPACING_M[0] +
          (BLOCK_ROW_SPACING_M[1] - BLOCK_ROW_SPACING_M[0]) * hash01(i, side, 5);
        const slots = Math.max(1, Math.floor((halfA * 2) / spacing));
        const kind = pickMix(BLOCK_MIX, hash01(i, side, 11), 0.5);
        for (let s = 0; s < slots; s++) {
          if (hash01(i, s * 2 + side, 13) < BLOCK_ROW_GAP_CHANCE) continue;
          const t = (s + 0.5) * spacing - halfA + (hash01(i, s, 17) - 0.5) * 2;
          const d = halfN + gap + (hash01(i, s, 19) - 0.5) * 1.5;
          const scale = kind.scale * (0.9 + 0.2 * hash01(i, s, 23));
          tryPlant(
            cx + ax * t + nx * d * side,
            cz + az * t + nz * d * side,
            kind.species,
            scale,
            i * 64 + s,
          );
        }
      }
      return;
    }
    const r = hash01(i, 0, 41);
    const count =
      r < HOUSE_TREE_ODDS[0] ? 0 : r < HOUSE_TREE_ODDS[1] ? 1 : r < HOUSE_TREE_ODDS[2] ? 2 : 3;
    for (let k = 0; k < count; k++) {
      const pick = pickMix(HOUSE_MIX, hash01(i, k, 43), hash01(i, k, 47));
      // Any of the four sides; behind-the-house sides win more often by road clearance.
      const sideR = hash01(i, k, 53);
      const acrossLong = sideR < 0.6;
      const sign = hash01(i, k, 59) < 0.5 ? -1 : 1;
      const gap =
        HOUSE_TREE_GAP_M[0] + (HOUSE_TREE_GAP_M[1] - HOUSE_TREE_GAP_M[0]) * hash01(i, k, 61);
      const slide = (hash01(i, k, 67) - 0.5) * 2;
      const x = acrossLong
        ? cx + nx * (halfN + gap) * sign + ax * slide * (halfA + 2)
        : cx + ax * (halfA + gap) * sign + nx * slide * (halfN + 2);
      const z = acrossLong
        ? cz + nz * (halfN + gap) * sign + az * slide * (halfA + 2)
        : cz + az * (halfA + gap) * sign + nz * slide * (halfN + 2);
      tryPlant(x, z, pick.species, pick.scale, i * 64 + 32 + k);
    }
  });
  return out;
}
