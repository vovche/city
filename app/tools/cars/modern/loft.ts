// The shell of a car from its side profile: smooth cross-sections along the length, joined to a
// closed body with wheel wells, windows and pillars, and ended by rounded, raked faces.
import { curve } from '../../../src/drive/hero/hero-spec';
import type { Vec3 } from '../soup';
import { BLACK, BODY, GLASS, type Look, Soup } from './soup';

/** Pairs of (distance from the nose, value), m. */
export type Knots = readonly (readonly [number, number])[];
export type Span = readonly [from: number, to: number];

/** How one end of the body is shaped. */
export interface End {
  /** Pairs of (height, how far the face stands back from the foremost point), m, by height. */
  rake: Knots;
  /** How much farther back the corners are than the middle, m. */
  bulge: number;
}

export interface Shape {
  length: number;
  /** Half the width of the sheet, without mirrors. */
  half: Knots;
  /** Bonnet, lower edge of the windows and boot lid. */
  belt: Knots;
  /** Lower edge of the body. */
  floor: Knots;
  /** Upper outline from the foot of the windscreen to the foot of the rear window. */
  roof: Knots;
  /** Foot and top of the windscreen, top and foot of the rear window. */
  screen: readonly [cowl: number, front: number, rear: number, base: number];
  /** Side windows; between them stand black pillars, around them painted ones. */
  windows: readonly Span[];
  /** How far the windows lean in towards the roof. */
  tumble: number;
  axles: readonly [front: number, rear: number];
  wheel: { radius: number; width: number; track: number; rearTrack?: number };
  nose: End;
  tail: End;
  /** Rounding of the flanks: share of the width lost at the sill and the shoulder. */
  round?: number;
  roofPaint?: Look;
  sideGlass?: Look;
}

export const ARCH_GAP_M = 0.055;
const STEP_M = 0.09;
const MERGE_M = 0.035;
const END_STATIONS_M = [0.035, 0.08, 0.14];
const END_DEPTH_M = 0.5;
const WELL_INSET_M = 0.035;
const CROWN_M = 0.025;
/** Columns across the top of the body and across the end faces, shares of the half width. */
const ACROSS = [1, 0.9, 0.62, 0.32, 0];

type P2 = readonly [x: number, y: number];

export interface Profile {
  shape: Shape;
  half(d: number): number;
  belt(d: number): number;
  floor(d: number): number;
  roof(d: number): number;
  /** z of a point of the body that stands `d` behind the nose. */
  z(x: number, y: number, d: number): number;
  /** z of the outer face of an end at (x, y). */
  face(end: 'front' | 'rear', x: number, y: number): number;
  height: number;
  width: number;
}

export function profileOf(shape: Shape): Profile {
  const half = curve(shape.half);
  const rakes = [curve(shape.nose.rake), curve(shape.tail.rake)] as const;
  const width = Math.max(...shape.half.map(k => k[1]));
  const inset = (end: 0 | 1, x: number, y: number, from: number): number => {
    if (from >= END_DEPTH_M) return 0;
    const fade = (1 - from / END_DEPTH_M) ** 2;
    const bulge = [shape.nose, shape.tail][end]!.bulge;
    return (rakes[end](y) + bulge * (x / width) ** 2) * fade;
  };
  const z = (x: number, y: number, d: number): number =>
    d - shape.length / 2 + inset(0, x, y, d) - inset(1, x, y, shape.length - d);
  return {
    shape,
    half,
    belt: curve(shape.belt),
    floor: curve(shape.floor),
    roof: curve(shape.roof),
    z,
    face(end, x, y) {
      // Outside the width of the very end the surface is the plan curve of the corner.
      let from = 0;
      const at = (): number => (end === 'front' ? from : shape.length - from);
      while (from < END_DEPTH_M && half(at()) < Math.abs(x)) from += 0.005;
      return z(x, y, at());
    },
    height: Math.max(...shape.roof.map(k => k[1])) + CROWN_M,
    width,
  };
}

/** Half a cross-section from the middle of the floor over the flank to the middle of the roof. */
function section(p: Profile, d: number): { points: P2[]; glass: number } {
  const { wheel, axles, tumble, round = 0.04, screen } = p.shape;
  const w = p.half(d);
  const floor = p.floor(d);
  let low = floor;
  const arch = wheel.radius + ARCH_GAP_M;
  for (const axle of axles) {
    const off = Math.abs(d - axle);
    if (off < arch) low = Math.max(low, wheel.radius + Math.sqrt(arch * arch - off * off));
  }
  const belt = Math.max(p.belt(d), low + 0.09);
  const [cowl, , , base] = screen;
  const roof = d > cowl && d < base ? Math.max(p.roof(d), belt) : belt;
  const cabin = Math.min(1, (roof - belt) / 0.14);
  const well = Math.min(w - 0.07, wheel.track - wheel.width / 2 - WELL_INSET_M);
  const glassTop = Math.max(belt, roof - 0.075);
  const lean = tumble * Math.min(1, (roof - belt) / (p.height - p.belt(cowl)));
  const edge = w - 0.06;
  const deck = (i: number): P2 => [edge * ACROSS[i]!, belt + CROWN_M * (1 - ACROSS[i]! ** 2)];
  const mix = (i: number, x: number, y: number): P2 => {
    const [x0, y0] = deck(i);
    return [x0 + (x - x0) * cabin, y0 + (y - y0) * cabin];
  };
  const side = belt - low;
  return {
    glass: cabin,
    points: [
      [0, floor],
      [well, floor],
      [well, low],
      [w * (1 - round), low],
      [w * (1 - round * 0.2), low + side * 0.14],
      [w, low + side * 0.45],
      [w * (1 - round * 0.25), low + side * 0.76],
      [w - 0.028, belt - side * 0.07],
      [edge, belt],
      mix(1, edge - 0.028, belt + 0.01),
      mix(2, edge - 0.028 - lean, glassTop),
      mix(3, edge - 0.11 - lean, roof - 0.005),
      [0, roof + CROWN_M],
    ],
  };
}

function stations(shape: Shape): number[] {
  const { length, axles, wheel, screen, windows } = shape;
  const marks = [0, length, ...screen, ...windows.flat()];
  marks.push(...END_STATIONS_M, ...END_STATIONS_M.map(d => length - d));
  for (const knots of [shape.half, shape.belt, shape.floor, shape.roof])
    marks.push(...knots.map(k => k[0]));
  const arch = wheel.radius + ARCH_GAP_M;
  for (const axle of axles)
    for (let i = 0; i <= 12; i++) marks.push(axle - arch * Math.cos((i / 12) * Math.PI));
  const sorted = [...new Set(marks.filter(d => d >= 0 && d <= length))].sort((a, b) => a - b);
  const out: number[] = [];
  for (const d of sorted) {
    const last = out.at(-1);
    if (last === undefined) out.push(d);
    else if (d - last > MERGE_M || d === length) {
      if (length - d < MERGE_M && d !== length) continue;
      const n = Math.ceil((d - last) / STEP_M);
      for (let i = 1; i <= n; i++) out.push(last + ((d - last) * i) / n);
    }
  }
  return out;
}

function lookOf(shape: Shape, segment: number, d: number, glass: number): Look {
  const [cowl, front, rear, base] = shape.screen;
  if (segment < 3) return BLACK;
  if (segment === 9 && glass > 0.5) {
    const { windows } = shape;
    if (windows.some(([a, b]) => d > a && d < b)) return shape.sideGlass ?? GLASS;
    if (windows.some((w, i) => i > 0 && d > windows[i - 1]![1] && d < w[0])) return BLACK;
  }
  if (segment >= 10 && glass > 0.2 && ((d > cowl && d < front) || (d > rear && d < base)))
    return GLASS;
  return segment >= 10 && glass > 0.5 ? (shape.roofPaint ?? BODY) : BODY;
}

export function loft(p: Profile, soup = new Soup()): Soup {
  const { shape } = p;
  const at = stations(shape);
  const cuts = at.map(d => section(p, d));
  const place = ([x, y]: P2, d: number, side: number): Vec3 => [x * side, y, p.z(x, y, d)];
  for (let i = 0; i + 1 < at.length; i++) {
    const [d0, d1] = [at[i]!, at[i + 1]!];
    const d = (d0 + d1) / 2;
    const [a, b] = [cuts[i]!, cuts[i + 1]!];
    const glass = Math.min(a.glass, b.glass);
    const cabin = Math.max(a.glass, b.glass);
    for (let k = 0; k + 1 < a.points.length; k++) {
      const [p0, p1] = [a.points[k]!, a.points[k + 1]!];
      const look = lookOf(shape, k, d, k >= 10 ? cabin : glass);
      for (const side of [1, -1])
        soup.quad(
          place(p0, d0, side),
          place(p1, d0, side),
          place(b.points[k + 1]!, d1, side),
          place(b.points[k]!, d1, side),
          [(p1[1] - p0[1]) * side, p0[0] - p1[0], 0],
          look,
        );
    }
  }
  for (const [i, towards] of [
    [0, -1],
    [at.length - 1, 1],
  ] as const) {
    const { points } = cuts[i]!;
    const d = at[i]!;
    const row = (k: number): P2[] => ACROSS.map((f): P2 => [points[k]![0] * f, points[k]![1]]);
    // The bumper face from the sill to the edge of the lid, then its rounded top.
    const rows = [3, 4, 5, 6, 7, 8].map(row);
    rows.push([points[8]!, ...[9, 10, 11, 12].map(k => points[k]!)]);
    for (let r = 0; r + 1 < rows.length; r++)
      for (let c = 0; c + 1 < ACROSS.length; c++)
        for (const side of [1, -1])
          soup.quad(
            place(rows[r]![c]!, d, side),
            place(rows[r]![c + 1]!, d, side),
            place(rows[r + 1]![c + 1]!, d, side),
            place(rows[r + 1]![c]!, d, side),
            [0, 0, towards],
            BODY,
          );
  }
  return soup;
}
