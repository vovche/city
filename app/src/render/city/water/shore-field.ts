// How far every place of the town is from the edge of the water, as a byte map on the grid of the
// height map: the soft edge of the water, the mud of its banks and the reeds all read it. Built from
// the water triangles of the tiles as they arrive. Pure.
import { surfaceHeightAt, type PreparedSurface } from '../../../drive/surface-arrays';
import { createWaterCells } from '../../../drive/water-cells';
import { outlineOf } from './shore-outline';

/** Metres between byte 0 (far on land) and byte 255 (far out on the water). */
export const SHORE_RANGE_M = 25.4;
/** Farthest distance the map can tell, m. */
export const SHORE_REACH_M = SHORE_RANGE_M / 2;

/** Shores are cut into pieces of at most this length, m. */
const PIECE_M = 4;
/** A shore with water this far behind it, m, is a seam between two tiles or two rivers. */
const BEHIND_M = 0.35;
/** Levels of a lake differ by less than this, m; a river falls. */
const FLAT_M = 0.02;
/** Gentlest slope of the ground under a lake that is still believed. */
const LEAST_SLOPE = 0.04;

export interface ShoreGrid {
  x0: number;
  z0: number;
  /** Texels per side and metres per texel; a value belongs to the middle of its texel. */
  size: number;
  texelM: number;
}

/** Texels that changed: first column and row, width, height. */
export interface ShoreRect {
  x: number;
  z: number;
  width: number;
  height: number;
}

export interface ShoreField {
  readonly grid: ShoreGrid;
  readonly bytes: Uint8Array;
  /** Takes the water of a tile in; null when nothing changes. */
  addTile(id: string, water: PreparedSurface | null): ShoreRect | null;
  /** The ground of a place has changed: the lakes there get their shores anew. */
  redraw(bounds: PreparedSurface['bounds'], except: string | null): ShoreRect[];
  /** Metres from the edge of the water, more than zero in the water. */
  insideAt(x: number, z: number): number;
  /** The water a place at a distance `inside` from its edge belongs to. */
  waterNear(x: number, z: number, inside: number): { level: number; still: boolean } | null;
}

/** x0, z0, x1, z1 of a piece of shore. */
type Pieces = Float32Array;

interface Tile {
  water: PreparedSurface;
  flat: boolean;
  pieces: Pieces;
}

export const shoreByte = (inside: number): number =>
  Math.max(0, Math.min(255, Math.round(127.5 + (inside * 255) / SHORE_RANGE_M)));
export const shoreMetres = (byte: number): number => ((byte - 127.5) * SHORE_RANGE_M) / 255;

const touches = (a: PreparedSurface['bounds'], b: PreparedSurface['bounds'], by: number): boolean =>
  a.minX - by <= b.maxX && b.minX - by <= a.maxX && a.minZ - by <= b.maxZ && b.minZ - by <= a.maxZ;

const isFlat = ({ triangles }: PreparedSurface): boolean => {
  let low = Infinity;
  let high = -Infinity;
  for (let i = 1; i < triangles.length; i += 3) {
    low = Math.min(low, triangles[i]!);
    high = Math.max(high, triangles[i]!);
  }
  return high - low < FLAT_M;
};

const sameWater = (a: PreparedSurface, b: PreparedSurface): boolean =>
  a.triangles.length === b.triangles.length &&
  a.bounds.minX === b.bounds.minX &&
  a.bounds.minZ === b.bounds.minZ;

/**
 * `groundAt`: bare terrain, which rises out of the flat plates that lakes are. `given`: distances
 * that came with the map and stay as they are.
 */
export function createShoreField(
  grid: ShoreGrid,
  groundAt: (x: number, z: number) => number,
  given: Uint8Array | null = null,
): ShoreField {
  const bytes = given ?? new Uint8Array(grid.size * grid.size);
  const { x0, z0, size, texelM } = grid;
  const tiles = new Map<string, Tile>();
  const cells = createWaterCells(tiles, tile => tile.water);

  function levelAt(x: number, z: number): number | null {
    let best: number | null = null;
    for (const { water } of cells.at(x, z)) {
      const { bounds: b } = water;
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
      const y = surfaceHeightAt(water, x, z);
      if (y !== null && (best === null || y > best)) best = y;
    }
    return best;
  }

  function stillAt(x: number, z: number, level: number): boolean {
    for (const { water, flat } of cells.at(x, z))
      if (flat && surfaceHeightAt(water, x, z) === level) return true;
    return false;
  }

  function cutPieces({ water: { triangles }, flat }: Pick<Tile, 'water' | 'flat'>): Pieces {
    const outline = outlineOf(triangles);
    const out: number[] = [];
    for (let e = 0; e < outline.length; e += 6) {
      const [ax, az, bx, bz, nx, nz] = outline.subarray(e, e + 6) as unknown as number[];
      const count = Math.ceil(Math.hypot(bx! - ax!, bz! - az!) / PIECE_M);
      for (let i = 0; i < count; i++) {
        const [f, g] = [i / count, (i + 1) / count];
        const px = ax! + (bx! - ax!) * f;
        const pz = az! + (bz! - az!) * f;
        const qx = ax! + (bx! - ax!) * g;
        const qz = az! + (bz! - az!) * g;
        // The rim of a lake that lies under its banks is no shore: the ground tells where that is.
        if (flat && groundAt((px + qx) / 2, (pz + qz) / 2) > triangles[1]! + FLAT_M) continue;
        const behind = levelAt((px + qx) / 2 + nx! * BEHIND_M, (pz + qz) / 2 + nz! * BEHIND_M);
        if (behind === null) out.push(px, pz, qx, qz);
      }
    }
    return Float32Array.from(out);
  }

  /** Smallest distance to any piece, squared, for the texels of a rectangle. */
  function measure(rect: ShoreRect): Float32Array {
    const { x: fromX, z: fromZ, width, height } = rect;
    const best = new Float32Array(width * height).fill(SHORE_REACH_M * SHORE_REACH_M);
    for (const { pieces } of tiles.values())
      for (let e = 0; e < pieces.length; e += 4) {
        // In texels, counted from the middle of the first one.
        const ax = (pieces[e]! - x0) / texelM - 0.5 - fromX;
        const az = (pieces[e + 1]! - z0) / texelM - 0.5 - fromZ;
        const dx = (pieces[e + 2]! - x0) / texelM - 0.5 - fromX - ax;
        const dz = (pieces[e + 3]! - z0) / texelM - 0.5 - fromZ - az;
        const reach = SHORE_REACH_M / texelM;
        const minX = Math.max(0, Math.ceil(ax + Math.min(0, dx) - reach));
        const maxX = Math.min(width - 1, Math.floor(ax + Math.max(0, dx) + reach));
        const minZ = Math.max(0, Math.ceil(az + Math.min(0, dz) - reach));
        const maxZ = Math.min(height - 1, Math.floor(az + Math.max(0, dz) + reach));
        const squared = dx * dx + dz * dz || 1;
        for (let iz = minZ; iz <= maxZ; iz++)
          for (let ix = minX; ix <= maxX; ix++) {
            const along = Math.max(0, Math.min(1, ((ix - ax) * dx + (iz - az) * dz) / squared));
            const rx = ix - ax - along * dx;
            const rz = iz - az - along * dz;
            const distance = (rx * rx + rz * rz) * texelM * texelM;
            if (distance < best[iz * width + ix]!) best[iz * width + ix] = distance;
          }
      }
    return best;
  }

  /** Metres to where the ground comes out of a flat lake, negative where it stands above it. */
  function toGround(x: number, z: number, level: number): number {
    const ground = groundAt(x, z);
    const slope = Math.hypot(
      groundAt(x + 2, z) - groundAt(x - 2, z),
      groundAt(x, z + 2) - groundAt(x, z - 2),
    );
    if (slope !== slope || ground !== ground) return SHORE_REACH_M;
    return (level - ground) / Math.max(slope / 4, LEAST_SLOPE);
  }

  function draw(rect: ShoreRect): void {
    if (given) return;
    const best = measure(rect);
    for (let iz = 0; iz < rect.height; iz++)
      for (let ix = 0; ix < rect.width; ix++) {
        const x = x0 + (rect.x + ix + 0.5) * texelM;
        const z = z0 + (rect.z + iz + 0.5) * texelM;
        const level = levelAt(x, z);
        let inside = Math.sqrt(best[iz * rect.width + ix]!) * (level === null ? -1 : 1);
        if (level !== null && stillAt(x, z, level))
          inside = Math.min(inside, toGround(x, z, level));
        bytes[(rect.z + iz) * size + rect.x + ix] = shoreByte(inside);
      }
  }

  function around({ bounds: b }: PreparedSurface): ShoreRect | null {
    const at = (metres: number, from: number): number =>
      Math.max(0, Math.min(size, Math.round((metres - from) / texelM)));
    const x = at(b.minX - SHORE_REACH_M, x0);
    const z = at(b.minZ - SHORE_REACH_M, z0);
    const width = at(b.maxX + SHORE_REACH_M, x0) - x;
    const height = at(b.maxZ + SHORE_REACH_M, z0) - z;
    return width > 0 && height > 0 ? { x, z, width, height } : null;
  }

  function insideAt(x: number, z: number): number {
    const u = Math.max(0, Math.min(size - 1.001, (x - x0) / texelM - 0.5));
    const v = Math.max(0, Math.min(size - 1.001, (z - z0) / texelM - 0.5));
    const [ix, iz] = [Math.floor(u), Math.floor(v)];
    const [fx, fz] = [u - ix, v - iz];
    const at = iz * size + ix;
    return shoreMetres(
      (bytes[at]! * (1 - fx) + bytes[at + 1]! * fx) * (1 - fz) +
        (bytes[at + size]! * (1 - fx) + bytes[at + size + 1]! * fx) * fz,
    );
  }

  /** Where the bank ends and the water surely is there, m. */
  const WET_M = 1;

  return {
    grid,
    bytes,
    insideAt,
    waterNear(x, z, inside) {
      let [wetX, wetZ] = [x, z];
      if (inside < WET_M) {
        const gx = insideAt(x + 1, z) - insideAt(x - 1, z);
        const gz = insideAt(x, z + 1) - insideAt(x, z - 1);
        const length = Math.hypot(gx, gz);
        if (length < 1e-3) return null;
        wetX += (gx / length) * (WET_M - inside);
        wetZ += (gz / length) * (WET_M - inside);
      }
      const level = levelAt(wetX, wetZ);
      if (level === null) return null;
      return { level, still: stillAt(wetX, wetZ, level) };
    },
    addTile(id, water) {
      const old = tiles.get(id)?.water;
      // Water does not move: a tile that left is still known, and its next version is the same.
      if (!water || (old && sameWater(water, old))) return null;
      tiles.set(id, { water, flat: isFlat(water), pieces: new Float32Array(0) });
      cells.clear();
      for (const tile of tiles.values())
        if (touches(tile.water.bounds, water.bounds, 1)) tile.pieces = cutPieces(tile);
      const rect = around(water);
      if (rect) draw(rect);
      return rect;
    },
    redraw(bounds, except) {
      const rects: ShoreRect[] = [];
      const changed = [...tiles].filter(
        ([, { water, flat }]) => flat && touches(water.bounds, bounds, 1),
      );
      for (const [, tile] of changed) tile.pieces = cutPieces(tile);
      for (const [id, { water }] of changed) {
        const rect = id === except ? null : around(water);
        if (!rect) continue;
        draw(rect);
        rects.push(rect);
      }
      return rects;
    },
  };
}
