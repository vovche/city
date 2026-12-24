/** Deterministic ground detail placement from world-space city triangles. No Babylon scene state. */
import type { MeshLayerId } from '../layer-families';
import {
  heightAt,
  PATCH_M,
  patchKey,
  read,
  touches,
  type Soup,
  type TileIndex,
  type Triangle,
} from './detail-index';

export { indexTriangles, PATCH_M, patchKey, type Soup, type TileIndex } from './detail-index';

const PLANT_CELL_M = 2.5;
const DECAL_CELL_M = 8;
/** Keeps the decal lattice and its random stream apart from the plants'. */
const DECAL_SALT = 7919;
/** Spacing of the world-space noise that gathers fallow growth into clumps. */
const CLUMP_M = 11;
const CLUMP_SALT = 104729;
/** Noise below the floor is bare soil; over the next span the density ramps to full. */
const CLUMP_FLOOR = 0.42;
const CLUMP_RAMP = 0.25;
/** Minimum upward component of the unit normal: ground steeper than ~32° grows nothing. */
const MIN_GROUND_NORMAL_Y = 0.85;
/** Placement jitter, as fractions of a cell: inset from the edge and usable span. */
const CELL_INSET_RATIO = 0.1;
const CELL_SPAN_RATIO = 0.8;
/** Random size range, as ratios of the catalog size: minimum and added span. */
const DECAL_MIN_SCALE = 0.8;
const DECAL_SCALE_SPAN = 0.3;
const PLANT_MIN_SCALE = 0.7;
const PLANT_SCALE_SPAN = 0.5;
/** Half side of the square a decal must have asphalt under, as a ratio of its size. */
const DECAL_SUPPORT_RATIO = 0.38;
/** Radius kept clear of obstacles, as a ratio of the detail's size. */
const DECAL_CLEARANCE_RATIO = 0.48;
const PLANT_CLEARANCE_RATIO = 0.4;
/** Asphalt within this height of a decal corner supports it. */
const DECAL_SUPPORT_HEIGHT_M = 0.5;
/** Obstacles entirely this far below the ground are buried and hide nothing. */
const BURIED_DEPTH_M = 0.3;
/** Props starting this high are overhead (wires, signs). */
const OVERHEAD_PROP_HEIGHT_M = 1.5;

/** Approved atlas cells of every type, mixed by position. */
export const VARIANTS = 4;
const TYPES = [
  { name: 'grass-clumps', metres: 0.85, flat: false },
  { name: 'dandelion-fans', metres: 0.4, flat: false },
  { name: 'plantain-fans', metres: 0.35, flat: false },
  { name: 'mugwort-stems', metres: 1.25, flat: false },
  { name: 'reed-fans', metres: 2.4, flat: false },
  { name: 'chip-repairs', metres: 1.6, flat: true },
  { name: 'fatigue-webs', metres: 1.2, flat: true },
  { name: 'pothole-lips', metres: 0.95, flat: true },
];
const [GRASS, DANDELION, PLANTAIN, MUGWORT, REED, CHIP, CRACKS, POTHOLE] = [
  0, 1, 2, 3, 4, 5, 6, 7,
] as const;
/** One draw call per entry: type * VARIANTS + cell. */
export const DETAILS = TYPES.flatMap(({ name, flat }) =>
  Array.from({ length: VARIANTS }, (_, v) => ({ key: `atlas-${name}/${v}`, flat })),
);
/** Canvas size of each cell in metres, as approved in the catalog. */
export const DETAIL_METRES = TYPES.flatMap(t => Array<number>(VARIANTS).fill(t.metres));

interface Anchor {
  /** Chance that a placement cell gets a detail. */
  density: number;
  mix: [type: number, weight: number][];
  flat: boolean;
  /** Gathers detail into patches; `density` is then the chance at a patch's heart. */
  clumped: boolean;
  /** Plant size relative to the catalog. */
  height: number;
}
const anchors = new Map<string, Anchor>();
function anchor(
  names: string,
  density: number,
  mix: Anchor['mix'],
  { clumped = false, height = 1 } = {},
) {
  const value = { density, mix, flat: TYPES[mix[0]![0]]!.flat, clumped, height };
  for (const name of names.split(' ')) anchors.set(name, value);
}
anchor('green_grass ground_grass_0 ground_grass_1 ground_grass_2', 0.34, [
  [GRASS, 6],
  [DANDELION, 2],
  [PLANTAIN, 1],
]);
anchor('green_meadow_a green_meadow_b green_meadow_c', 0.42, [
  [GRASS, 8],
  [DANDELION, 1],
  [MUGWORT, 1],
]);
// Dry fallow stubble: low tufts in patches, nothing tall or flowering.
anchor(
  'ground_field_3',
  0.6,
  [
    [GRASS, 5],
    [PLANTAIN, 1],
  ],
  { clumped: true, height: 0.75 },
);
anchor('green_park', 0.2, [
  [GRASS, 2],
  [DANDELION, 4],
  [PLANTAIN, 2],
]);
anchor('green_forest green_cemetery', 0.12, [
  [GRASS, 3],
  [PLANTAIN, 2],
]);
anchor('shoulder_dirt', 0.16, [
  [PLANTAIN, 5],
  [DANDELION, 3],
  [MUGWORT, 1],
]);
anchor('ground_wet_bank', 0.3, [[REED, 1]]);
anchor('road_major', 0.05, [
  [CHIP, 2],
  [CRACKS, 3],
]);
anchor('road_minor region_road_minor', 0.11, [
  [CHIP, 4],
  [CRACKS, 3],
  [POTHOLE, 1],
]);
anchor('road_service yard_asphalt asphalt_plain', 0.16, [
  [CHIP, 4],
  [CRACKS, 3],
  [POTHOLE, 2],
]);

export const OBSTACLES: ReadonlySet<MeshLayerId> = new Set([
  'buildings',
  'roads',
  'water',
  'rail',
  'fences',
  'props',
]);

export interface Placement {
  detail: number;
  x: number;
  y: number;
  z: number;
  /** ground normal, pointing up */
  nx: number;
  ny: number;
  nz: number;
  yaw: number;
  scale: number;
  /** Stable 0..1; lower qualities keep the lowest ranks. */
  rank: number;
}

/** Soil that is drawn over lawns and grows nothing, but hides the grass under it. */
const BARE_SOIL = 'ground_sand';

export function relevant(material: string, layer: MeshLayerId) {
  return OBSTACLES.has(layer) || anchors.has(material) || material === BARE_SOIL;
}

function hash(x: number, z: number, salt: number) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1) ^ Math.imul(salt, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 0..1 from smooth value noise, a function of world position only. */
function clump(x: number, z: number) {
  const cx = Math.floor(x / CLUMP_M),
    cz = Math.floor(z / CLUMP_M);
  const u = x / CLUMP_M - cx,
    v = z / CLUMP_M - cz;
  const at = (i: number, j: number) => hash(cx + i, cz + j, CLUMP_SALT);
  const near = at(0, 0) + (at(1, 0) - at(0, 0)) * u;
  const far = at(0, 1) + (at(1, 1) - at(0, 1)) * u;
  const noise = near + (far - near) * v;
  return Math.max(0, Math.min(1, (noise - CLUMP_FLOOR) / CLUMP_RAMP));
}

interface Candidate extends Placement {
  material: string;
  radius: number;
  dead: boolean;
  /** plan corners of a decal that asphalt has not yet been found under */
  open: [number, number][];
}

/** All placements whose origin lies in one PATCH_M square. */
export function samplePatch(tiles: Iterable<TileIndex>, px: number, pz: number): Placement[] {
  const key = patchKey(px, pz);
  const minX = px * PATCH_M,
    minZ = pz * PATCH_M;
  const t: Triangle = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const cells = new Map<string, Candidate>();
  const list = [...tiles];
  const each = (visit: (soup: Soup) => void) => {
    for (const tile of list) {
      const bucket = tile.buckets.get(key);
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i += 2) {
        const soup = tile.soups[bucket[i]!]!;
        read(soup, bucket[i + 1]!, t);
        visit(soup);
      }
    }
  };

  each(soup => {
    const rule = soup.near ? anchors.get(soup.material) : undefined;
    if (!rule) return;
    const ux = t[3] - t[0],
      uy = t[4] - t[1],
      uz = t[5] - t[2];
    const vx = t[6] - t[0],
      vy = t[7] - t[1],
      vz = t[8] - t[2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1);
    if (!length) return;
    nx /= length;
    ny /= length;
    nz /= length;
    if (ny < MIN_GROUND_NORMAL_Y) return;
    const size = rule.flat ? DECAL_CELL_M : PLANT_CELL_M;
    const salt = rule.flat ? DECAL_SALT : 0;
    const x0 = Math.floor(Math.max(minX, Math.min(t[0], t[3], t[6])) / size) - 1;
    const x1 = Math.floor(Math.min(minX + PATCH_M, Math.max(t[0], t[3], t[6])) / size) + 1;
    const z0 = Math.floor(Math.max(minZ, Math.min(t[2], t[5], t[8])) / size) - 1;
    const z1 = Math.floor(Math.min(minZ + PATCH_M, Math.max(t[2], t[5], t[8])) / size) + 1;
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const chance = hash(cx, cz, salt + 1);
        if (chance >= rule.density) continue;
        const x = (cx + CELL_INSET_RATIO + CELL_SPAN_RATIO * hash(cx, cz, salt + 2)) * size;
        const z = (cz + CELL_INSET_RATIO + CELL_SPAN_RATIO * hash(cx, cz, salt + 3)) * size;
        if (x < minX || x >= minX + PATCH_M || z < minZ || z >= minZ + PATCH_M) continue;
        if (rule.clumped && chance >= rule.density * clump(x, z)) continue;
        const y = heightAt(t, x, z);
        if (y === undefined) continue;
        const id = `${salt}/${cx}/${cz}`;
        const old = cells.get(id);
        // Overlapping zones: the topmost surface is the visible one.
        if (old && (old.y > y || (old.y === y && old.material <= soup.material))) continue;
        let pick = hash(cx, cz, salt + 4) * rule.mix.reduce((sum, [, w]) => sum + w, 0);
        const type = rule.mix.find(([, w]) => (pick -= w) < 0)![0];
        // Depends on the cell only, so the camera and quality never swap artwork.
        const detail = type * VARIANTS + Math.floor(hash(cx, cz, salt + 8) * VARIANTS);
        const scale = rule.flat
          ? DECAL_MIN_SCALE + DECAL_SCALE_SPAN * hash(cx, cz, salt + 5)
          : (PLANT_MIN_SCALE + PLANT_SCALE_SPAN * hash(cx, cz, salt + 5)) * rule.height;
        const yaw = hash(cx, cz, salt + 6) * Math.PI * 2;
        const half = DETAIL_METRES[detail]! * scale * DECAL_SUPPORT_RATIO;
        const cos = Math.cos(yaw) * half,
          sin = Math.sin(yaw) * half;
        cells.set(id, {
          detail,
          x,
          y,
          z,
          nx,
          ny,
          nz,
          yaw,
          scale,
          rank: hash(cx, cz, salt + 7),
          material: soup.material,
          radius:
            DETAIL_METRES[detail]! *
            scale *
            (rule.flat ? DECAL_CLEARANCE_RATIO : PLANT_CLEARANCE_RATIO),
          dead: false,
          open: rule.flat
            ? [
                [x + cos - sin, z + sin + cos],
                [x - cos - sin, z - sin + cos],
                [x - cos + sin, z - sin - cos],
                [x + cos + sin, z + sin - cos],
              ]
            : [],
        });
      }
  });

  const found = [...cells.values()];
  if (!found.length) return found;
  each(soup => {
    const obstacle = OBSTACLES.has(soup.layer);
    const asphalt = anchors.get(soup.material)?.flat === true;
    if (!obstacle && !asphalt) return;
    const low = Math.min(t[1], t[4], t[7]),
      high = Math.max(t[1], t[4], t[7]);
    for (const c of found) {
      if (c.dead) continue;
      const flat = DETAILS[c.detail]!.flat;
      if (flat && asphalt) {
        if (c.open.length)
          c.open = c.open.filter(([x, z]) => {
            const y = heightAt(t, x, z);
            return y === undefined || Math.abs(y - c.y) > DECAL_SUPPORT_HEIGHT_M;
          });
        continue;
      }
      if (!obstacle || soup.material === c.material) continue;
      // Buried geometry hides nothing; wires and signs overhead do not stop weeds.
      if (
        high < c.y - BURIED_DEPTH_M ||
        (soup.layer === 'props' && low > c.y + OVERHEAD_PROP_HEIGHT_M)
      )
        continue;
      if (touches(t, c.x, c.z, c.radius)) c.dead = true;
    }
  });
  return found.filter(c => !c.dead && !c.open.length);
}
