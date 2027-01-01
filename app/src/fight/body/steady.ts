// The last word on arms and legs: no hand or foot crosses more than a limb can in a frame, and an
// elbow or a knee swings round its limb instead of changing sides at once. Whatever leads a limb
// (a blow, a guard, a clinch, the other body in the way) may change its mind; flesh may not. Pure.
import { mulQuat, setAxisAngle } from '../../render/avatars/crowd-math';
import { BONE } from '../../render/avatars/people-bones';
import { carried, lead, length3, LIMB, type Body } from './skeleton';

/** Fastest end of a limb against the joint it hangs on, m/s, and fastest swing of its bend, rad/s. */
const MOST = { handM: 13, footM: 15, swingRad: 17 };
/** A limb bent less than this has no side, m. */
const STRAIGHT_M = 0.025;
const LIMBS = [
  { top: LIMB.arm_l, mostM: MOST.handM, foot: 0 },
  { top: LIMB.arm_r, mostM: MOST.handM, foot: 0 },
  { top: LIMB.leg_l, mostM: MOST.footM, foot: BONE.ball_l },
  { top: LIMB.leg_r, mostM: MOST.footM, foot: BONE.ball_r },
] as const;

const q = new Float64Array(4);

export interface Steady {
  hold(body: Body, dt: number): void;
  reset(): void;
}

export function createSteady(): Steady {
  // Of every limb: its end, then the side it bends to, both against its first joint.
  const ends = new Float64Array(LIMBS.length * 3);
  const sides = new Float64Array(LIMBS.length * 3);
  let fresh = true;

  /** The bend of the limb at `a` against the line to its end: direction in `out`, size returned. */
  const sideOf = ({ place }: Body, a: number, out: Float64Array): number => {
    const b = a + 3;
    const c = a + 6;
    const [nx, ny, nz] = [place[c]! - place[a]!, place[c + 1]! - place[a + 1]!, place[c + 2]! - place[a + 2]!]; // prettier-ignore
    const [ux, uy, uz] = [place[b]! - place[a]!, place[b + 1]! - place[a + 1]!, place[b + 2]! - place[a + 2]!]; // prettier-ignore
    const on = (ux * nx + uy * ny + uz * nz) / (nx * nx + ny * ny + nz * nz || 1);
    out[0] = ux - nx * on;
    out[1] = uy - ny * on;
    out[2] = uz - nz * on;
    return length3(out[0]!, out[1]!, out[2]!);
  };
  const side = new Float64Array(3);

  const limit = (body: Body, i: number, dt: number): void => {
    const { top, mostM, foot } = LIMBS[i]!;
    const { place, turn } = body;
    const a = top * 3;
    const at = i * 3;
    const [dx, dy, dz] = [0, 1, 2].map(k => place[a + 6 + k]! - place[a + k]! - ends[at + k]!) as [
      number,
      number,
      number,
    ];
    const far = length3(dx, dy, dz);
    const most = mostM * dt;
    if (far > most) {
      const k = most / far;
      const aim = (j: number, d: number): number => place[a + j]! + ends[at + j]! + d * k;
      lead(body, top, aim(0, dx), aim(1, dy), aim(2, dz), 0, 0, 0, !foot);
    }
    const bent = sideOf(body, a, side);
    const [wx, wy, wz] = [sides[at]!, sides[at + 1]!, sides[at + 2]!];
    if (bent > STRAIGHT_M && length3(wx, wy, wz) > 0) {
      const n = [0, 1, 2].map(k => place[a + 6 + k]! - place[a + k]!) as [number, number, number];
      const size = 1 / (length3(...n) || 1);
      for (let k = 0; k < 3; k++) n[k]! *= size;
      // How far the bend has gone round the limb since the last frame.
      const cross =
        n[0] * (wy * side[2]! - wz * side[1]!) +
        n[1] * (wz * side[0]! - wx * side[2]!) +
        n[2] * (wx * side[1]! - wy * side[0]!);
      const gone = Math.atan2(cross, wx * side[0]! + wy * side[1]! + wz * side[2]!);
      const over = Math.abs(gone) - MOST.swingRad * dt;
      if (over > 0) {
        setAxisAngle(n[0], n[1], n[2], -Math.sign(gone) * over, q, 0);
        mulQuat(q, 0, turn, top * 4, turn, top * 4);
        mulQuat(q, 0, turn, (top + 1) * 4, turn, (top + 1) * 4);
        if (!foot) mulQuat(q, 0, turn, (top + 2) * 4, turn, (top + 2) * 4);
        carried(body, top + 1);
        sideOf(body, a, side);
      }
    }
    if (foot) carried(body, foot);
  };

  return {
    hold(body, dt) {
      for (let i = 0; i < LIMBS.length; i++) {
        if (!fresh && dt > 0) limit(body, i, dt);
        const a = LIMBS[i]!.top * 3;
        for (let k = 0; k < 3; k++) ends[i * 3 + k] = body.place[a + 6 + k]! - body.place[a + k]!;
        const bent = sideOf(body, a, side);
        if (bent > STRAIGHT_M) for (let k = 0; k < 3; k++) sides[i * 3 + k] = side[k]! / bent;
      }
      fresh = false;
    },
    reset() {
      fresh = true;
      sides.fill(0);
    },
  };
}
