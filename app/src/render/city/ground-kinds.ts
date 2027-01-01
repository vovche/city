// What lies on top of every square metre of a tile: lawn, road, paving ... Drawn from its own flat
// triangles, so grass, walkers and wheels agree with the picture. Pure, runs in the worker.
import { groundLevel } from './page-classify';
import type { GroundSoup } from './ground-grid';

/** Number of a kind in the map; 0 where the tile has no ground. */
export const GROUND_KIND = {
  none: 0,
  terrain: 1,
  lawn: 2,
  meadow: 3,
  forest: 4,
  field: 5,
  sand: 6,
  /** Trodden paths and paths to houses. */
  path: 7,
  /** Dirt and gravel roads, shoulders, ballast. */
  track: 8,
  paving: 9,
  asphalt: 10,
  /** Wet banks of rivers. */
  bank: 11,
} as const;
export type GroundKind = (typeof GROUND_KIND)[keyof typeof GROUND_KIND];

/** Material names, first match wins. */
const KINDS: readonly (readonly [RegExp, GroundKind])[] = [
  [
    /^(region_)?road_(major|minor|service|concrete|sett|marking)|asphalt|^bump_/,
    GROUND_KIND.asphalt,
  ],
  [/sidewalk/, GROUND_KIND.paving],
  [/shoulder|road_dirt|road_gravel|ballast/, GROUND_KIND.track],
  [/path/, GROUND_KIND.path],
  [/forest/, GROUND_KIND.forest],
  [/sand/, GROUND_KIND.sand],
  [/wet_bank/, GROUND_KIND.bank],
  [/meadow|wild/, GROUND_KIND.meadow],
  [/field/, GROUND_KIND.field],
  [/^(ground_|green_|yard_)/, GROUND_KIND.lawn],
];

export const groundKindOf = (material: string): GroundKind =>
  KINDS.find(([names]) => names.test(material))?.[1] ?? GROUND_KIND.terrain;

/** Cells per side of a tile: 1 m in the town, 2 m in the region around it. */
export const KIND_CELLS = 920;

/** For short spans a direct write avoids a typed-array fill per triangle row. */
const SHORT_SPAN_CELLS = 24;

export interface GroundKinds {
  x0: number;
  z0: number;
  cellM: number;
  /** `KIND_CELLS` squared, row by row, z outer. */
  data: Uint8Array;
}

export interface GroundPart extends GroundSoup {
  material: string;
}

/** Higher layers win; the parts may come in any order. */
export function drawGroundKinds(
  parts: Iterable<GroundPart>,
  [x0, z0, x1]: readonly [number, number, number, number],
): GroundKinds {
  const cellM = (x1 - x0) / KIND_CELLS;
  const data = new Uint8Array(KIND_CELLS * KIND_CELLS);
  const layers = [...parts].map(part => ({ part, level: groundLevel(part.material) }));
  layers.sort((a, b) => a.level - b.level);
  for (const { part } of layers) {
    const { positions: p, indices } = part;
    const kind = groundKindOf(part.material);
    for (let t = 0; t + 2 < indices.length; t += 3) {
      const a = indices[t]! * 3;
      const b = indices[t + 1]! * 3;
      const c = indices[t + 2]! * 3;
      // In cells, counted from the middle of the first one.
      const ax = (p[a]! - x0) / cellM - 0.5;
      const az = (p[a + 2]! - z0) / cellM - 0.5;
      const bx = (p[b]! - x0) / cellM - 0.5 - ax;
      const bz = (p[b + 2]! - z0) / cellM - 0.5 - az;
      const cx = (p[c]! - x0) / cellM - 0.5 - ax;
      const cz = (p[c + 2]! - z0) / cellM - 0.5 - az;
      const det = bx * cz - cx * bz;
      if (Math.abs(det) < 1e-9) continue;
      const minZ = Math.max(0, Math.ceil(az + Math.min(0, bz, cz)));
      const maxZ = Math.min(KIND_CELLS - 1, Math.floor(az + Math.max(0, bz, cz)));
      const minX = Math.max(0, Math.ceil(ax + Math.min(0, bx, cx)));
      const maxX = Math.min(KIND_CELLS - 1, Math.floor(ax + Math.max(0, bx, cx)));
      if (minX > maxX || minZ > maxZ) continue;
      // u, v and 1 - u - v grow along x by these steps; each must stay at or above zero.
      const steps = [cz / det, -bz / det, (bz - cz) / det];
      for (let iz = minZ; iz <= maxZ; iz++) {
        // The stretch of this row inside the triangle, from its three edges.
        let from = minX;
        let to = maxX;
        const z = iz - az;
        const starts = [(-z * cx) / det, (z * bx) / det, 1 - (z * (bx - cx)) / det];
        for (let k = 0; k < 3; k++) {
          const step = steps[k]!;
          const start = starts[k]! + 1e-6;
          if (Math.abs(step) < 1e-12) {
            if (start < 0) to = -1;
          } else if (step > 0) from = Math.max(from, Math.ceil(ax - start / step));
          else to = Math.min(to, Math.floor(ax - start / step));
        }
        if (to >= from) {
          const row = iz * KIND_CELLS;
          if (to - from + 1 <= SHORT_SPAN_CELLS) {
            for (let x = from; x <= to; x++) data[row + x] = kind;
          } else data.fill(kind, row + from, row + to + 1);
        }
      }
    }
  }
  return { x0, z0, cellM, data };
}

/** Kind at a place, `none` outside the map of the tile. */
export function kindAt({ x0, z0, cellM, data }: GroundKinds, x: number, z: number): GroundKind {
  const ix = Math.floor((x - x0) / cellM);
  const iz = Math.floor((z - z0) / cellM);
  if (ix < 0 || iz < 0 || ix >= KIND_CELLS || iz >= KIND_CELLS) return GROUND_KIND.none;
  return data[iz * KIND_CELLS + ix] as GroundKind;
}
