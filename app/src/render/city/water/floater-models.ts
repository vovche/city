// A duck, a drake and a rowing boat, built from rings of points. x runs to the bill and the bow, y
// up from the water. Pure.

/** Position, normal, colour. */
export const MODEL_FLOATS = 9;
type Colour = readonly [number, number, number];

export interface ModelRange {
  first: number;
  count: number;
}

/** Ring of an outline: place along the body, height of its middle, half width, half height. */
type Ring = readonly [x: number, y: number, wide: number, high: number];

function triangle(out: number[], points: readonly number[][], colour: Colour): void {
  const [a, b, c] = points as [number[], number[], number[]];
  const u = [0, 1, 2].map(k => b[k]! - a[k]!);
  const v = [0, 1, 2].map(k => c[k]! - a[k]!);
  const n = [
    u[1]! * v[2]! - u[2]! * v[1]!,
    u[2]! * v[0]! - u[0]! * v[2]!,
    u[0]! * v[1]! - u[1]! * v[0]!,
  ];
  const length = Math.hypot(...n) || 1;
  for (const p of points) out.push(...p, ...n.map(value => value / length), ...colour);
}

/** A soft body through rings; `colourAt` sees the ring and how far up its side the point is. */
function body(
  out: number[],
  rings: readonly Ring[],
  sides: number,
  colourAt: (ring: number, up: number) => Colour,
): void {
  const at = (r: number, s: number): number[] => {
    const [x, y, wide, high] = rings[r]!;
    const turn = (s / sides) * Math.PI * 2;
    return [x, y + Math.cos(turn) * high, Math.sin(turn) * wide];
  };
  const normal = (r: number, s: number): number[] => {
    const before = rings[Math.max(0, r - 1)]!;
    const after = rings[Math.min(rings.length - 1, r + 1)]!;
    const turn = (s / sides) * Math.PI * 2;
    const thins = (before[2] - after[2]) / Math.max(after[0] - before[0], 0.02);
    const n = [Math.max(-2, Math.min(2, thins)), Math.cos(turn), Math.sin(turn)];
    const length = Math.hypot(...n);
    return n.map(value => value / length);
  };
  for (let r = 0; r + 1 < rings.length; r++)
    for (let s = 0; s < sides; s++)
      for (const [dr, ds] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ] as const) {
        const up = Math.cos(((s + 0.5) / sides) * Math.PI * 2);
        out.push(...at(r + dr, s + ds), ...normal(r + dr, s + ds), ...colourAt(r, up));
      }
}

const BILL: Colour = [0.5, 0.33, 0.05];

function duck(out: number[], drake: boolean): void {
  const breast: Colour = drake ? [0.1, 0.045, 0.025] : [0.2, 0.13, 0.07];
  const back: Colour = drake ? [0.24, 0.21, 0.18] : [0.13, 0.085, 0.045];
  const flank: Colour = drake ? [0.48, 0.47, 0.45] : [0.24, 0.165, 0.09];
  const tail: Colour = drake ? [0.03, 0.03, 0.032] : [0.17, 0.115, 0.06];
  const head: Colour = drake ? [0.012, 0.085, 0.04] : [0.19, 0.13, 0.075];
  body(
    out,
    [
      [-0.3, 0.115, 0.005, 0.004],
      [-0.23, 0.085, 0.055, 0.03],
      [-0.1, 0.055, 0.1, 0.075],
      [0.05, 0.05, 0.108, 0.085],
      [0.16, 0.06, 0.08, 0.075],
      [0.21, 0.08, 0.02, 0.03],
    ],
    8,
    (ring, up) => (ring === 0 ? tail : ring > 2 ? breast : up > 0.5 ? back : flank),
  );
  const collar: Colour = drake ? [0.7, 0.7, 0.68] : head;
  body(
    out,
    [
      [0.125, 0.11, 0.04, 0.05],
      [0.15, 0.16, 0.032, 0.035],
      [0.155, 0.21, 0.036, 0.04],
      [0.2, 0.235, 0.036, 0.038],
      [0.235, 0.228, 0.016, 0.018],
    ],
    6,
    ring => (ring === 0 ? collar : head),
  );
  body(
    out,
    [
      [0.228, 0.224, 0.016, 0.014],
      [0.262, 0.216, 0.016, 0.006],
      [0.284, 0.213, 0.004, 0.002],
    ],
    4,
    () => BILL,
  );
}

const PLANK: Colour = [0.085, 0.14, 0.13];
const INSIDE: Colour = [0.2, 0.145, 0.09];
const BENCH: Colour = [0.27, 0.2, 0.125];

/** Painted wooden boat, 3.4 m: a hull of ribs, its inside, two benches and the oars laid in. */
function boat(out: number[]): void {
  const ribs = [
    [-1.6, 0.42, 0.44, 0.3],
    [-0.9, 0.6, 0.36, 0.42],
    [0, 0.66, 0.33, 0.46],
    [0.8, 0.54, 0.38, 0.36],
    [1.4, 0.26, 0.47, 0.14],
    [1.75, 0.02, 0.58, 0.01],
  ] as const;
  const floor = 0.06;
  const quad = (a: number[], b: number[], c: number[], d: number[], colour: Colour): void => {
    triangle(out, [a, b, c], colour);
    triangle(out, [a, c, d], colour);
  };
  for (const side of [1, -1])
    for (let i = 0; i + 1 < ribs.length; i++) {
      const [x, wide, high, foot] = ribs[i]!;
      const [x2, wide2, high2, foot2] = ribs[i + 1]!;
      const top = [x, high, wide * side];
      const top2 = [x2, high2, wide2 * side];
      const inner = [x, high, (wide - 0.05) * side];
      const inner2 = [x2, high2, Math.max(0, wide2 - 0.05) * side];
      quad(top, top2, [x2, -0.12, foot2 * side], [x, -0.12, foot * side], PLANK);
      quad(top, top2, inner2, inner, BENCH);
      quad(inner, inner2, [x2, floor, foot2 * side], [x, floor, foot * side], INSIDE);
      quad(
        [x, floor, 0],
        [x2, floor, 0],
        [x2, floor, foot2 * side],
        [x, floor, foot * side],
        INSIDE,
      );
    }
  quad([-1.6, 0.44, -0.42], [-1.6, 0.44, 0.42], [-1.6, -0.12, 0.3], [-1.6, -0.12, -0.3], PLANK);
  for (const [x, wide] of [
    [-0.95, 0.54],
    [0.25, 0.6],
  ] as const)
    quad([x, 0.27, -wide], [x + 0.26, 0.27, -wide], [x + 0.26, 0.27, wide], [x, 0.27, wide], BENCH);
  for (const z of [-0.2, 0.24])
    quad(
      [-1.2, 0.31, z],
      [1, 0.4, z * 0.6],
      [1, 0.4, z * 0.6 + 0.05],
      [-1.2, 0.31, z + 0.06],
      BENCH,
    );
}

/** All models in one array, and where each starts, in vertices. In the order of FLOATER. */
export function floaterModels(): { vertices: Float32Array; ranges: ModelRange[] } {
  const out: number[] = [];
  const ranges = [
    (): void => duck(out, true),
    (): void => duck(out, false),
    (): void => boat(out),
  ].map(build => {
    const first = out.length / MODEL_FLOATS;
    build();
    return { first, count: out.length / MODEL_FLOATS - first };
  });
  return { vertices: Float32Array.from(out), ranges };
}
