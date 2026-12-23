import type { Pt } from './geometry';
import { bounds, insidePolygon, polygonArea } from './polygon';
import type { TreeArea } from './plan';

// The generator uses random.Random(crc32(UTF-8 id)). Keep its seed, int32
// initializer and 53-bit draws in sync so changing species never moves a grove.
function seedOf(id: string): number {
  let crc = -1;
  for (const byte of new TextEncoder().encode(id)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

function stream(id: string): () => number {
  // MT19937 initialized with a single 32-bit word, as in Python's integer seed path.
  const n = 624,
    state = new Uint32Array(n);
  const mix = (word: number, factor: number) => Math.imul(word ^ (word >>> 30), factor);
  state[0] = 19650218;
  for (let i = 1; i < n; i++) state[i] = mix(state[i - 1]!, 1812433253) + i;
  const seed = seedOf(id);
  let at = 1;
  for (let i = 0; i < 2 * n - 1; i++) {
    const first = i < n;
    state[at] =
      (state[at]! ^ mix(state[at - 1]!, first ? 1664525 : 1566083941)) + (first ? seed : -at);
    if (++at === n) {
      state[0] = state[n - 1]!;
      at = 1;
    }
  }
  state[0] = 0x80000000;
  at = 0;
  function draw() {
    const pair = (state[at]! & 0x80000000) | (state[(at + 1) % n]! & 0x7fffffff);
    let v = (state[at] = state[(at + 397) % n]! ^ (pair >>> 1) ^ (pair & 1 ? 0x9908b0df : 0));
    at = (at + 1) % n;
    v ^= v >>> 11;
    v ^= (v << 7) & 0x9d2c5680;
    v ^= (v << 15) & 0xefc60000;
    return (v ^ (v >>> 18)) >>> 0;
  }
  return () => ((draw() >>> 5) * 67108864 + (draw() >>> 6)) / 9007199254740992;
}

export type Scatter = Extract<TreeArea, { op: 'scatter' }>;
const SPACING = 3;
const evenRound = (value: number) =>
  value - Math.floor(value) === 0.5 ? 2 * Math.round(value / 2) : Math.round(value);
export const scatterCount = (poly: readonly Pt[], perHa: number) =>
  evenRound((polygonArea(poly) / 10000) * perHa);

// Round in decimal, including exact half-centimetres, to match Python's round(x,2).
const metres = (v: number) =>
  Number.isInteger(v * 8) ? evenRound(v * 100) / 100 : Number(v.toFixed(2));

/** Sites before the generator's obstacle pass. Cap only the display, not the file
 * or the density calculation, including for very thin, imported polygons. */
export function scatterPoints({ id, poly, perHa }: Scatter, limit = 1000): Pt[] {
  const want = Math.min(scatterCount(poly, perHa), limit);
  if (want <= 0) return [];
  const random = stream(id);
  const { minX, minZ, maxX, maxZ } = bounds(poly);
  const points: Pt[] = [];
  const grid = new Map<number, Map<number, Pt[]>>();
  const crowded = (ix: number, iz: number, x: number, z: number) => {
    for (let i = ix - 1; i <= ix + 1; i++) {
      const column = grid.get(i);
      if (!column) continue;
      for (let j = iz - 1; j <= iz + 1; j++) {
        const others = column.get(j);
        if (others?.some(p => Math.hypot(p[0] - x, p[1] - z) < SPACING)) return true;
      }
    }
    return false;
  };
  const tries = Math.min(want * 40 + 40, Math.floor(250000 / poly.length));
  for (let k = 0; k < tries && points.length < want; k++) {
    const x = metres(minX + (maxX - minX) * random()),
      z = metres(minZ + (maxZ - minZ) * random());
    const p: Pt = [x, z];
    if (!insidePolygon(p, poly)) continue;
    // A boundary point is outside Shapely's contains(), including left and bottom edges.
    if (
      poly.some(([a, b], i) => {
        const [c, d] = poly[(i + 1) % poly.length]!;
        return (
          (x - a) * (d - b) === (z - b) * (c - a) &&
          (x - a) * (x - c) <= 0 &&
          (z - b) * (z - d) <= 0
        );
      })
    )
      continue;
    const ix = Math.floor(x / SPACING),
      iz = Math.floor(z / SPACING);
    if (crowded(ix, iz, x, z)) continue;
    let column = grid.get(ix);
    if (!column) grid.set(ix, (column = new Map()));
    let cell = column.get(iz);
    if (!cell) column.set(iz, (cell = []));
    cell.push(p);
    points.push(p);
  }
  return points;
}
