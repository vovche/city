// The stick and the two hands on it: carried on the ice after the puck, swung for a pass or a shot,
// held up after a goal. The swings are keyed by the moment the blade meets the puck. Pure.
import { STICK_M } from './keeper-gear';
import type { IcePose, Vec } from './ice-pose';

/** From the heel to the upper and to the lower fist, m. */
const TOP_M = STICK_M - 0.07;
const LOW_M = 0.86;

/** Seconds from the contact, then the heel of the blade and the upper fist. For a player who shoots
 *  left: x grows to the side of the blade. */
type Key = [s: number, hx: number, hy: number, hz: number, tx: number, ty: number, tz: number];
const SWINGS = {
  slap: [
    [-0.85, 0.4, 0, 1.0, -0.12, 0.95, 0.36],
    [-0.48, 0.85, 0.7, -0.45, 0.04, 1.08, 0.36],
    [-0.27, 0.7, 1.6, -0.95, 0.08, 1.16, 0.34],
    [-0.16, 0.75, 1.1, -0.8, 0.02, 1.12, 0.38],
    [-0.05, 0.6, 0.06, 0.3, -0.1, 0.98, 0.42],
    [0, 0.45, 0, 0.82, -0.14, 0.94, 0.46],
    [0.14, 0.0, 0.35, 1.45, -0.22, 1.02, 0.5],
    [0.34, -0.55, 1.15, 1.25, -0.2, 1.16, 0.46],
    [0.55, -0.3, 0.7, 1.25, -0.16, 1.06, 0.42],
    [0.95, 0.36, 0, 1.05, -0.12, 0.95, 0.36],
  ],
  shot: [
    [-0.55, 0.42, 0, 0.95, -0.12, 0.95, 0.36],
    [-0.28, 0.62, 0, 0.35, -0.02, 1.02, 0.42],
    [-0.1, 0.5, 0, 0.62, -0.06, 0.98, 0.46],
    [0, 0.34, 0, 1.0, -0.16, 0.94, 0.42],
    [0.13, -0.05, 0.3, 1.4, -0.2, 0.98, 0.44],
    [0.3, -0.25, 0.62, 1.35, -0.18, 1.04, 0.44],
    [0.7, 0.36, 0, 1.05, -0.12, 0.95, 0.36],
  ],
  pass: [
    [-0.4, 0.42, 0, 0.95, -0.12, 0.95, 0.36],
    [-0.18, 0.55, 0, 0.55, -0.04, 0.99, 0.42],
    [0, 0.34, 0, 1.0, -0.14, 0.95, 0.42],
    [0.16, 0.02, 0.1, 1.28, -0.18, 0.97, 0.44],
    [0.5, 0.38, 0, 1.0, -0.12, 0.95, 0.36],
  ],
  poke: [
    [-0.25, 0.4, 0, 1.0, -0.12, 0.95, 0.36],
    [0, 0.3, 0, 1.35, -0.1, 0.82, 0.62],
    [0.3, 0.4, 0, 1.0, -0.12, 0.95, 0.36],
  ],
  faceoff: [
    [-2.6, 0.38, 0, 1.0, -0.12, 0.95, 0.36],
    [-1.9, 0.16, 0.02, 0.86, -0.14, 0.8, 0.44],
    [-0.06, 0.16, 0.05, 0.84, -0.14, 0.8, 0.44],
    [0.06, 0.06, 0, 0.9, -0.16, 0.8, 0.44],
    [0.24, 0.5, 0, 0.55, -0.08, 0.86, 0.4],
    [0.6, 0.38, 0, 1.0, -0.12, 0.95, 0.36],
  ],
  cheer: [
    [0.15, 0.38, 0, 1.0, -0.12, 0.95, 0.36],
    [0.6, 0.1, 2.3, 0.75, -0.34, 1.68, 0.2],
    [1.1, 0.2, 2.4, 0.5, -0.34, 1.72, 0.18],
    [1.6, 0.0, 2.35, 0.7, -0.34, 1.68, 0.2],
    [2.1, 0.2, 2.4, 0.5, -0.34, 1.72, 0.18],
    [2.6, 0.1, 2.3, 0.7, -0.34, 1.66, 0.2],
    [3.3, 0.38, 0, 1.0, -0.12, 0.95, 0.36],
  ],
} satisfies Record<string, Key[]>;
export type Swing = keyof typeof SWINGS;
export const SWING_OF: Partial<Record<string, Swing>> = {
  ...{ slap: 'slap', shot: 'shot', pass: 'pass', dump: 'shot', tip: 'poke', poke: 'poke' },
  ...{ faceoff: 'faceoff', cheer: 'cheer' },
};
export const swingSpan = (swing: Swing): [number, number] => [
  SWINGS[swing][0]![0],
  SWINGS[swing].at(-1)![0],
];

/** Heel and upper fist of a swing at a moment, into `out`. */
function sample(swing: Swing, t: number, out: number[]): void {
  const keys: readonly Key[] = SWINGS[swing];
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1]![0] <= t) i++;
  const [b, c] = [keys[i]!, keys[i + 1]!];
  const [a, d] = [keys[i - 1] ?? b, keys[i + 2] ?? c];
  const span = c[0] - b[0];
  const k = Math.min(1, Math.max(0, (t - b[0]) / span));
  const k2 = k * k;
  const k3 = k2 * k;
  for (let n = 0; n < 6; n++) {
    const mb = a === b ? 0 : ((c[n + 1]! - a[n + 1]!) / (c[0] - a[0])) * span;
    const mc = d === c ? 0 : ((d[n + 1]! - b[n + 1]!) / (d[0] - b[0])) * span;
    out[n] =
      (2 * k3 - 3 * k2 + 1) * b[n + 1]! +
      (k3 - 2 * k2 + k) * mb +
      (3 * k2 - 2 * k3) * c[n + 1]! +
      (k3 - k2) * mc;
  }
}

export interface StickState {
  /** Heel of the blade and the upper fist, as last shown. */
  heel: Vec;
  top: Vec;
  /** 1 = both hands on the stick. */
  both: number;
}
export const createStick = (): StickState => ({
  heel: [0.38, 0, 1],
  top: [-0.12, 0.95, 0.36],
  both: 1,
});

export interface Play {
  /** 1 = shoots left. */
  hand: number;
  /** Where the blade wants to be on the ice, in the space of the body; null = just before it. */
  reach: { x: number; z: number; weight: number } | null;
  swing: Swing | null;
  /** Seconds from the contact; negative before it. */
  since: number;
  /** Where the puck is met and where it goes from there, in the space of the body at that moment. */
  contact: { x: number; z: number; way: number } | null;
  /** Skates hard without the puck: one hand leaves the stick. */
  free: boolean;
  /** Where the strides are, for the free arm. */
  beat: number;
}

/** The puck lies so far from the heel on the blade, m. */
const ON_BLADE_M = 0.17;
const keyed = [0, 0, 0, 0, 0, 0];

/** Takes the stick to its place and the hands with it; `follow` is the share of the way this frame. */
export function poseStick(s: StickState, play: Play, pose: IcePose, follow: number): void {
  const { hand, reach, swing, since, contact } = play;
  const want: [Vec, Vec] = [
    [hand * 0.38, 0, 1],
    [-hand * 0.13, 0.95, 0.34],
  ];
  let quick = follow;
  if (reach) {
    const far = Math.hypot(reach.x, reach.z) || 1;
    const long = Math.min(1.5, Math.max(0.5, far)) - ON_BLADE_M * 0.6;
    want[0][0] += ((reach.x / far) * long - want[0][0]) * reach.weight;
    want[0][2] += ((reach.z / far) * long - want[0][2]) * reach.weight;
  }
  if (swing) {
    sample(swing, since, keyed);
    const [hx, hy, hz, tx, ty, tz] = keyed as [number, number, number, number, number, number];
    // The swing turns with the puck that leaves, and its middle is where the puck was.
    const turn = contact ? Math.max(-0.8, Math.min(0.8, contact.way)) : 0;
    const [c, n] = [Math.cos(turn), Math.sin(turn)];
    const hit = contact ? Math.max(0, 1 - Math.abs(since) / 0.3) : 0;
    const x = hand * hx * c + hz * n;
    const z = hz * c - hand * hx * n;
    want[0] = [x, hy, z];
    if (contact && hit) {
      const far = Math.hypot(contact.x, contact.z) || 1;
      const long = Math.min(1.45, Math.max(0.5, far)) - ON_BLADE_M;
      want[0][0] += ((contact.x / far) * long - x) * hit;
      want[0][2] += ((contact.z / far) * long - z) * hit;
    }
    want[1] = [hand * tx, ty, tz];
    quick = Math.max(follow, 0.75);
  }
  // The upper fist rides with the chest.
  want[1][0] += pose.hips[0] * 0.9;
  want[1][1] += swing === 'cheer' ? 0 : (pose.hips[1] - 0.92) * 0.8;
  want[1][2] += pose.hips[2] + 0.1;
  for (let k = 0; k < 3; k++) {
    s.heel[k]! += (want[0][k]! - s.heel[k]!) * quick;
    s.top[k]! += (want[1][k]! - s.top[k]!) * Math.max(quick, 0.5);
  }
  s.both += ((play.free ? 0 : 1) - s.both) * Math.min(1, follow * 0.8);

  // The stick keeps its length: first the fist goes up or down for it, then to or from the blade.
  const { top, heel } = s;
  let dx = heel[0] - top[0];
  let dz = heel[2] - top[2];
  let level = Math.hypot(dx, dz) || 0.01;
  dx /= level;
  dz /= level;
  if (heel[1] < 0.3) {
    const high = heel[1] + Math.sqrt(Math.max(0.3, TOP_M * TOP_M - level * level));
    top[1] += Math.max(-0.12, Math.min(0.14, high - top[1]));
  }
  const rise = Math.max(-TOP_M, Math.min(TOP_M, top[1] - heel[1]));
  level = Math.sqrt(Math.max(0, TOP_M * TOP_M - rise * rise));
  const shift = Math.hypot(heel[0] - top[0], heel[2] - top[2]) - level;
  const give = Math.max(-0.12, Math.min(0.12, shift));
  const fist: Vec = [top[0] + dx * give, top[1], top[2] + dz * give];
  const { stick, hands } = pose;
  stick.heel[0] = fist[0] + dx * level;
  stick.heel[1] = heel[1];
  stick.heel[2] = fist[2] + dz * level;
  for (let k = 0; k < 3; k++) stick.up[k] = (fist[k]! - stick.heel[k]!) / TOP_M;
  stick.toe[0] = dx;
  stick.toe[1] = heel[1] > 0.3 ? -0.3 : 0;
  stick.toe[2] = dz;

  const [upper, lower] = hand > 0 ? [hands[1], hands[0]] : [hands[0], hands[1]];
  for (let k = 0; k < 3; k++) {
    upper.at[k] = fist[k]!;
    upper.grip[k] = -stick.up[k]!;
    lower.at[k] = stick.heel[k]! + stick.up[k]! * LOW_M;
    lower.grip[k] = -stick.up[k]!;
  }
  upper.elbow = [-hand * 0.9, -0.1, -0.55];
  lower.elbow = [hand * 0.9, -0.35, -0.5];
  if (s.both > 0.99) return;
  // The free arm swings against the legs.
  const beat = Math.sin(2 * Math.PI * (play.beat + (hand > 0 ? 0.35 : 0.85)));
  const loose: Vec = [
    pose.hips[0] + hand * (0.44 - 0.12 * beat),
    pose.hips[1] + 0.02 + 0.08 * beat,
    pose.hips[2] + 0.18 + 0.3 * beat,
  ];
  for (let k = 0; k < 3; k++) lower.at[k] = loose[k]! + (lower.at[k]! - loose[k]!) * s.both;
  if (s.both < 0.5) lower.grip = [0, 0, 0];
}
