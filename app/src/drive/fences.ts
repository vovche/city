// Fences stop whoever walks. Two kinds: the yard fences of the villages (drive.json segments) and
// the standing breakable panels the destruction knows. A panel a car has taken leaves a gap. A car
// is held only by a village fence that has no drawn panel to break. Pure.
import { boxDistance, type GroundBox } from './city-collision';

/** A breakable thing as far as fences care. */
export interface FenceThing {
  readonly kind: string;
  readonly box: GroundBox;
  readonly minY: number;
  readonly maxY: number;
}

/** Visits the standing (not broken) things within `reach` of a point. */
export type ThingSource = (
  x: number,
  z: number,
  reach: number,
  visit: (thing: FenceThing) => void,
) => void;

const HALF_M = 0.08;
const CELL_M = 8;
/** A drawn panel this near to a point of a village fence is that fence, m. */
const PANEL_M = 0.6;
/** A closed gate is as high as this at least; benches and bins are lower, m. */
const GATE_HIGH_M = 1;

export const blocksPeople = ({ kind, minY, maxY }: FenceThing): boolean =>
  kind === 'fence' || kind === 'masonry' || (kind === 'bench' && maxY - minY > GATE_HIGH_M);

export function createFences(rows: readonly (readonly number[])[]) {
  const cells = new Map<number, GroundBox[]>();
  const cellOf = (ix: number, iz: number): number => ix * 2 ** 20 + iz;
  for (const [ax, az, bx, bz] of rows) {
    const length = Math.hypot(bx! - ax!, bz! - az!);
    if (length < 0.1) continue;
    const ux = (bx! - ax!) / length;
    const uz = (bz! - az!) / length;
    const box: GroundBox = {
      cx: (ax! + bx!) / 2,
      cz: (az! + bz!) / 2,
      ux,
      uz,
      vx: -uz,
      vz: ux,
      hu: length / 2,
      hv: HALF_M,
    };
    // Into every cell within a metre of the segment.
    const ex = Math.abs(ux) * box.hu + 1;
    const ez = Math.abs(uz) * box.hu + 1;
    for (let ix = Math.floor((box.cx - ex) / CELL_M); ix * CELL_M <= box.cx + ex; ix++)
      for (let iz = Math.floor((box.cz - ez) / CELL_M); iz * CELL_M <= box.cz + ez; iz++) {
        const list = cells.get(cellOf(ix, iz));
        if (list) list.push(box);
        else cells.set(cellOf(ix, iz), [box]);
      }
  }
  /** Gaps broken by cars, by the key of the thing that is gone. */
  const gaps = new Map<string, GroundBox>();
  let things: ThingSource | null = null;

  const open = (x: number, z: number): boolean => {
    for (const gap of gaps.values()) if (boxDistance(gap, x, z) < PANEL_M) return true;
    return false;
  };
  /** Is a panel drawn here, for a car to break? */
  const drawn = (x: number, z: number): boolean => {
    let found = false;
    things?.(x, z, PANEL_M, thing => {
      found ||= blocksPeople(thing) && boxDistance(thing.box, x, z) < PANEL_M;
    });
    return found;
  };
  /** The point of a segment nearest to (x, z). */
  const nearest = { x: 0, z: 0 };
  const project = (box: GroundBox, x: number, z: number): typeof nearest => {
    const along = (x - box.cx) * box.ux + (z - box.cz) * box.uz;
    const u = Math.min(Math.max(along, -box.hu), box.hu);
    nearest.x = box.cx + box.ux * u;
    nearest.z = box.cz + box.uz * u;
    return nearest;
  };

  return {
    setThings(source: ThingSource | null): void {
      things = source;
    },
    openGap(key: string, box: GroundBox): void {
      gaps.set(key, box);
    },
    closeGap(key: string): void {
      gaps.delete(key);
    },
    /**
     * Visits every fence box that can stop the mover near (x, z). `panels`: the breakable ones
     * too, which never stop a car or a look.
     */
    forEach(
      x: number,
      z: number,
      radius: number,
      car: boolean,
      panels: boolean,
      visit: (box: GroundBox) => void,
    ): void {
      const handle = (box: GroundBox): void => {
        if (boxDistance(box, x, z) >= radius) return;
        const at = project(box, x, z);
        if (open(at.x, at.z) || (car && drawn(at.x, at.z))) return;
        visit(box);
      };
      const reach = Math.max(0, radius - 1 + HALF_M);
      const minX = Math.floor((x - reach) / CELL_M);
      const maxX = Math.floor((x + reach) / CELL_M);
      const minZ = Math.floor((z - reach) / CELL_M);
      const maxZ = Math.floor((z + reach) / CELL_M);
      if (minX === maxX && minZ === maxZ) {
        for (const box of cells.get(cellOf(minX, minZ)) ?? []) handle(box);
      } else {
        const seen = new Set<GroundBox>();
        for (let ix = minX; ix <= maxX; ix++)
          for (let iz = minZ; iz <= maxZ; iz++)
            for (const box of cells.get(cellOf(ix, iz)) ?? []) {
              if (seen.has(box)) continue;
              seen.add(box);
              handle(box);
            }
      }
      if (panels && !car)
        things?.(x, z, radius, thing => {
          if (blocksPeople(thing) && boxDistance(thing.box, x, z) < radius) visit(thing.box);
        });
    },
  };
}

export type Fences = ReturnType<typeof createFences>;
