// The far land as one fixed grid of triangles: heights of the country, one row of hills after the
// other out to the horizon. Pure, runs in a worker.

/** Square grid of heights: rows from north to south, each from west to east. */
export interface HeightGrid {
  x0: number;
  z0: number;
  cell: number;
  /** Cells per side; there is one more height than that. */
  n: number;
  heights: Float32Array;
}

export interface LandGrid {
  /** x, z, height, metres it sinks where a detailed tile lies above it. */
  corners: Float32Array;
  /** Normal x, z and y in 1/127, 0. */
  normals: Int8Array;
  indices: Uint16Array;
  /** Places of the grid lines on both axes. */
  lines: Float32Array;
}

/** Beyond the known country the lines run out to where air hides everything, m from its rim. */
const OUTSKIRTS_M = {
  fine: [600, 1700, 3800, 7600, 15000, 32000, 120000],
  coarse: [1200, 4000, 10000, 30000, 120000],
} as const;
/** Lines beyond this belong to the eye and travel with it (land-shaders.ts), m. */
export const LAST_LINE_M = 115640;
/** The step the far land is laid out in, m; the region grid may be finer than this. */
const STEP_M = 920 / 7;
/** Lines per side near the town and farther out, change between them, in `STEP_M`. */
const STEPS = {
  fine: { near: 2, far: 3, change: 70 },
  coarse: { near: 4, far: 6, change: 64 },
} as const;
/** Room between the sunk land and the tile above it, m. */
const MARGIN_M = 2.5;
/** Outside the known country heights relax into gentle hills over this distance, m. */
const RELAX_M = 9000;
const HILL_M = 38;
/**
 * Samples per cell of the region grid when looking for where the land would show, one way: every
 * height of the town's finer grid; outside, the corners and middles are where it sticks out most.
 */
const SAMPLES = { town: 4, country: 2 } as const;

export type Fineness = keyof typeof STEPS;

export function gridLines({ n, cell }: HeightGrid, fineness: Fineness): Float32Array {
  // Counted in metres: every grid line of a finer region would overflow the 16-bit indices.
  const per = Math.max(1, Math.round(STEP_M / cell));
  const near = STEPS[fineness].near * per;
  const far = STEPS[fineness].far * per;
  const change = STEPS[fineness].change * per;
  const half = n / 2;
  const side: number[] = [];
  let at = near;
  for (; at < change; at += near) side.push(at);
  for (; at < half; at += far) side.push(at);
  side.push(half);
  const out = [
    ...side.map(steps => steps * cell),
    ...OUTSKIRTS_M[fineness].map(m => half * cell + m),
  ];
  return Float32Array.from([...out.map(v => -v).reverse(), 0, ...out]);
}

/** Half a side of the square a grid covers, m. */
const halfOf = ({ x0, cell, n }: HeightGrid): number => Math.max(-x0, x0 + n * cell);

function heightIn({ x0, z0, cell, n, heights }: HeightGrid, x: number, z: number): number {
  const gx = Math.min(n - 1e-4, Math.max(0, (x - x0) / cell));
  const gz = Math.min(n - 1e-4, Math.max(0, (z - z0) / cell));
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const at = iz * (n + 1) + ix;
  const north = heights[at]! * (1 - fx) + heights[at + 1]! * fx;
  const south = heights[at + n + 1]! * (1 - fx) + heights[at + n + 2]! * fx;
  return north * (1 - fz) + south * fz;
}

/** Height of the ground; beyond the region the heights of its rim fade into hills. */
export function createLandHeight(region: HeightGrid, city: HeightGrid | null) {
  const { heights } = region;
  let mean = 0;
  for (const h of heights) mean += h / heights.length;
  const half = halfOf(region);
  const cityHalf = city ? halfOf(city) : 0;
  return (x: number, z: number): number => {
    const wide = Math.max(Math.abs(x), Math.abs(z));
    if (city && wide < cityHalf) return heightIn(city, x, z);
    const known = heightIn(region, x, z);
    if (wide <= half) return known;
    const t = Math.min(1, (wide - half) / RELAX_M);
    const away = t * t * (3 - 2 * t);
    const hills =
      HILL_M * (Math.sin(x / 3100 + 1.3) * Math.cos(z / 2700) + 0.5 * Math.sin((x + z) / 1900));
    return known * (1 - away) + (mean + hills) * away;
  };
}

export function buildLand(
  region: HeightGrid,
  city: HeightGrid | null,
  fineness: Fineness,
): LandGrid {
  const height = createLandHeight(region, city);
  const lines = gridLines(region, fineness);
  const known = halfOf(region);
  const cityHalf = city ? halfOf(city) : 0;
  const side = lines.length;
  const corners = new Float32Array(side * side * 4);
  const normals = new Int8Array(side * side * 4);
  for (let j = 0, v = 0; j < side; j++)
    for (let i = 0; i < side; i++, v++) {
      const x = lines[i]!;
      const z = lines[j]!;
      corners.set([x, z, height(x, z), 0], v * 4);
      const reach = STEP_M;
      const dx = (height(x - reach, z) - height(x + reach, z)) / (2 * reach);
      const dz = (height(x, z - reach) - height(x, z + reach)) / (2 * reach);
      const length = Math.hypot(dx, 1, dz);
      normals.set([(dx / length) * 127, (dz / length) * 127, 127 / length, 0], v * 4);
    }

  // How far must each corner sink so that no triangle comes out of the ground above it? A cell
  // is safe when all its corners sink by the most it sticks out anywhere.
  const sink = (v: number, by: number): void => {
    corners[v * 4 + 3] = Math.max(corners[v * 4 + 3]!, by);
  };
  const indices = new Uint16Array((side - 1) * (side - 1) * 6);
  let o = 0;
  for (let j = 0; j + 1 < side; j++)
    for (let i = 0; i + 1 < side; i++) {
      const a = j * side + i;
      const [b, c, d] = [a + 1, a + side + 1, a + side];
      // Cut every cell across its flatter diagonal: ridges stay ridges.
      const h = (v: number) => corners[v * 4 + 2]!;
      const alongAC = Math.abs(h(a) - h(c)) <= Math.abs(h(b) - h(d));
      indices.set(alongAC ? [a, d, c, a, c, b] : [a, d, b, b, d, c], o);
      o += 6;
      const [x0, z0, x1, z1] = [lines[i]!, lines[j]!, lines[i + 1]!, lines[j + 1]!];
      let out = 0;
      if (Math.max(Math.abs(x0 + x1), Math.abs(z0 + z1)) / 2 < known) {
        const inTown =
          city &&
          Math.min(Math.abs(x0), Math.abs(x1)) < cityHalf &&
          Math.min(Math.abs(z0), Math.abs(z1)) < cityHalf;
        const samples = inTown ? SAMPLES.town : SAMPLES.country;
        const steps = Math.round((Math.max(x1 - x0, z1 - z0) / region.cell) * samples);
        for (let q = 0; q <= steps; q++)
          for (let p = 0; p <= steps; p++) {
            const u = p / steps;
            const w = q / steps;
            const flat = alongAC
              ? u > w
                ? h(a) + u * (h(b) - h(a)) + w * (h(c) - h(b))
                : h(a) + w * (h(d) - h(a)) + u * (h(c) - h(d))
              : u + w < 1
                ? h(a) + u * (h(b) - h(a)) + w * (h(d) - h(a))
                : h(c) + (1 - u) * (h(d) - h(c)) + (1 - w) * (h(b) - h(c));
            const ground = height(x0 + u * (x1 - x0), z0 + w * (z1 - z0));
            if (flat - ground > out) out = flat - ground;
          }
      }
      for (const v of [a, b, c, d]) sink(v, out + MARGIN_M);
    }
  return { corners, normals, indices, lines };
}

/**
 * Counts for every corner the shown tiles above its cells. `change` is 1 for a tile that came and
 * -1 for one that left.
 */
export function coverCorners(
  covered: Uint8Array,
  lines: Float32Array,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  change: number,
): void {
  const side = lines.length;
  const touches = (k: number, from: number, to: number): boolean =>
    lines[Math.min(k + 1, side - 1)]! > from + 0.5 && lines[Math.max(k - 1, 0)]! < to - 0.5;
  for (let j = 0; j < side; j++) {
    if (!touches(j, z0, z1)) continue;
    for (let i = 0; i < side; i++)
      if (touches(i, x0, x1)) covered[j * side + i] = covered[j * side + i]! + change;
  }
}
