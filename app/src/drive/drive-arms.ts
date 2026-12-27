// Lowered level-crossing arms against the car. Rule: a crossing blocks the car only if the car was
// OUTSIDE it when its arms came down (or when the car first met them). A car that is on the deck
// between the arms, or within an arm's stopping radius, at that moment is exempt from ALL arms of
// that crossing until it has left the deck and every arm's radius; it can then leave through either
// arm and is blocked again only after it has fully cleared. The arm footprint is static in 2D, so a
// car approaching from outside is stopped at ARM_RADIUS from the hinge→tip segment, using the whole
// movement segment.

import { rectangleGap } from './impact-geometry';

/** Called once per barrier arm whose ground footprint overlaps the query box. */
export type ArmVisitor = (
  slot: number,
  crossingId: string,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  /** True once the arm is (nearly) horizontal; only then it blocks the car. */
  down: boolean,
  singleLane?: boolean,
) => void;

/** Dynamic obstacles the car must respect: lowered level-crossing arms. Allocation-free. */
export interface DynamicObstacles {
  /** A staffed lane may admit one specific traffic body through a raised arm. */
  heldAtArm?(slot: number, index: number): boolean;
  /** Visits every arm (hinge → tip, in world x/z) whose bounding box meets the query box. */
  forEachArm(minX: number, minZ: number, maxX: number, maxZ: number, visit: ArmVisitor): void;
  /** True when (x, z) lies on the deck of the crossing that owns arm `slot` (between its arms). */
  onDeck(slot: number, x: number, z: number): boolean;
}

/** A lowered arm stops the car body (half of the 4.3 m length plus the arm), not just the hull circle. */
const ARM_RADIUS = 2.2;
/** Points tested along one step's movement; a step is at most ~0.7 m, so ~9 cm apart. */
const SWEEP_SAMPLES = 8;

export interface ArmCollision {
  fit(length: number, width: number): void;
  setObstacles(next: DynamicObstacles | null): void;
  /** Clamps the move (x0,z0)→(x1,z1) against lowered arms; the result object is reused. */
  collide(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    yaw?: number,
  ): { x: number; z: number; stopped: boolean };
  /** The car was put somewhere else: earlier contacts say nothing about the new place. */
  reset(): void;
}

export function createArmCollision(): ArmCollision {
  let obstacles: DynamicObstacles | null = null;
  interface CrossingState {
    /** Arm phase of the last visit; a gap means the car was far away (state resets). */
    phase: number;
    anyDown: boolean;
    wasDown: boolean;
    exempt: boolean;
    /** The car was on the deck or inside an arm radius during the last phase. */
    hold: boolean;
  }
  const crossingStates = new Map<string, CrossingState>();
  let armPhase = 0;
  let armMoved = false;
  let sx = 0;
  let sz = 0;
  let ex = 0;
  let ez = 0;
  let cpx = 0;
  let cpz = 0;
  /** Closest point of segment a→b to (px, pz) goes to cpx/cpz; returns the distance. */
  const closestOnSegment = (
    px: number,
    pz: number,
    ax: number,
    az: number,
    bx: number,
    bz: number,
  ): number => {
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.min(Math.max(((px - ax) * dx + (pz - az) * dz) / l2, 0), 1) : 0;
    cpx = ax + dx * t;
    cpz = az + dz * t;
    return Math.hypot(px - cpx, pz - cpz);
  };
  const car = { length: 4.3, width: 1.9 };
  const beam = { length: 0.18, width: 0 };
  let yaw = 0;
  // A circle at the nose of a car can overlap the adjacent lane's tip.
  // Use the real rectangle for paired gates, including the tail of a bus.
  function lane(ax: number, az: number, bx: number, bz: number) {
    const cx = (ax + bx) / 2,
      cz = (az + bz) / 2;
    const orientation = Math.atan2(az - bz, bx - ax);
    beam.width = Math.hypot(ax - bx, az - bz);
    const start = rectangleGap(sx - cx, sz - cz, yaw, car, orientation, beam);
    for (let i = 1; i <= SWEEP_SAMPLES; i++) {
      const t = i / SWEEP_SAMPLES;
      const gap = rectangleGap(
        sx + (ex - sx) * t - cx,
        sz + (ez - sz) * t - cz,
        yaw,
        car,
        orientation,
        beam,
      );
      // A late spawn or a shove can leave part of the body underneath.
      if (gap >= Math.min(0, start) - 0.00001) continue;
      const back = (i - 1) / SWEEP_SAMPLES;
      ex = sx + (ex - sx) * back;
      ez = sz + (ez - sz) * back;
      armMoved = true;
      return;
    }
  }
  const visitArm: ArmVisitor = (slot, id, ax, az, bx, bz, down, singleLane) => {
    if (singleLane) {
      if (down) lane(ax, az, bx, bz);
      return;
    }
    let st = crossingStates.get(id);
    if (!st) {
      st = { phase: -10, anyDown: false, wasDown: false, exempt: false, hold: false };
      crossingStates.set(id, st);
    }
    if (st.phase !== armPhase) {
      // First arm of this crossing visited in this step.
      if (st.phase !== armPhase - 1) {
        st.exempt = false;
        st.wasDown = false;
      } else {
        st.wasDown = st.anyDown;
        if (st.exempt && !st.hold) st.exempt = false;
      }
      st.hold = false;
      st.anyDown = false;
      st.phase = armPhase;
    }
    if (!down) {
      st.exempt = false;
      return;
    }
    st.anyDown = true;
    let d0 = closestOnSegment(sx, sz, ax, az, bx, bz);
    const inside = d0 < ARM_RADIUS || obstacles!.onDeck(slot, sx, sz);
    if (inside) {
      st.hold = true;
      if (!st.wasDown) st.exempt = true;
    }
    if (st.exempt) return;
    if (d0 < ARM_RADIUS) {
      // Shoved against the arm by something else: step out along the normal first.
      const nx = d0 > 1e-5 ? (sx - cpx) / d0 : 0;
      const nz = d0 > 1e-5 ? (sz - cpz) / d0 : 1;
      sx = cpx + nx * ARM_RADIUS;
      sz = cpz + nz * ARM_RADIUS;
      d0 = ARM_RADIUS;
      armMoved = true;
    }
    // Sweep the movement segment so a fast car cannot tunnel through the thin arm.
    for (let i = 1; i <= SWEEP_SAMPLES; i++) {
      const t = i / SWEEP_SAMPLES;
      const px = sx + (ex - sx) * t;
      const pz = sz + (ez - sz) * t;
      if (closestOnSegment(px, pz, ax, az, bx, bz) >= ARM_RADIUS) continue;
      const back = (i - 1) / SWEEP_SAMPLES;
      ex = sx + (ex - sx) * back;
      ez = sz + (ez - sz) * back;
      armMoved = true;
      return;
    }
  };
  const armResult = { x: 0, z: 0, stopped: false };
  /** Clamps the move (x0,z0)→(x1,z1) against lowered arms; stopped = true when one blocked it. */
  const collideArms = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    heading = 0,
  ): { x: number; z: number; stopped: boolean } => {
    armResult.x = x1;
    armResult.z = z1;
    armResult.stopped = false;
    if (!obstacles) return armResult;
    yaw = heading;
    sx = x0;
    sz = z0;
    ex = x1;
    ez = z1;
    armMoved = false;
    armPhase++;
    const m = Math.max(ARM_RADIUS, (car.length + car.width) / 2) + 0.5;
    obstacles.forEachArm(
      Math.min(x0, x1) - m,
      Math.min(z0, z1) - m,
      Math.max(x0, x1) + m,
      Math.max(z0, z1) + m,
      visitArm,
    );
    armResult.x = ex;
    armResult.z = ez;
    armResult.stopped = armMoved;
    return armResult;
  };

  return {
    fit(length, width) {
      car.length = length || 4.3;
      car.width = width || 1.9;
    },
    setObstacles(next) {
      obstacles = next;
    },
    collide: collideArms,
    reset() {
      armPhase += 2;
    },
  };
}
