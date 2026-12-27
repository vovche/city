// Sloping floors for the walkable roofs. Use the drive.json building box and ridge,
// and the wall height in the ladder placement to recognise the map builder's roof kit.
import { deckOf, ladderOfRow } from './climb';
import { insideQuad, type ConvexQuad } from './drive-parts';
import LADDERS from './ladders.json';

// city_kits.py and stages/10_kit_buildings.py. Placement heights round to decimetres.
const HIP_RISE_M = 1.4;
const GABLE_RISE_M = 2.4;
const ROUNDING_M = 0.1;
const FIVE_STOREY_WALL_M = 14;
const MIN_WALL_M = 8.4;
const MAX_BLOCK_SLOPE = 0.35;
const ends = LADDERS.map(ladderOfRow)
  .filter(l => !l.flat)
  .map(l => ({ ...deckOf(l), eave: l.top }));

type HeightAt = (x: number, z: number) => number;

/** The wings of an L-shaped block have their own eaves. Shared edges are internal
 * seams, so walking between two parts of the building must not lower the floor. */
function blockRoof(quads: readonly ConvexQuad[], eave: number, rise: number): HeightAt {
  const edges = new Map<string, HeightAt>();
  for (const { corners: c } of quads) {
    for (let i = 0; i < 8; i += 2) {
      const j = (i + 2) % 8;
      const x0 = c[i]!;
      const z0 = c[i + 1]!;
      const x1 = c[j]!;
      const z1 = c[j + 1]!;
      const dx = x1 - x0;
      const dz = z1 - z0;
      const length2 = dx * dx + dz * dz;
      if (!length2 || edges.delete(`${x1},${z1}:${x0},${z0}`)) continue;
      // The builder raises the centre of each roof triangle, one third of the
      // way across the wing. Bound that slope just as it does at a narrow end.
      let depth = 0;
      for (let k = 0; k < 8; k += 2)
        depth = Math.max(depth, dx * (c[k + 1]! - z0) - dz * (c[k]! - x0));
      const slope = Math.min(MAX_BLOCK_SLOPE, (3 * rise * Math.sqrt(length2)) / depth);
      edges.set(`${x0},${z0}:${x1},${z1}`, (x, z) => {
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / length2));
        return slope * Math.hypot(x - x0 - t * dx, z - z0 - t * dz);
      });
    }
  }
  return (x, z) => {
    let height = rise;
    for (const edge of edges.values()) height = Math.min(height, edge(x, z));
    return eave + height;
  };
}

/** A gable runs all the way to the end wall. A hip rises from all four sides. */
export function ladderRoof(
  row: readonly number[],
  quads: readonly ConvexQuad[],
): HeightAt | undefined {
  const base = row[8]!;
  const ridge = row[9]!;
  if (ridge - base < MIN_WALL_M + HIP_RISE_M - ROUNDING_M) return;
  const landing = ends.find(p => quads.some(q => insideQuad(q, p.x, p.z)));
  if (!landing) return;
  const rise = [HIP_RISE_M, GABLE_RISE_M].find(
    h => Math.abs(ridge - landing.eave - h) <= ROUNDING_M,
  );
  if (!rise) return;
  const eave = ridge - rise;
  const complex = quads.length > 1;
  const gable = !complex && rise === GABLE_RISE_M;
  const block = eave - base >= FIVE_STOREY_WALL_M;
  if (complex && block) return blockRoof(quads, eave, rise);
  const cx = (row[0]! + row[4]!) / 2;
  const cz = (row[1]! + row[5]!) / 2;
  const axis = (i: number) => {
    const dx = row[i]! - row[0]!;
    const dz = row[i + 1]! - row[1]!;
    const length = Math.hypot(dx, dz);
    return { half: length / 2, x: dx / length, z: dz / length };
  };
  let along = axis(2);
  let across = axis(6);
  if (along.half < across.half) [along, across] = [across, along];
  if (!across.half) return;
  return (x, z) => {
    const dx = x - cx;
    const dz = z - cz;
    const side = across.half - Math.abs(dx * across.x + dz * across.z);
    const end = along.half - Math.abs(dx * along.x + dz * along.z);
    let share = side / across.half;
    // The ridge of a five-storey block spans the middle half. Use the outer box
    // across split parts so the walker does not dip at each internal seam.
    if (!gable) share = Math.min(share, ((block ? 2 : 1) * end) / along.half);
    return eave + rise * Math.max(0, share);
  };
}
