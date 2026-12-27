// Pure level-crossing stop logic for traffic: how far a car may drive before a lowered arm.
// Reads the public `DynamicObstacles` shape of src/drive without importing it (no Babylon).

/** Structural copy of `ArmVisitor` from src/drive/drive.ts. */
export type TrafficArmVisitor = (
  slot: number,
  crossingId: string,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  down: boolean,
) => void;

/** Structural subset of `DynamicObstacles` from src/drive/drive.ts. */
export interface TrafficObstacles {
  heldAtArm?(slot: number, index: number): boolean;
  forEachArm(
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    visit: TrafficArmVisitor,
  ): void;
  onDeck(slot: number, x: number, z: number): boolean;
}

/** Arms are looked for this far ahead of the car, m (braking from 14 m/s needs ~25 m). */
export const ARM_LOOKAHEAD_M = 40;
/** A car half width extends each arm tip, m. */
const ARM_TIP_MARGIN_M = 0.9;

export interface ArmScanner {
  /** Distance from the car centre along its heading to the nearest lowered arm (Infinity: none or on a deck). */
  scan(
    obstacles: TrafficObstacles,
    x: number,
    z: number,
    hx: number,
    hz: number,
    index?: number,
  ): number;
}

export function createArmScanner(): ArmScanner {
  let px = 0;
  let pz = 0;
  let hx = 0;
  let hz = 0;
  let best = Number.POSITIVE_INFINITY;
  let car: number | undefined;
  let onDeck = false;
  let source: TrafficObstacles | null = null;
  const visit: TrafficArmVisitor = (slot, _id, ax, az, bx, bz, down) => {
    if (!source || (!down && (car === undefined || !source.heldAtArm?.(slot, car)))) return;
    if (source.onDeck(slot, px, pz)) {
      onDeck = true;
      return;
    }
    // Ray p + h·t against segment a + s·u, u in [0, 1] widened by the car half width.
    const sx = bx - ax;
    const sz = bz - az;
    const denom = hx * sz - hz * sx;
    if (Math.abs(denom) < 1e-9) return;
    const qx = ax - px;
    const qz = az - pz;
    const t = (qx * sz - qz * sx) / denom;
    const u = (qx * hz - qz * hx) / denom;
    const margin = ARM_TIP_MARGIN_M / (Math.hypot(sx, sz) || 1);
    if (t < 0 || t > ARM_LOOKAHEAD_M || u < -margin || u > 1 + margin) return;
    if (t < best) best = t;
  };
  return {
    scan(obstacles, x, z, headX, headZ, index) {
      car = index;
      px = x;
      pz = z;
      hx = headX;
      hz = headZ;
      best = Number.POSITIVE_INFINITY;
      onDeck = false;
      source = obstacles;
      const endX = x + headX * ARM_LOOKAHEAD_M;
      const endZ = z + headZ * ARM_LOOKAHEAD_M;
      const pad = 1;
      obstacles.forEachArm(
        Math.min(x, endX) - pad,
        Math.min(z, endZ) - pad,
        Math.max(x, endX) + pad,
        Math.max(z, endZ) + pad,
        visit,
      );
      source = null;
      return onDeck ? Number.POSITIVE_INFINITY : best;
    },
  };
}
