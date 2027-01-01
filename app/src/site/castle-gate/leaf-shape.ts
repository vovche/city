import { atGate, LEAF, OPENING, OUT, WICKET } from './plan';

/** Metres from the seam towards the hinge, and above the setts. Polygons run CCW. */
export type Point = readonly [number, number];
export type Side = -1 | 1; // north, south
export interface Panel {
  outline: Point[];
  slope: Side;
}

export const FACE = LEAF.thickness / 2;
export const PLANK_FACE = FACE - 0.015;
const STILE = 0.13;
const LEDGER_HEIGHT = 0.18;
const LEDGER_BACK = -FACE - 0.05;
const UPPER_LEDGER = 3.48;
const PLANK = 0.13;
const GROOVE = 0.007;
const OVERLAP = 0.08;
export const CROWN = OPENING.height + OVERLAP;
const SPRING = OPENING.height - OPENING.rise;
const RADIUS = OPENING.half + OVERLAP;
const MIDDLE = LEAF.hinge / 2;
const KICK = LEAF.foot + 0.16;
const HEAD = WICKET.height + STILE;
const { from, to, height } = WICKET;

export function leafPose(side: Side, open: number) {
  // Local +x points to town, +z south. Each free edge swings towards -x.
  return {
    ...atGate(-LEAF.inset, side * LEAF.hinge),
    yaw: -Math.atan2(OUT.z, OUT.x) + side * open * LEAF.openRad,
  };
}

export function rect(left: number, right: number, bottom: number, top: number): Point[] {
  return [
    [left, bottom],
    [right, bottom],
    [right, top],
    [left, top],
  ];
}

function arched(left: number, right: number): Point[] {
  // Equal angle steps keep the last chords short where the ellipse turns vertical.
  const a = Math.asin(right / RADIUS);
  const b = Math.asin(left / RADIUS);
  const n = Math.ceil((a - b) * 16);
  const points: Point[] = [
    [left, HEAD],
    [right, HEAD],
  ];
  for (let i = 0; i <= n; i++) {
    const t = a + (b - a) * (i / n);
    points.push([RADIUS * Math.sin(t), SPRING + (CROWN - SPRING) * Math.cos(t)]);
  }
  return points;
}

export function panels(wicket: boolean): Panel[] {
  if (wicket) return [{ outline: rect(from + STILE, to - STILE, KICK, height - STILE), slope: 1 }];
  return [
    { outline: rect(to + STILE, LEAF.hinge - STILE, KICK, height), slope: -1 },
    { outline: arched(STILE, MIDDLE), slope: 1 },
    { outline: arched(MIDDLE, LEAF.hinge - STILE), slope: -1 },
  ];
}

/** Intersect a convex panel with the positive half-plane of a signed distance. */
function clip(points: Point[], distance: (p: Point) => number): Point[] {
  const result: Point[] = [];
  let a = points.at(-1)!;
  for (const b of points) {
    const da = distance(a);
    const db = distance(b);
    if (da * db < 0) {
      const t = da / (da - db);
      result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
    if (db >= 0) result.push(b);
    a = b;
  }
  return result;
}

export function planks({ outline, slope }: Panel): Point[][] {
  // Use one origin for both slopes so the chevrons meet at the same height.
  const across = ([x, y]: Point) => (y - slope * (x - MIDDLE)) * Math.SQRT1_2;
  const offsets = outline.map(across);
  const pitch = PLANK + GROOVE;
  const end = Math.max(...offsets);
  const result: Point[][] = [];
  for (let i = Math.floor(Math.min(...offsets) / pitch); i * pitch < end; i++) {
    const start = i * pitch;
    const strip = clip(outline, p => across(p) - start);
    const board = clip(strip, p => start + PLANK - across(p));
    if (board.length >= 3) result.push(board);
  }
  return result;
}

/** Upright boards on the court side of a panel. */
export function lining(outline: Point[]): Point[][] {
  const xs = outline.map(([x]) => x);
  const left = Math.min(...xs);
  const width = Math.max(...xs) - left;
  const count = Math.max(1, Math.round(width / 0.17));
  return Array.from({ length: count }, (_, i) => {
    const start = left + (width * i) / count + GROOVE / 2;
    const end = left + (width * (i + 1)) / count - GROOVE / 2;
    return clip(
      clip(outline, p => p[0] - start),
      p => end - p[0],
    );
  });
}

/** The iron band that follows the arch, as short chords from the seam to the hinge. */
export function archBand(steps = 9): Point[][] {
  const at = (i: number, r: number): Point => {
    const t = (Math.asin((LEAF.hinge - 0.1) / RADIUS) * i) / steps;
    return [(RADIUS - r) * Math.sin(t), SPRING + (CROWN - SPRING - r) * Math.cos(t)];
  };
  return Array.from({ length: steps }, (_, i) => [
    at(i, 0.2),
    at(i + 1, 0.2),
    at(i + 1, 0.13),
    at(i, 0.13),
  ]);
}

/** The scan has nine narrow boards per metre. Sample clear grain either side
 * of its first joint so only the modelled grooves show, still at 1:1 scale. */
export function grainFaces(outline: Point[], angle: number) {
  const across = ([x, y]: Point) => y * Math.cos(angle) - x * Math.sin(angle);
  const u = outline.map(across);
  const mid = (Math.min(...u) + Math.max(...u)) / 2;
  return [clip(outline, p => mid - across(p)), clip(outline, p => across(p) - mid)];
}

export interface Board {
  outline: Point[];
  grain: number; // radians from the horizontal
  back: number;
  front: number;
  tone: number;
}

export function frame(wicket: boolean): Board[] {
  const boards: Board[] = [];
  const vertical = Math.PI / 2;
  const stile = (outline: Point[]) =>
    boards.push({ outline, grain: vertical, back: -FACE, front: FACE, tone: 0.92 });
  const rail = (outline: Point[], tone = 0.88) =>
    boards.push({ outline, grain: 0, back: -FACE, front: FACE, tone });
  const ledger = (left: number, right: number, y: number) =>
    boards.push({
      outline: rect(left, right, y - LEDGER_HEIGHT / 2, y + LEDGER_HEIGHT / 2),
      grain: 0,
      back: LEDGER_BACK,
      front: -FACE,
      tone: 0.88,
    });

  if (wicket) {
    stile(rect(from, from + STILE, KICK, height - STILE));
    stile(rect(to - STILE, to, KICK, height - STILE));
    rail(rect(from, to, height - STILE, height));
    rail(rect(from, to, LEAF.foot, KICK), 0.52);
    ledger(from, to, 0.4);
    return boards;
  }

  // The seam stile narrows to the space left by the wicket below the head rail.
  stile(rect(0, from, KICK, height));
  stile(rect(to, to + STILE, KICK, height));
  stile(rect(LEAF.hinge - STILE, LEAF.hinge, KICK, height));
  rail(rect(0, from, LEAF.foot, KICK), 0.52);
  rail(rect(to, LEAF.hinge, LEAF.foot, KICK), 0.52);
  rail(rect(0, LEAF.hinge, height, HEAD));
  stile(arched(0, STILE));
  stile(arched(LEAF.hinge - STILE, RADIUS));
  // The flat return behind the jamb would make the arched polygon non-convex.
  stile(rect(RADIUS, LEAF.hinge, HEAD, SPRING));

  // Stop short of the hinge so the thick ends clear the passage at full swing.
  const end = LEAF.hinge - 0.1;
  ledger(to, end, 0.4);
  ledger(0, end, HEAD);
  ledger(0, end, UPPER_LEDGER);
  const low = HEAD + LEDGER_HEIGHT / 2;
  const high = UPPER_LEDGER - LEDGER_HEIGHT / 2;
  const run = end - 0.2;
  boards.push({
    outline: [
      [run, low],
      [end, low],
      [0.2, high],
      [0, high],
    ],
    grain: Math.atan2(high - low, -run),
    back: LEDGER_BACK,
    front: -FACE,
    tone: 0.92,
  });
  return boards;
}
