// Simple trees made on the spot, in the format of the library, for a build without its files.
import { SPECIES, type Species } from './species';
import { readLibrary, VERTEX, type TreeLibrary, type TreeShapes } from './tree-library';

type Shape = 'ball' | 'cone' | 'column' | 'flat' | 'hang';
interface Habit {
  shape: Shape;
  height: number;
  /** Radius of the crown and where it begins, as shares of the height. */
  wide: number;
  from: number;
  needles?: boolean;
  pale?: boolean;
}
const HABITS: Partial<Record<Species, Habit>> = {
  spruce: { shape: 'cone', height: 13, wide: 0.22, from: 0.06, needles: true },
  oak: { shape: 'ball', height: 14, wide: 0.42, from: 0.2 },
  birch: { shape: 'hang', height: 13, wide: 0.24, from: 0.22, pale: true },
  linden: { shape: 'ball', height: 13, wide: 0.32, from: 0.17 },
  poplar: { shape: 'column', height: 18, wide: 0.11, from: 0.05 },
  willow: { shape: 'hang', height: 10, wide: 0.44, from: 0.16 },
  pine: { shape: 'flat', height: 18, wide: 0.22, from: 0.5, needles: true },
  fruit: { shape: 'ball', height: 4.5, wide: 0.5, from: 0.25 },
  shrub: { shape: 'ball', height: 2, wide: 0.55, from: 0.02 },
};
const LIKE: Partial<Record<Species, Species>> = {
  chestnut: 'oak',
  maple: 'linden',
  alder: 'birch',
  locust: 'linden',
  blue_spruce: 'spruce',
  thuja: 'poplar',
  lilac: 'shrub',
  walnut: 'oak',
  willow_bush: 'shrub',
};
/** Leaf cards of the levels, and their size as a share of the crown. */
const LEVELS = [
  { cards: 620, size: 0.17, sides: 8, to: 32 },
  { cards: 190, size: 0.3, sides: 5, to: 80 },
  { cards: 40, size: 0.6, sides: 3, to: 150 },
] as const;

function thrower(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Radius of the crown at height t 0..1 inside it. */
const outline: Record<Shape, (t: number) => number> = {
  ball: t => Math.sqrt(Math.max(0, 1 - (t * 2 - 0.9) ** 2 / 1.21)),
  cone: t => (1 - t) * 0.95 + 0.05,
  column: t => Math.min(1, t * 5 + 0.3) * Math.sqrt(1 - t * 0.9),
  flat: t => Math.sqrt(Math.max(0, 1 - (t * 1.7 - 0.8) ** 2)),
  hang: t => Math.sqrt(Math.max(0, 1 - (t * 1.5 - 0.5) ** 2)) * (t < 0.1 ? 0.8 : 1),
};

class Builder {
  readonly vertices: number[] = [];
  readonly indices: number[] = [];
  get count(): number {
    return this.vertices.length / VERTEX.bytes;
  }
  vertex(p: number[], n: number[], open: number, sway: number, uv: number[], kind: number[]): void {
    const bytes = new DataView(new ArrayBuffer(VERTEX.bytes));
    p.forEach((v, k) => bytes.setInt16(k * 2, Math.round(v * 512), true));
    bytes.setUint8(6, Math.min(Math.max(sway, 0), 1) * 255);
    bytes.setUint8(7, (Math.abs(p[0]! * 31 + p[2]! * 17) * 9) % 256);
    n.forEach((v, k) => bytes.setInt8(8 + k, Math.round(Math.min(Math.max(v, -1), 1) * 127)));
    bytes.setInt8(11, Math.min(Math.max(open, 0), 1) * 127);
    uv.forEach((v, k) => bytes.setUint16(12 + k * 2, Math.round(v), true));
    kind.forEach((v, k) => bytes.setUint8(16 + k, v));
    this.vertices.push(...new Uint8Array(bytes.buffer));
  }
}

function trunk(out: Builder, { height, from, pale }: Habit, sides: number): void {
  const base = out.count;
  const top = height * (from + (1 - from) * 0.6);
  for (let ring = 0; ring < 3; ring++)
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const r = height * 0.02 * [1.35, 0.85, 0.3][ring]!;
      const y = [0, height * 0.12, top][ring]!;
      const n = [Math.cos(a), 0, Math.sin(a)];
      const uv = [(s / sides) * 4096, y * 2048];
      out.vertex([n[0]! * r, y, n[2]! * r], n, 0.8, (y / height) ** 2 * 0.2, uv, [
        pale ? 1 : 0,
        0,
        128,
        0,
      ]);
    }
  for (let ring = 0; ring < 2; ring++)
    for (let s = 0; s < sides; s++) {
      const a = base + ring * (sides + 1) + s;
      const b = a + sides + 1;
      out.indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
}

function crown(out: Builder, habit: Habit, level: (typeof LEVELS)[number], seed: number): void {
  const random = thrower(seed);
  const { height, from, wide, shape, needles } = habit;
  const radius = height * wide;
  const tall = height * (1 - from);
  const size = Math.max(radius, tall * 0.25) * level.size * 1.25;
  for (let c = 0; c < level.cards; c++) {
    const t = (c + random()) / level.cards;
    const edge = radius * outline[shape](t);
    const share = Math.cbrt(random() * 0.85 + 0.15);
    const turn = c * 2.39996 + random();
    const x = Math.cos(turn) * edge * share;
    const z = Math.sin(turn) * edge * share;
    const y = height * from + tall * t * 0.96;
    const n = [x / Math.max(radius, 0.1), (t - 0.4) * 1.1 + 0.25, z / Math.max(radius, 0.1)];
    const long = Math.hypot(...n) || 1;
    const normal = n.map(v => v / long);
    const open = Math.min(1, 0.15 + 0.85 * share ** 2.5 + 0.25 * t);
    const yaw = random() * Math.PI * 2;
    const lean = needles ? 0.25 : (random() - 0.5) * 1.8;
    const right = [Math.cos(yaw), 0, Math.sin(yaw)];
    const up = [-Math.sin(yaw) * Math.sin(lean), Math.cos(lean), Math.cos(yaw) * Math.sin(lean)];
    const base = out.count;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const p = [0, 1, 2].map(k => [x, y, z][k]! + (right[k]! * u + up[k]! * v) * size * 0.5);
      out.vertex(
        p,
        normal,
        open,
        0.15 + 0.6 * share * t,
        [(u * 0.5 + 0.5) * 65535, (0.5 - v * 0.5) * 65535],
        [needles ? 1 : 0, 1, random() * 255, 150],
      );
    }
    out.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

const PIXELS = 256;

function paint(draw: (context: OffscreenCanvasRenderingContext2D, random: () => number) => void) {
  const canvas = new OffscreenCanvas(PIXELS, PIXELS);
  draw(canvas.getContext('2d')!, thrower(7));
  return canvas.getContext('2d')!.getImageData(0, 0, PIXELS, PIXELS);
}

const leafCluster = (needles: boolean, r: number, g: number, b: number): ImageData => {
  const image = paint((context, random) => {
    for (let i = 0; i < (needles ? 900 : 230); i++) {
      const a = random() * 7;
      const d = Math.sqrt(random()) * PIXELS * 0.42;
      const tone = 0.7 + random() * 0.6;
      context.fillStyle = `rgb(${r * tone},${g * tone},${b * tone})`;
      context.beginPath();
      const [x, y] = [PIXELS / 2 + Math.cos(a) * d, PIXELS / 2 + Math.sin(a) * d];
      context.ellipse(x, y, needles ? 11 : 12, needles ? 1.6 : 7, random() * 7, 0, 7);
      context.fill();
    }
  });
  for (let i = 0; i < image.data.length; i += 4)
    if (!image.data[i + 3]) image.data.set([r, g, b], i);
  return image;
};

const bark = (light: number): ImageData =>
  paint((context, random) => {
    context.fillStyle = `rgb(${light},${light * 0.95},${light * 0.87})`;
    context.fillRect(0, 0, PIXELS, PIXELS);
    for (let i = 0; i < 300; i++) {
      context.fillStyle = `rgba(30,26,22,${random() * 0.4})`;
      context.fillRect(random() * PIXELS, random() * PIXELS, 3, 8 + random() * 30);
    }
  });

export function makeStandInShapes(): TreeShapes {
  const out = new Builder();
  const variants = (habit: Habit): TreeShapes['species'][number]['variants'] =>
    [1, 2].map(seed => ({
      height: habit.height,
      crown: habit.height * habit.wide,
      levels: LEVELS.map(level => {
        const first = out.indices.length;
        trunk(out, habit, level.sides);
        crown(out, habit, level, seed * 977);
        return { first, count: out.indices.length - first, to: level.to };
      }),
    }));
  const own = new Map(Object.entries(HABITS).map(([name, habit]) => [name, variants(habit)]));
  const species = SPECIES.map(name => ({
    name,
    variants: own.get(name) ?? own.get(LIKE[name] ?? 'linden')!,
  }));
  return {
    species,
    vertices: Uint8Array.from(out.vertices),
    indices: Uint32Array.from(out.indices),
  };
}

export function makeStandInTrees(): TreeLibrary {
  return readLibrary(makeStandInShapes(), {
    leaves: [leafCluster(false, 62, 82, 38), leafCluster(true, 44, 62, 40)],
    leafNormals: [],
    barks: [bark(118), bark(215)],
  });
}
