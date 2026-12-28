// Fixed places on the road network from which a new traffic car can enter the simulation.
import type { TrafficGraph } from './traffic-graph';
import { sampleRoad, type RoadSample } from './traffic-roads';

/** Distance between two possible places of a new car, m. */
const SPOT_STEP_M = 30;
/** A rounded difference of exactly the radius must fit in neighbouring cells even at zero. */
const CELL_MARGIN_M = 1;
const countFor = (length: number) => Math.max(1, Math.round(length / SPOT_STEP_M));

/** Keep the original edge order: a given seed must pick the same weighted spot on every client. */
export function createTrafficSpots(graph: TrafficGraph, radius: number) {
  const size = graph.edges.reduce((n, edge) => n + countFor(edge.length), 0);
  const edges = new Int32Array(size);
  const distance = new Float64Array(size);
  const x = new Float64Array(size);
  const z = new Float64Array(size);
  const weight = new Float64Array(size);
  const sample: RoadSample = { x: 0, z: 0, fx: 0, fz: 0 };
  let at = 0;
  graph.edges.forEach((edge, index) => {
    const count = countFor(edge.length);
    for (let i = 0; i < count; i++) {
      // The pen also clamps to the lane between the trimmed junctions.
      const along = Math.min(
        edge.length - edge.trimEnd,
        Math.max(edge.trimStart, ((i + 0.5) / count) * edge.length),
      );
      sampleRoad(edge, along, sample);
      edges[at] = index;
      distance[at] = along;
      x[at] = sample.x;
      z[at] = sample.z;
      weight[at++] = (edge.carsPerKm * edge.length) / count / 1000;
    }
  });

  // One lookup per viewer. A spot can only reach viewers in its cell or the eight neighbours.
  // Consecutive spots share a half-open range [first, end) in each of these cells.
  const columns = new Map<number, Map<number, number[]>>();
  const cellOf = (value: number) => Math.floor(value / (radius + CELL_MARGIN_M));
  for (let first = 0; first < size;) {
    const cx = cellOf(x[first]!);
    const cz = cellOf(z[first]!);
    let end = first + 1;
    while (end < size && cellOf(x[end]!) === cx && cellOf(z[end]!) === cz) end++;
    for (let dx = -1; dx <= 1; dx++) {
      let column = columns.get(cx + dx);
      if (!column) columns.set(cx + dx, (column = new Map()));
      for (let dz = -1; dz <= 1; dz++) {
        let spans = column.get(cz + dz);
        if (!spans) column.set(cz + dz, (spans = []));
        if (spans.at(-1) === first) spans[spans.length - 1] = end;
        else spans.push(first, end);
      }
    }
    first = end;
  }

  return {
    edges,
    distance,
    x,
    z,
    /** Local spot indices and their cumulative weights in the caller's fixed-size buffers. */
    near(px: number, pz: number, indices: Int32Array, sums: Float64Array): number {
      const spans = columns.get(cellOf(px))?.get(cellOf(pz));
      const limit = Math.min(indices.length, sums.length);
      if (!spans || !limit) return 0;
      let count = 0;
      let total = 0;
      for (let k = 0; k < spans.length; k += 2) {
        for (let i = spans[k]!; i < spans[k + 1]!; i++) {
          const dx = x[i]! - px;
          const dz = z[i]! - pz;
          if (dx * dx + dz * dz > radius * radius) continue;
          total += weight[i]!;
          indices[count] = i;
          sums[count++] = total;
          if (count === limit) return count;
        }
      }
      return count;
    },
  };
}

/** A draw in [0, total) belongs to the first cumulative weight strictly above it. */
export function weightedIndex(sums: ArrayLike<number>, draw: number, count = sums.length): number {
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sums[middle]! <= draw) low = middle + 1;
    else high = middle;
  }
  return low;
}
