// Outer walking views and tall traffic. Traffic is thin instances, which picking cannot see, so
// the sight line is tested against the car boxes. A blocked camera first rises where it is and
// then moves in over the walker, looking down past the roof.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { MovingBody } from '../drive/impact-geometry';

/** Calls `visit` with every rendered car near (x, z); `from` is its pose one step earlier. */
export type NearbyCars = (
  x: number,
  z: number,
  radius: number,
  visit: (body: MovingBody) => void,
) => void;

const SEARCH_RADIUS_M = 20,
  MAX_BOXES = 8,
  /** Lower cars never hide a standing walker's head from a camera above them. */
  LOWEST_BLOCKER_M = 1.7,
  /** Kept between the sight line and a car, m; less than the walker's own radius. */
  CLEARANCE_M = 0.2,
  /** Height above the focus of the second sight line, m. */
  HEAD_ABOVE_FOCUS_M = 0.5,
  /** The fully lifted camera: height above the feet and distance from the focus, m. */
  TOP_UP_M = 6.5,
  TOP_BACK_M = 0.3,
  /** The rise starts this long before a moving car gets in the way, s. */
  LEAD_S = 0.5,
  MAX_LEAD_M = 5,
  /** Share of the whole move per second. */
  LIFT_RATE = 2,
  LIFT_STEPS = 40,
  /** Share of the move after which the view looks straight at the walker. */
  AIM_LIFT = 0.25;

interface Box {
  x: number;
  y: number;
  z: number;
  /** Motion in the last step. */
  dx: number;
  dz: number;
  sin: number;
  cos: number;
  halfLength: number;
  halfWidth: number;
  height: number;
}

/** Narrows the segment parameter range to one slab; false once nothing is left. */
let enter = 0;
let leave = 1;
function slab(start: number, delta: number, min: number, max: number): boolean {
  if (Math.abs(delta) < 1e-9) return start >= min && start <= max;
  const a = (min - start) / delta;
  const b = (max - start) / delta;
  enter = Math.max(enter, Math.min(a, b));
  leave = Math.min(leave, Math.max(a, b));
  return enter <= leave;
}

export function createTrafficView() {
  const boxes: Box[] = Array.from({ length: MAX_BOXES }, () => ({
    x: 0,
    y: 0,
    z: 0,
    dx: 0,
    dz: 0,
    sin: 0,
    cos: 1,
    halfLength: 0,
    halfWidth: 0,
    height: 0,
  }));
  let count = 0;
  let lift = 0;
  const base = new Vector3();
  const focus = new Vector3();
  const lifted = new Vector3();
  let topY = 0;
  let backX = 0;
  let backZ = 0;

  const collect = (body: MovingBody): void => {
    if (count >= MAX_BOXES || body.height < LOWEST_BLOCKER_M) return;
    const box = boxes[count++]!;
    box.x = body.to.x;
    box.y = body.to.y;
    box.z = body.to.z;
    box.dx = body.to.x - body.from.x;
    box.dz = body.to.z - body.from.z;
    box.sin = Math.sin(body.to.yaw);
    box.cos = Math.cos(body.to.yaw);
    box.halfLength = body.length / 2 + CLEARANCE_M;
    box.halfWidth = body.width / 2 + CLEARANCE_M;
    box.height = body.height + CLEARANCE_M;
  };

  /** Camera position after the share `t` of the move: up first, then in over the focus. */
  const place = (t: number): void => {
    const up = Math.min(1, 2 * t);
    const inward = Math.max(0, 2 * t - 1);
    lifted.set(
      base.x + (backX - base.x) * inward,
      base.y + (topY - base.y) * up,
      base.z + (backZ - base.z) * inward,
    );
  };

  /** Whether `lifted` sees the point above the focus with every car `ahead` steps further on. */
  const sees = (above: number, ahead: number): boolean => {
    for (let i = 0; i < count; i++) {
      const box = boxes[i]!;
      const step = Math.hypot(box.dx, box.dz);
      const lead = step > 0 ? Math.min(ahead, MAX_LEAD_M / step) : 0;
      const px = focus.x - box.x - box.dx * lead;
      const pz = focus.z - box.z - box.dz * lead;
      const vx = lifted.x - focus.x;
      const vz = lifted.z - focus.z;
      const py = focus.y + above - box.y;
      enter = 0;
      leave = 1;
      if (
        slab(
          px * box.cos - pz * box.sin,
          vx * box.cos - vz * box.sin,
          -box.halfWidth,
          box.halfWidth,
        ) &&
        slab(
          px * box.sin + pz * box.cos,
          vx * box.sin + vz * box.cos,
          -box.halfLength,
          box.halfLength,
        ) &&
        slab(py, lifted.y - focus.y - above, 0, box.height)
      )
        return false;
    }
    return true;
  };

  /** Smallest share from `from` up with a clear view; 1 when there is none. */
  const clearLift = (from: number, ahead: number): number => {
    for (let t = from; t < 1; t += 1 / LIFT_STEPS) {
      place(t);
      if (sees(0, ahead) && sees(HEAD_ABOVE_FOCUS_M, ahead)) return t;
    }
    return 1;
  };

  return {
    /**
     * Moves `position` and `aim` when a car would hide `target` (the walker's middle, `feetY`
     * the ground under them). Leaves both untouched otherwise. Returns whether it moved them.
     */
    apply(
      cars: NearbyCars,
      target: Vector3,
      feetY: number,
      dt: number,
      position: Vector3,
      aim: Vector3,
    ): boolean {
      count = 0;
      cars(target.x, target.z, SEARCH_RADIUS_M, collect);
      if (count === 0 && lift === 0) return false;
      base.copyFrom(position);
      focus.copyFrom(target);
      topY = Math.max(base.y, feetY + TOP_UP_M);
      const away = Math.hypot(base.x - focus.x, base.z - focus.z);
      const keep = away > TOP_BACK_M ? TOP_BACK_M / away : 1;
      backX = focus.x + (base.x - focus.x) * keep;
      backZ = focus.z + (base.z - focus.z) * keep;
      // Steps of traffic motion covered by the lead time, taking this frame as one step.
      const ahead = dt > 0 ? LEAD_S / dt : 0;
      const wanted = Math.max(clearLift(0, 0), clearLift(0, ahead));
      const step = LIFT_RATE * dt;
      const eased = lift + Math.max(-step, Math.min(step, wanted - lift));
      // Never a blocked frame: a car already in the way overrides the easing.
      lift = clearLift(eased, 0);
      if (lift === 0) return false;
      place(lift);
      position.copyFrom(lifted);
      Vector3.LerpToRef(aim, focus, Math.min(1, lift / AIM_LIFT), aim);
      return true;
    },
    reset() {
      lift = 0;
    },
  };
}
