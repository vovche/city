// What a blow does to a body: every joint gives way like a damped spring, the nearer to the blow the
// more. The recorded move goes on underneath, so each hit looks different. Pure.
import { BONE } from '../../render/avatars/people-bones';
import { bend, JOINTS, type Body } from './skeleton';

/** How easily a joint turns (per metre of lever), its springs (rad/s) and the most it gives, rad. */
interface Give {
  bone: number;
  share: number;
  rate: number;
  most: number;
}
const DAMPING = 0.42;
const give = (bone: number, share: number, rate: number, most: number): Give => ({
  bone,
  share,
  rate,
  most,
});
const SPINE: Give[] = [
  give(BONE.pelvis, 3.2, 9, 0.25),
  give(BONE.spine_01, 7, 11, 0.3),
  give(BONE.spine_02, 9, 12, 0.3),
  give(BONE.spine_03, 13, 13, 0.35),
  give(BONE.neck_01, 40, 14, 0.5),
  give(BONE.head, 52, 15, 0.55),
];
const ARMS: Give[] = [
  give(BONE.upperarm_l, 9, 10, 0.9),
  give(BONE.upperarm_r, 9, 10, 0.9),
  give(BONE.lowerarm_l, 7, 11, 0.8),
  give(BONE.lowerarm_r, 7, 11, 0.8),
];
const LEGS: Give[] = [
  give(BONE.thigh_l, 14, 12, 0.35),
  give(BONE.calf_l, 16, 12, 0.5),
  give(BONE.thigh_r, 14, 12, 0.35),
  give(BONE.calf_r, 16, 12, 0.5),
];
const ALL = [...SPINE, ...ARMS, ...LEGS];
/** A blow to the belly folds the trunk over it, rad/s; the neck keeps the face up. */
const FOLD: readonly (readonly [number, number])[] = [
  [BONE.spine_01, 5.5],
  [BONE.spine_02, 6],
  [BONE.spine_03, 5],
  [BONE.neck_01, -4],
];
/** The hips give way over the planted feet: m/s of a blow, its springs, rad/s, and the most, m. */
const HIPS = { push: 1.1, drop: 0.7, rate: 11, damping: 0.5, mostM: 0.16 };

export interface Recoil {
  /** A blow at (x, y, z) that goes along (dx, dy, dz), length 1, this strong. */
  blow(
    body: Body,
    at: readonly number[],
    along: readonly number[],
    strength: number,
    legs: boolean,
  ): void;
  /** The trunk folds over a blow to the belly, about the axis (x, 0, z). */
  fold(x: number, z: number, strength: number): void;
  /** How far the hips have given way, m. */
  readonly hips: Float64Array;
  /** The body dips or jolts as a whole: a turn of the spine forward, rad/s. */
  jolt(x: number, y: number, z: number): void;
  step(dt: number): void;
  /** Turns bone `i`, whose own turn is final, by what it gives now. */
  apply(turn: Float64Array, i: number): void;
  reset(): void;
}

export function createRecoil(): Recoil {
  const angle = new Float64Array(JOINTS * 3);
  const speed = new Float64Array(JOINTS * 3);
  const hips = new Float64Array(3);
  const going = new Float64Array(3);
  const gives = new Uint8Array(JOINTS);
  for (const { bone } of ALL) gives[bone] = 1;

  const kick = (
    list: readonly Give[],
    body: Body,
    at: readonly number[],
    along: readonly number[],
    strength: number,
  ): void => {
    for (const { bone, share } of list) {
      const i = bone * 3;
      const rx = at[0]! - body.place[i]!,
        ry = at[1]! - body.place[i + 1]!,
        rz = at[2]! - body.place[i + 2]!;
      const k = share * strength;
      speed[i]! += (ry * along[2]! - rz * along[1]!) * k;
      speed[i + 1]! += (rz * along[0]! - rx * along[2]!) * k;
      speed[i + 2]! += (rx * along[1]! - ry * along[0]!) * k;
    }
  };

  return {
    hips,
    fold(x, z, strength) {
      for (const [bone, turn] of FOLD) {
        speed[bone * 3]! += x * turn * strength;
        speed[bone * 3 + 2]! += z * turn * strength;
      }
      for (let k = 0; k < 3; k++) going[k]! *= 1.8;
    },
    blow(body, at, along, strength, legs) {
      if (legs) {
        const left = BONE.calf_l * 3;
        const right = BONE.calf_r * 3;
        const far = (i: number): number =>
          Math.hypot(at[0]! - body.place[i]!, at[2]! - body.place[i + 2]!);
        kick(far(left) < far(right) ? LEGS.slice(0, 2) : LEGS.slice(2), body, at, along, strength);
      }
      kick(SPINE, body, at, along, legs ? strength * 0.35 : strength);
      going[0]! += along[0]! * strength * HIPS.push;
      going[1]! -= strength * HIPS.drop;
      going[2]! += along[2]! * strength * HIPS.push;
      // The arms stay behind when the trunk is thrown back.
      kick(ARMS, body, at, [-along[0]!, -along[1]!, -along[2]!], strength * 0.8);
    },
    jolt(x, y, z) {
      for (const { bone, share } of SPINE) {
        const k = share / 40;
        speed[bone * 3]! += x * k;
        speed[bone * 3 + 1]! += y * k;
        speed[bone * 3 + 2]! += z * k;
      }
    },
    step(dt) {
      if (dt <= 0) return;
      const slices = Math.max(1, Math.ceil(dt * 120));
      for (let n = 0; n < slices; n++)
        for (let k = 0; k < 3; k++) {
          const pull = -HIPS.rate * HIPS.rate * hips[k]! - 2 * HIPS.damping * HIPS.rate * going[k]!;
          going[k]! += (pull * dt) / slices;
          hips[k]! += (going[k]! * dt) / slices;
          hips[k] = Math.max(-HIPS.mostM, Math.min(k === 1 ? 0.01 : HIPS.mostM, hips[k]!));
        }
      for (const { bone, rate, most } of ALL) {
        const i = bone * 3;
        // Exact enough at any frame rate: small steps of the spring.
        const parts = Math.max(1, Math.ceil(dt * 120));
        const h = dt / parts;
        for (let p = 0; p < parts; p++)
          for (let k = i; k < i + 3; k++) {
            speed[k]! += (-rate * rate * angle[k]! - 2 * DAMPING * rate * speed[k]!) * h;
            angle[k]! += speed[k]! * h;
          }
        const size = Math.hypot(angle[i]!, angle[i + 1]!, angle[i + 2]!);
        if (size <= most) continue;
        for (let k = i; k < i + 3; k++) {
          angle[k]! *= most / size;
          speed[k]! *= 0.5;
        }
      }
    },
    apply(turn, i) {
      if (gives[i]) bend(turn, i, angle[i * 3]!, angle[i * 3 + 1]!, angle[i * 3 + 2]!);
    },
    reset() {
      angle.fill(0);
      speed.fill(0);
      hips.fill(0);
      going.fill(0);
    },
  };
}
