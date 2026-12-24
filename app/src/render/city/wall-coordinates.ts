// Texture coordinates for walls and panes that the map left without any: panes get one window
// each, blank private houses get bays with windows (facade-contract.ts). Pure, runs in the worker.
import { FACADE_KIND, facadeU, facadeV } from './facade-contract';
import { bareName } from './heroes/hero-names';
import type { SourcePart } from './page-source';

const PANES = /^(landmark_glass|window_glass)$/;
/** Blocks of large panels in old packages: their windows are quads in front of the wall. */
const PANEL_BLOCKS = /^panel_gray_tex/;
/** Private houses of old packages: boxes of brick with nothing on them. */
export const BLANK_HOUSES = /^house_brick_(white|red)$/;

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
const LOWEST_HOUSE_M = 2.9;
const NARROWEST_SIDE_M = 4.5;
/** Share of a side that its triangles must fill: gables and cut corners stay blank. */
const FULL_SHARE = 0.97;

/** One flat side: its right-hand direction, its extent along it and upwards. */
interface Side {
  tx: number;
  tz: number;
  left: number;
  right: number;
  low: number;
  high: number;
  area: number;
}

/** The flat side every vertex belongs to; -1 for what lies. */
function flatSides({ positions, normals, indices }: SourcePart): { of: Int32Array; sides: Side[] } {
  const count = positions.length / 3;
  const parent = Int32Array.from({ length: count }, (_, i) => i);
  const root = (start: number): number => {
    let i = start;
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const corners = new Map<string, number>();
  for (let v = 0; v < count; v++) {
    let key = '';
    for (let k = 0; k < 3; k++)
      key += `${Math.round(positions[v * 3 + k]! * WELD_STEPS)},${Math.round(normals[v * 3 + k]! * TURN_STEPS)},`;
    const first = corners.get(key);
    if (first === undefined) corners.set(key, v);
    else parent[v] = first;
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = root(indices[i]!);
    parent[root(indices[i + 1]!)] = a;
    parent[root(indices[i + 2]!)] = a;
  }
  const of = new Int32Array(count).fill(-1);
  const numbers = new Map<number, number>();
  const sides: Side[] = [];
  for (let v = 0; v < count; v++) {
    const r = root(v);
    const nx = normals[r * 3]!;
    const nz = normals[r * 3 + 2]!;
    const flat = Math.hypot(nx, nz);
    if (flat < 0.7) continue;
    let number = numbers.get(r);
    if (number === undefined) {
      number = sides.length;
      numbers.set(r, number);
      sides.push({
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
function paneOf(side: Side): Place {
  const width = Math.max(side.right - side.left, 0.01);
  const height = Math.max(side.high - side.low, 0.01);
  const columns = width > PANE_WIDTH_M ? Math.round(width / SASH_M) : 1;
  const rows = height > PANE_HEIGHT_M ? Math.round(height / FLOOR_M) : 1;
  const first = Math.floor(chance(side, 1) * 60);
  const inside = (t: number): number => INSET + t * (1 - 2 * INSET);
  return (along, up) => [
    first + inside((along - side.left) / width) * columns,
    inside((side.high - up) / height) * rows,
  ];
}

/** Bays of a private house; some short sides have no window. */
function houseOf(side: Side): Place {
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
  const bays = Math.max(1, Math.round(width / BAY_M));
  return (along, up) => [
    facadeU(kind, INSET + ((along - side.left) / width) * (bays - 2 * INSET)),
    facadeV((up - side.low - PLINTH_M) / FLOOR_M),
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

export function addWallCoordinates(part: SourcePart): SourcePart {
  const material = bareName(part.material);
  if (PANEL_BLOCKS.test(material)) return withCoordinates(part, panelOf);
  if (part.uv) return part;
  if (PANES.test(material)) return withCoordinates(part, paneOf);
  if (BLANK_HOUSES.test(material)) return withCoordinates(part, houseOf);
  return part;
}
