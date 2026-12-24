// Street kiosks have no material of their own: walls, roof and sign use the paints of houses. Their
// serving window tells them, a pane of one size that nothing else has. Pure, runs in the worker.
import { PROP_FEEL } from '../../destruction/prop-families';
import type { PropObject, PropPart, PropSource } from '../../destruction/prop-objects';
import { connectedPieces, measure } from '../../destruction/prop-pieces';
import type { SourcePart } from './page-source';

/** `add_kiosk` in map/generator/props.py, m. */
const PANE = { material: /^landmark_glass$/, wide: 1.44, high: 1.02, above: 1, ahead: 1.015 };
const BODY =
  /^(landmark_trim|awning_(cream|blue|green|red)|roof_(flat|metal|gray)|landmark_glass)$/;
/** Half sizes of the roof, and how high it reaches. */
const HALF_ALONG_M = 1.42;
const HALF_ACROSS_M = 1.17;
const HIGH_M = 2.72;
const WALL_HALF = { u: 1.25, v: 1 };
const LOOSE_M = 0.06;
/** The walls alone have eight triangles. */
const FEWEST = 12;

const finish = <T>(work: Generator<void, T>): T => {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
};

export interface NumberedPart {
  part: SourcePart;
  i: number;
}

interface Pane {
  x: number;
  z: number;
  base: number;
  /** Along the pane. */
  ux: number;
  uz: number;
}

function findPanes(parts: readonly NumberedPart[]): Pane[] {
  const panes: Pane[] = [];
  for (const { part } of parts) {
    if (!PANE.material.test(part.material)) continue;
    const { positions: p, indices } = part;
    const all = Array.from({ length: Math.floor(indices.length / 3) }, (_, t) => t);
    if (!all.length) continue;
    for (const piece of finish(connectedPieces(part, all))) {
      if (piece.triangles.length !== 2) continue;
      const wide = Math.hypot(piece.maxX - piece.minX, piece.maxZ - piece.minZ);
      if (Math.abs(wide - PANE.wide) > 0.05) continue;
      if (Math.abs(piece.maxY - piece.minY - PANE.high) > 0.05) continue;
      // The longest flat side of the first triangle runs along the pane.
      let [ux, uz, longest] = [1, 0, 0];
      const t = piece.triangles[0]! * 3;
      for (let side = 0; side < 3; side++) {
        const a = indices[t + side]! * 3;
        const b = indices[t + ((side + 1) % 3)]! * 3;
        const dx = p[b]! - p[a]!;
        const dz = p[b + 2]! - p[a + 2]!;
        const length = Math.hypot(dx, dz);
        if (length > longest) [ux, uz, longest] = [dx / length, dz / length, length];
      }
      panes.push({
        x: (piece.minX + piece.maxX) / 2,
        z: (piece.minZ + piece.maxZ) / 2,
        base: piece.minY - PANE.above,
        ux,
        uz,
      });
    }
  }
  return panes;
}

/** The triangles of `part` that lie inside the kiosk at (cx, cz). */
function inside(
  { positions: p, indices }: SourcePart,
  { base, ux, uz }: Pane,
  cx: number,
  cz: number,
) {
  const found: number[] = [];
  const corner = (c: number): boolean => {
    const v = indices[c]! * 3;
    const dx = p[v]! - cx;
    if (Math.abs(dx) > HALF_ALONG_M * 1.5) return false;
    const dz = p[v + 2]! - cz;
    const y = p[v + 1]! - base;
    return (
      Math.abs(dx * ux + dz * uz) < HALF_ALONG_M &&
      Math.abs(dz * ux - dx * uz) < HALF_ACROSS_M &&
      y > -LOOSE_M * 2 &&
      y < HIGH_M
    );
  };
  for (let t = 0; t * 3 + 2 < indices.length; t++)
    if (corner(t * 3) && corner(t * 3 + 1) && corner(t * 3 + 2)) found.push(t);
  return found;
}

export function findKiosks(
  parts: readonly NumberedPart[],
  groundAt: (x: number, z: number) => number,
): PropObject<number>[] {
  const kiosks: PropObject<number>[] = [];
  const paints = parts.filter(({ part }) => BODY.test(part.material));
  for (const pane of findPanes(parts)) {
    if (pane.base > groundAt(pane.x, pane.z) + 0.7) continue;
    for (const side of [1, -1]) {
      const cx = pane.x + side * pane.uz * PANE.ahead;
      const cz = pane.z - side * pane.ux * PANE.ahead;
      const own: PropPart<number>[] = [];
      let count = 0;
      for (const { part, i } of paints) {
        const triangles = inside(part, pane, cx, cz);
        if (!triangles.length) continue;
        count += triangles.length;
        const source: PropSource<number> = {
          mesh: i,
          soup: part,
          uvs: part.uv,
          material: part.material,
          family: { role: 'stand', kind: 'kiosk' },
          firstTriangle: 0,
          triangleCount: Math.floor(part.indices.length / 3),
        };
        own.push({ source, piece: measure(part, triangles), hidden: 0 });
      }
      if (count < FEWEST) continue;
      const { ux, uz } = pane;
      kiosks.push({
        key: `kiosk:${cx.toFixed(1)}:${cz.toFixed(1)}:${pane.base.toFixed(1)}`,
        kind: 'kiosk',
        hit: PROP_FEEL.kiosk.hit,
        parts: own,
        wires: [],
        box: { cx, cz, ux, uz, vx: -uz, vz: ux, hu: WALL_HALF.u, hv: WALL_HALF.v },
        minY: pane.base,
        maxY: pane.base + HIGH_M,
      });
      break;
    }
  }
  return kiosks;
}
