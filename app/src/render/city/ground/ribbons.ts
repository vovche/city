// What the shader must know about the streets of a tile and no vertex says: how wide the ribbon of
// asphalt around it is, and whether a pavement is laid with slabs or only trodden. One byte per
// vertex, the same on a whole connected ribbon. Pure, runs in the worker.
import { weld } from '../page-pieces';
import type { SourcePart } from '../page-source';

/** Metres per unit of the texture coordinates of the map: roads, pavements. */
export const ROAD_UV_M = 4;
export const WALK_UV_M = 2.4;
/** Steps of the byte of a road per metre of its half width; 0 = no road coordinates. */
export const WIDTH_STEPS = 10;
/** The byte of a pavement. */
export const WALK = { unknown: 0, slabs: 100, verge: 200 } as const;

const ROAD = /^(region_)?road_(major|minor|service|sett)$/;
const SETTS = /road_sett$/;
const PAVEMENT = /^sidewalk(_pavers)?$/;
/** Future packages write a code of 8 whole units into v; it means nothing to the picture. */
const CODE_UNITS = 8;
const WIDTHS_M = { least: 1.2, most: 15 } as const;
/** Vertices at the edge pile up at one offset; bends stray from it. */
const BIN_M = 0.1;
const EDGE_SHARE = 0.25;
/** Streets this narrow have slabs only beside tall houses. */
const LOCAL_HALF_M = 4.2;
const WIDE_PAVEMENT_M = 1.9;
/** A pavement looks for its street and for tall houses this far away, m. */
const STREET_CELL_M = 1;
const TOWN_CELL_M = 24;
const TALL_M = 9;

/** The exporter turns v upside down; this is the map's own v, m from the middle of the ribbon. */
export function offsetM(v: number, unitM: number): number {
  const own = 1 - v;
  return (own - CODE_UNITS * Math.round(own / CODE_UNITS)) * unitM;
}

interface Ribbons {
  /** Number of the ribbon of every vertex. */
  of: Uint32Array;
  count: number;
}

export function connectedRibbons(part: SourcePart): Ribbons {
  const { positions, indices } = part;
  const place = weld(positions);
  const parent = Int32Array.from(place);
  const root = (start: number): number => {
    let i = start;
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = root(indices[t]!);
    parent[root(indices[t + 1]!)] = a;
    parent[root(indices[t + 2]!)] = a;
  }
  const of = new Uint32Array(place.length);
  const numbers = new Map<number, number>();
  for (let v = 0; v < of.length; v++) {
    const r = root(v);
    let n = numbers.get(r);
    if (n === undefined) numbers.set(r, (n = numbers.size));
    of[v] = n;
  }
  return { of, count: numbers.size };
}

/** Texture coordinates that only repeat the place on the map say nothing about a street. */
function isWorldUv({ positions, uv }: SourcePart, unitM: number): boolean {
  let same = 0;
  const count = uv!.length / 2;
  for (let v = 0; v < count; v++)
    if (Math.abs(uv![v * 2]! - positions[v * 3]! / unitM) < 0.02) same++;
  return same > count / 2;
}

/** Widest offset at which many vertices of a ribbon lie, m; 0 when there is none. */
function edgeOffset(offsets: readonly number[]): number {
  const bins = new Map<number, number>();
  for (const offset of offsets) {
    const bin = Math.round(Math.abs(offset) / BIN_M);
    bins.set(bin, (bins.get(bin) ?? 0) + 1);
  }
  let best = 0;
  for (const [bin, count] of bins) {
    const near = count + (bins.get(bin - 1) ?? 0) + (bins.get(bin + 1) ?? 0);
    if (near >= offsets.length * EDGE_SHARE && bin > best) best = bin;
  }
  // The support of a bin reaches one bin further out than the edge itself.
  if ((bins.get(best - 1) ?? 0) > (bins.get(best) ?? 0)) best--;
  const width = best * BIN_M;
  return width >= WIDTHS_M.least && width <= WIDTHS_M.most ? width : 0;
}

function widths(part: SourcePart, unitM: number): { ribbons: Ribbons; width: Float32Array } {
  const ribbons = connectedRibbons(part);
  const offsets = Array.from({ length: ribbons.count }, (): number[] => []);
  for (let v = 0; v < ribbons.of.length; v++)
    offsets[ribbons.of[v]!]!.push(offsetM(part.uv![v * 2 + 1]!, unitM));
  return { ribbons, width: Float32Array.from(offsets, edgeOffset) };
}

const cellKey = (x: number, z: number, cell: number): number =>
  Math.floor(x / cell) * 65536 + Math.floor(z / cell);

/** Half width of the street that begins where a pavement ends, by place, m. */
type StreetIndex = Map<number, number>;

function indexStreet(streets: StreetIndex, { positions: p }: SourcePart, half: Uint8Array): void {
  for (let v = 0; v < half.length; v++) {
    if (!half[v]) continue;
    const key = cellKey(p[v * 3]!, p[v * 3 + 2]!, STREET_CELL_M);
    streets.set(key, Math.max(streets.get(key) ?? 0, half[v]! / WIDTH_STEPS));
  }
}

function streetBeside(streets: StreetIndex, x: number, z: number): number {
  let widest = 0;
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++)
      widest = Math.max(
        widest,
        streets.get(cellKey(x + dx * STREET_CELL_M, z + dz * STREET_CELL_M, STREET_CELL_M)) ?? 0,
      );
  return widest;
}

/** Cells of the town with a tall house in them, and the ones around. */
function tallCells(
  parts: readonly SourcePart[],
  isHouse: (material: string) => boolean,
): Set<number> {
  const heights = new Map<number, [low: number, high: number]>();
  for (const { material, positions: p } of parts) {
    if (!isHouse(material)) continue;
    for (let i = 0; i < p.length; i += 3) {
      const key = cellKey(p[i]!, p[i + 2]!, TOWN_CELL_M);
      const range = heights.get(key);
      const y = p[i + 1]!;
      if (!range) heights.set(key, [y, y]);
      else {
        if (y < range[0]) range[0] = y;
        if (y > range[1]) range[1] = y;
      }
    }
  }
  const tall = new Set<number>();
  for (const [key, [low, high]] of heights)
    if (high - low > TALL_M)
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) tall.add(key + dx * 65536 + dz);
  return tall;
}

function pavementBytes(
  part: SourcePart,
  streets: StreetIndex,
  tall: ReadonlySet<number>,
): Uint8Array {
  const { ribbons, width } = widths(part, WALK_UV_M);
  // An old town paves even its narrowest lanes.
  if (part.material === 'sidewalk_pavers')
    return new Uint8Array(ribbons.of.length).fill(WALK.slabs);
  const p = part.positions;
  const votes = Array.from({ length: ribbons.count }, () => ({
    local: 0,
    wide: 0,
    tall: 0,
    all: 0,
  }));
  for (let v = 0; v < ribbons.of.length; v++) {
    const vote = votes[ribbons.of[v]!]!;
    const x = p[v * 3]!;
    const z = p[v * 3 + 2]!;
    const half = streetBeside(streets, x, z);
    vote.all++;
    if (half > LOCAL_HALF_M) vote.wide++;
    else if (half) vote.local++;
    if (tall.has(cellKey(x, z, TOWN_CELL_M))) vote.tall++;
  }
  const kinds = votes.map((vote, i) => {
    if (width[i]! > WIDE_PAVEMENT_M || vote.wide > vote.local) return WALK.slabs;
    return vote.tall * 3 > vote.all ? WALK.slabs : WALK.verge;
  });
  return Uint8Array.from(ribbons.of, ribbon => kinds[ribbon]!);
}

/** Gives the flat parts of a tile their byte (`SourcePart.ribbon`). */
export function markRibbons(
  parts: readonly SourcePart[],
  isHouse: (material: string) => boolean,
): void {
  const streets: StreetIndex = new Map();
  for (const part of parts) {
    if (!ROAD.test(part.material)) continue;
    if (!part.uv || isWorldUv(part, ROAD_UV_M)) {
      // Setts without a street of their own lie by the axes of the map.
      if (SETTS.test(part.material)) part.ribbon = new Uint8Array(part.positions.length / 3);
      continue;
    }
    const { ribbons, width } = widths(part, ROAD_UV_M);
    part.ribbon = Uint8Array.from(ribbons.of, ribbon => Math.round(width[ribbon]! * WIDTH_STEPS));
    indexStreet(streets, part, part.ribbon);
  }
  const pavements = parts.filter(({ material, uv }) => PAVEMENT.test(material) && uv);
  if (!pavements.length) return;
  const tall = tallCells(parts, isHouse);
  for (const part of pavements) part.ribbon = pavementBytes(part, streets, tall);
}
