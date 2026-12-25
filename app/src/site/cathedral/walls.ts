// A wall between two points of the plan with arched holes in it: windows with deep reveals,
// doorways and the arches between rooms.
import type { Builder, Paint } from './builder';
import type { Region } from './atlas';
import type { Vec } from './light';
import { DADO, WHITE } from './palette';

export type Spot = readonly [number, number];

export interface Hole {
  /** Distance of the middle from the start of the wall, m. */
  at: number;
  half: number;
  y0: number;
  y1: number;
  /** Height of the arched head; 0 is a flat lintel. */
  arch: number;
  /** How far the reveal goes behind the wall; 0 leaves a bare hole. */
  depth?: number;
  /** A picture at the back of the reveal that shines: a window. */
  glass?: Region;
}

export interface Wall {
  from: Spot;
  to: Spot;
  /** Top of the wall at a distance from its start. */
  height: (s: number) => number;
  base?: number;
  holes?: readonly Hole[];
  paint?: Paint;
  /** Height up to which the grey panel goes; 0 paints none. */
  dado?: number;
}

const DADO_M = 1.9;
const STEP_M = 0.4;
const HOLE_STEPS = 14;

/** Head of the hole above the point `d` from its middle. */
const headAt = (hole: Hole, d: number): number =>
  hole.y1 - hole.arch * (1 - Math.sqrt(Math.max(0, 1 - (d / hole.half) ** 2)));

/** The wall looks to the right of `from → to` as seen on the plan with `v` down. */
export function wall(builder: Builder, w: Wall): void {
  const [ax, az] = w.from;
  const [bx, bz] = w.to;
  const length = Math.hypot(bx - ax, bz - az);
  const ux = (bx - ax) / length;
  const uz = (bz - az) / length;
  const n: Vec = [-uz, 0, ux];
  const at = (s: number, y: number, back = 0): Vec => [
    ax + ux * s - n[0] * back,
    y,
    az + uz * s - n[2] * back,
  ];
  const holes = [...(w.holes ?? [])].sort((a, b) => a.y0 - b.y0);
  const paint = w.paint ?? WHITE;
  const dado = w.dado ?? DADO_M;
  const base = w.base ?? 0;
  const cuts = new Set<number>([0, length]);
  for (let i = 1; i < builder.steps(length, STEP_M); i++)
    cuts.add((i * length) / builder.steps(length, STEP_M));
  for (const hole of holes)
    for (let i = 0; i <= HOLE_STEPS; i++) {
      const s = hole.at - hole.half * Math.cos((Math.PI * i) / HOLE_STEPS);
      if (s > 0 && s < length) cuts.add(s);
    }
  const sorted = [...cuts].sort((a, b) => a - b);

  const panel = (s0: number, s1: number, low: [number, number], high: [number, number]): void => {
    if (high[0] - low[0] < 0.005 && high[1] - low[1] < 0.005) return;
    if (dado > 0 && low[0] < dado && high[0] > dado + 0.01) {
      panel(s0, s1, low, [dado, dado]);
      panel(s0, s1, [dado, dado], high);
      return;
    }
    const style = dado > 0 && high[0] <= dado + 0.001 ? DADO : paint;
    const tall = Math.max(high[0] - low[0], high[1] - low[1]);
    builder.sheet(
      (s, t) => {
        const lo = low[0] + (low[1] - low[0]) * s;
        const hi = high[0] + (high[1] - high[0]) * s;
        return { p: at(s0 + (s1 - s0) * s, lo + (hi - lo) * t), n };
      },
      1,
      builder.steps(tall, 0.8),
      style,
    );
  };

  for (let i = 1; i < sorted.length; i++) {
    const s0 = sorted[i - 1]!;
    const s1 = sorted[i]!;
    if (s1 - s0 < 1e-4) continue;
    const middle = (s0 + s1) / 2;
    const top: [number, number] = [w.height(s0 + 1e-3), w.height(s1 - 1e-3)];
    let low: [number, number] = [base, base];
    for (const hole of holes) {
      if (Math.abs(middle - hole.at) >= hole.half) continue;
      panel(s0, s1, low, [Math.max(low[0], hole.y0), Math.max(low[1], hole.y0)]);
      low = [headAt(hole, s0 - hole.at), headAt(hole, s1 - hole.at)];
    }
    panel(s0, s1, low, [Math.max(low[0], top[0]), Math.max(low[1], top[1])]);
  }

  for (const hole of holes) if (hole.depth) reveal(builder, hole, hole.depth, at, [ux, 0, uz]);
}

/** Sides, soffit and sill of a hole, and the window behind it. */
function reveal(
  builder: Builder,
  hole: Hole,
  depth: number,
  at: (s: number, y: number, back?: number) => Vec,
  along: Vec,
): void {
  const { half, y0 } = hole;
  const spring = hole.y1 - hole.arch;
  for (const side of [-1, 1]) {
    const n: Vec = [-along[0] * side, 0, -along[2] * side];
    builder.sheet(
      (s, t) => ({ p: at(hole.at + side * half, y0 + (spring - y0) * t, depth * s), n }),
      2,
      builder.steps(spring - y0, 0.8),
      WHITE,
    );
  }
  builder.sheet(
    (s, t) => {
      const d = -half * Math.cos(Math.PI * s);
      return { p: at(hole.at + d, headAt(hole, d), depth * t), n: [0, -1, 0] };
    },
    HOLE_STEPS,
    1,
    WHITE,
  );
  if (y0 > 0.2)
    builder.sheet(
      (s, t) => ({ p: at(hole.at - half + 2 * half * s, y0, depth * t), n: [0, 1, 0] }),
      2,
      1,
      WHITE,
    );
  if (!hole.glass) return;
  const [a, b] = [at(0, 0), at(1, 0)];
  const n: Vec = [-(b[2] - a[2]), 0, b[0] - a[0]];
  builder.sheet(
    (s, t) => {
      const d = -half * Math.cos(Math.PI * s);
      const y = y0 + (headAt(hole, d) - y0) * t;
      return {
        p: at(hole.at + d, y, depth),
        n,
        uv: [(d + half) / (2 * half), (y - y0) / (hole.y1 - y0)],
      };
    },
    HOLE_STEPS,
    4,
    { color: [1, 1, 1], region: hole.glass, glow: true },
  );
}

/** A picture with a see-through ground, a little proud of the wall it is on. */
export function relief(
  builder: Builder,
  middle: readonly [number, number, number],
  normal: readonly [number, number],
  width: number,
  height: number,
  paint: Paint,
): void {
  const [nx, nz] = normal;
  // To the right of someone who looks at the wall.
  const right = [nz, 0, -nx] as const;
  builder.face(
    [
      middle[0] + nx * 0.05 - (right[0] * width) / 2,
      middle[1] - height / 2,
      middle[2] + nz * 0.05 - (right[2] * width) / 2,
    ],
    [right[0] * width, 0, right[2] * width],
    [0, height, 0],
    paint,
    0.5,
  );
}
