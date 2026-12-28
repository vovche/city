// Texture coordinates for walls and panes that the map left without any: panes get one window
// each, blank private houses get bays with windows (facade-contract.ts). Pure, runs in the worker.
import {
  VILLAGE_WALL,
  blankHouse,
  FACADE_KIND,
  FACADE_KIND_STEP,
  facadeU,
  facadeV,
} from './facade-contract';
import { bareName } from './heroes/hero-names';
import type { SourcePart } from './page-source';

const PANES = /^(landmark_glass|window_glass)$/;
/** Blocks of large panels in old packages: their windows are quads in front of the wall. */
const PANEL_BLOCKS = /^panel_gray_tex/;

const WELD_STEPS = 50;
/** Steps of the direction that tells one side of a box from the next. */
const TURN_STEPS = 24;
/** A pane wider or higher than this is several windows, m. */
const PANE_WIDTH_M = 2.6;
const PANE_HEIGHT_M = 3.4;
const SASH_M = 1.5;
/** Keeps the last pixel of a pane out of the next window. */
const INSET = 1e-4;

const BAY_M = 2.9;
const BLOCK_BAY_M = 4;
/** Ground floor of a block above the lowest edge of its walls, m. */
const BLOCK_SKIRT_M = 0.4;
const FLOOR_M = 3;
/** Floor of a private house above the lowest edge of its walls: skirt and plinth, m. */
const PLINTH_M = 0.85;
const VILLAGE_PLINTH_M = 0.41;
const VILLAGE_FLOOR_M = 2.72;
const LOWEST_HOUSE_M = 2.9;
const NARROWEST_SIDE_M = 4.5;
/** Share of a side that its triangles must fill: gables and cut corners stay blank. */
const FULL_SHARE = 0.97;

/** One flat side: its right-hand direction, its extent along it and upwards. */
export interface Side {
  /** One vertex on this plane, for placing the centre in world metres. */
  start: number;
  tx: number;
  tz: number;
  left: number;
  right: number;
  low: number;
  high: number;
  area: number;
}

/** First vertex with the same rounded position and normal. The hash only chooses
 * where to start looking. Even values outside 32 bits must compare in full. */
function wallCorners(positions: Float32Array, normals: Float32Array): Int32Array {
  const count = positions.length / 3;
  const parent = new Int32Array(count);
  let size = 4;
  while (size < count * 2) size *= 2;
  const slots = new Int32Array(size).fill(-1);

  // Normalise signed zero so a corner on a grid line welds from either side.
  const point = (i: number) => Math.round(positions[i]! * WELD_STEPS) + 0;
  const direction = (i: number) => Math.round(normals[i]! * TURN_STEPS) + 0;
  const same = (v: number, other: number) => {
    for (let k = 0; k < 3; k++) {
      const a = v * 3 + k,
        b = other * 3 + k;
      if (!Object.is(point(a), point(b)) || !Object.is(direction(a), direction(b))) return false;
    }
    return true;
  };

  for (let v = 0; v < count; v++) {
    let hash = 0;
    for (let k = 0; k < 3; k++) {
      const i = v * 3 + k;
      hash = Math.imul(hash ^ point(i), 0x27d4eb2d) ^ Math.imul(direction(i), 0x165667b1);
    }
    let slot = (hash ^ (hash >>> 16)) & (size - 1);
    while (slots[slot]! >= 0 && !same(v, slots[slot]!)) slot = (slot + 1) & (size - 1);
    if (slots[slot]! < 0) slots[slot] = v;
    parent[v] = slots[slot]!;
  }
  return parent;
}

/** The flat side every vertex belongs to; -1 for what lies. */
export function flatSides({ positions, normals, indices }: SourcePart): {
  of: Int32Array;
  sides: Side[];
} {
  const count = positions.length / 3;
  const parent = wallCorners(positions, normals);
  const root = (start: number): number => {
    let i = start;
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = root(indices[i]!);
    parent[root(indices[i + 1]!)] = a;
    parent[root(indices[i + 2]!)] = a;
  }
  const of = new Int32Array(count).fill(-1);
  const sides: Side[] = [];
  for (let v = 0; v < count; v++) {
    const r = root(v);
    // Every vertex in a group has the same root. Its slot can also record
    // the side number when an earlier vertex in that group is visited first.
    let number = of[r]!;
    if (number < 0) {
      const nx = normals[r * 3]!;
      const nz = normals[r * 3 + 2]!;
      const flat = Math.hypot(nx, nz);
      if (flat < 0.7) continue;
      number = of[r] = sides.length;
      sides.push({
        start: v,
        tx: nz / flat,
        tz: -nx / flat,
        left: Infinity,
        right: -Infinity,
        low: Infinity,
        high: -Infinity,
        area: 0,
      });
    }
    of[v] = number;
    const side = sides[number]!;
    const along = positions[v * 3]! * side.tx + positions[v * 3 + 2]! * side.tz;
    const y = positions[v * 3 + 1]!;
    side.left = Math.min(side.left, along);
    side.right = Math.max(side.right, along);
    side.low = Math.min(side.low, y);
    side.high = Math.max(side.high, y);
  }
  for (let i = 0; i < indices.length; i += 3) {
    const side = sides[of[indices[i]!]!];
    if (!side) continue;
    const [a, b, c] = [indices[i]! * 3, indices[i + 1]! * 3, indices[i + 2]! * 3] as const;
    const along = (p: number): number =>
      (positions[p]! - positions[a]!) * side.tx + (positions[p + 2]! - positions[a + 2]!) * side.tz;
    side.area +=
      Math.abs(
        along(b) * (positions[c + 1]! - positions[a + 1]!) -
          along(c) * (positions[b + 1]! - positions[a + 1]!),
      ) / 2;
  }
  return { of, sides };
}

/**
 * A number 0..1 of a place. Whole metres go in: the near and the far model of a house differ by
 * millimetres and must agree on its windows.
 */
function chance({ left, right, low }: Side, salt: number): number {
  const x = Math.sin(
    Math.round(left) * 0.731 + Math.round(right) * 1.137 + Math.round(low) * 0.3 + salt,
  );
  return x * 43758.5453 - Math.floor(x * 43758.5453);
}

type Place = (along: number, up: number) => readonly [u: number, v: number];

/** Panes: u = number of the window + 0..1 across it, v = row + 0 at its top .. 1 at its foot. */
function paneOf(side: Side, shop?: PaneCell): Place {
  const width = Math.max(side.right - side.left, 0.01);
  const height = Math.max(side.high - side.low, 0.01);
  const columns = width > PANE_WIDTH_M ? Math.round(width / SASH_M) : 1;
  const rows = height > PANE_HEIGHT_M ? Math.round(height / FLOOR_M) : 1;
  const first = shop?.column ?? Math.floor(chance(side, 1) * 60);
  const inside = (t: number): number => INSET + t * (1 - 2 * INSET);
  return (along, up) => [
    first + inside((along - side.left) / width) * columns,
    (shop?.row ?? 0) + inside((side.high - up) / height) * rows,
  ];
}

/** Bays of a private house; some short sides have no window. */
function houseOf(side: Side, village = false): Place {
  const width = side.right - side.left;
  const height = side.high - side.low;
  const whole = side.area > FULL_SHARE * width * height;
  const lucky = chance(side, 2);
  const blind =
    !whole || height < LOWEST_HOUSE_M || width < NARROWEST_SIDE_M || (width < 9 && lucky < 0.2);
  const kind = blind
    ? FACADE_KIND.blind
    : lucky > 0.72
      ? FACADE_KIND.cottageDoor
      : FACADE_KIND.cottage;
  const bays = Math.max(1, Math.min(FACADE_KIND_STEP - 1, Math.round(width / BAY_M)));
  const sill = village ? VILLAGE_PLINTH_M : PLINTH_M;
  // A short second storey would put half a window through the roof.
  const room = height - sill;
  const floors = Math.max(1, Math.floor(room / VILLAGE_FLOOR_M));
  const storey = village ? Math.max(FLOOR_M, room / floors) : FLOOR_M;
  return (along, up) => [
    facadeU(kind, INSET + ((along - side.left) / width) * (bays - 2 * INSET)),
    facadeV((up - side.low - sill) / storey),
  ];
}

/** Blind panels with their joints between the windows, set out as the generator sets those out. */
function panelOf(side: Side): Place {
  const width = Math.max(side.right - side.left, 0.01);
  const bays = width <= BLOCK_BAY_M ? 1 : Math.max(1, Math.floor(width / BLOCK_BAY_M));
  return (along, up) => [
    facadeU(FACADE_KIND.blind, INSET + ((along - side.left) / width) * (bays - 2 * INSET)),
    facadeV((up - side.low - BLOCK_SKIRT_M) / FLOOR_M),
  ];
}

function withCoordinates(part: SourcePart, placeOf: (side: Side) => Place): SourcePart {
  const { of, sides } = flatSides(part);
  const places = sides.map(placeOf);
  const uv = new Float32Array((part.positions.length / 3) * 2);
  for (let v = 0; v < of.length; v++) {
    const side = sides[of[v]!];
    if (!side) {
      uv[v * 2] = facadeU(FACADE_KIND.blind, 0);
      continue;
    }
    const along = part.positions[v * 3]! * side.tx + part.positions[v * 3 + 2]! * side.tz;
    const [a, b] = places[of[v]!]!(along, part.positions[v * 3 + 1]!);
    uv[v * 2] = a;
    uv[v * 2 + 1] = b;
  }
  return { ...part, uv };
}

export interface PaneCell {
  column: number;
  row: number;
}
export type MatchPane = (part: SourcePart, side: Side) => PaneCell | undefined;

export function addWallCoordinates(part: SourcePart, match?: MatchPane): SourcePart {
  const material = bareName(part.material);
  if (PANEL_BLOCKS.test(material)) return withCoordinates(part, panelOf);
  if (part.uv) return part;
  if (material === 'landmark_glass' && match)
    return withCoordinates(part, side => paneOf(side, match(part, side)));
  if (PANES.test(material)) return withCoordinates(part, paneOf);
  if (blankHouse(material))
    return withCoordinates(part, side => houseOf(side, VILLAGE_WALL.test(material)));
  return part;
}
