// A goalkeeper: deep in the stance before the puck, small steps along the crease, down on the pads
// for a low shot, the mitt or the blocker out for a high one; upright while nobody plays. Pure.
import { KEEPER_GRIP_M } from './keeper-gear';
import type { IcePose, Vec } from './ice-pose';
import { toward } from './stride';

export interface KeeperState {
  /** 0 … 1: deep in the stance, down on the pads, an arm out to the puck. */
  ready: number;
  down: number;
  out: number;
  /** Where that arm goes, m. */
  catch: Vec;
  beat: number;
}
export const createKeeper = (): KeeperState => ({
  ...{ ready: 0, down: 0, out: 0, catch: [0.4, 0.8, 0.4], beat: 0 },
});

export interface KeeperPlay {
  /** 1 = the mitt is on the left hand. */
  mitt: number;
  /** The puck is in play. */
  playing: boolean;
  /** To the left and forwards of the body, m/s. */
  vx: number;
  vz: number;
  /** A shot on its way or just past: seconds from the save, and where it came, body space, m. */
  save: { since: number; x: number; y: number } | null;
  /** It went in: the keeper stays down for longer. */
  beaten: boolean;
}

const LOW_M = 0.45;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));

export function poseKeeper(s: KeeperState, play: KeeperPlay, pose: IcePose, dt: number): void {
  const { mitt, save, beaten } = play;
  const since = save ? save.since : 99;
  const threat = save !== null && since > -0.32 && since < (beaten ? 2.4 : 0.9);
  s.ready += ((play.playing || threat ? 1 : 0) - s.ready) * toward(dt, 0.35);
  // Most keepers go down on every shot from near; the arm finds the high one.
  s.down += ((threat ? 1 : 0) - s.down) * toward(dt, threat ? 0.08 : 0.24);
  const high = threat && save!.y > LOW_M * 0.6 && since < 0.7;
  s.out += ((high ? 1 : 0) - s.out) * toward(dt, high ? 0.07 : 0.22);
  if (threat) {
    s.catch[0] += (clamp(save!.x, -0.95, 0.95) - s.catch[0]) * toward(dt, 0.06);
    s.catch[1] += (clamp(save!.y, 0.2, 1.3) - s.catch[1]) * toward(dt, 0.06);
  }
  const { ready, down, out } = s;
  const speed = Math.hypot(play.vx, play.vz);
  s.beat = (s.beat + dt * Math.min(2.2, 0.4 + speed * 0.9)) % 1;
  const step = Math.min(1, speed / 1.2) * (1 - down);
  const swing = Math.sin(2 * Math.PI * s.beat);
  const lean = threat ? clamp(save!.x, -0.6, 0.6) * down * 0.45 : 0;

  pose.skates.forEach((skate, i) => {
    const side = i ? -1 : 1;
    const lift = Math.max(0, side * swing) * step;
    const stance = mix(0.2, 0.34, ready) + 0.07 * side * swing * step * Math.sign(play.vx || 1);
    skate.at[0] = mix(side * stance, side * 0.66 + lean * 0.4, down);
    skate.at[1] = mix(lift * 0.03, 0.06, down);
    skate.at[2] = mix(0.04, -0.16, down);
    skate.yaw = side * mix(mix(0.25, 0.12, ready), 1.25, down);
    skate.pitch = down * 0.5;
    skate.roll = side * down * 1.05 + side * ready * 0.16 * (1 - down);
    skate.flare = down;
  });
  const bob = 0.012 * Math.sin(4 * Math.PI * s.beat) * ready;
  pose.hips = [
    lean * 0.5,
    mix(mix(1.02, 0.8, ready), 0.53, down) + bob,
    mix(mix(-0.03, -0.17, ready), -0.06, down),
  ];
  pose.hipLean = [0, mix(0.1, 0.5, ready) * (1 - 0.6 * down), -lean * 0.3];
  pose.chestLean = [0, mix(0.15, 0.72, ready) * (1 - 0.45 * down), -lean * 0.8];

  // The mitt open beside the knee, the other hand with the stick before it.
  const [glove, board] = mitt > 0 ? [pose.hands[0], pose.hands[1]] : [pose.hands[1], pose.hands[0]];
  const level = pose.hips[1];
  const caught = out * (s.catch[0] * mitt > -0.12 ? 1 : 0);
  const blocked = out - caught;
  glove.at[0] = mix(mitt * mix(0.34, 0.46, ready) + lean, s.catch[0], caught);
  glove.at[1] = mix(level - mix(0.02, -0.08, ready) + 0.1 * down, s.catch[1], caught);
  glove.at[2] = mix(mix(0.2, 0.34, ready), 0.42, caught);
  glove.grip = [0, 0, 0];
  glove.elbow = [mitt, -0.5, -0.4];
  board.at[0] = mix(-mitt * mix(0.3, 0.38, ready) + lean, s.catch[0], blocked);
  board.at[1] = mix(mix(0.78, 0.56, ready), s.catch[1], blocked);
  board.at[2] = mix(mix(0.3, 0.36, ready), 0.44, blocked);
  board.elbow = [-mitt, -0.2, -0.5];

  // The blade lies across the gap between the pads and keeps to the ice while the hand can.
  const { stick } = pose;
  const rise = clamp(board.at[1], 0.05, KEEPER_GRIP_M - 0.03);
  const level2 = Math.sqrt(KEEPER_GRIP_M * KEEPER_GRIP_M - rise * rise);
  const way: Vec = [mitt * 0.86, 0, mix(0.5, 0.2, ready)];
  const long = Math.hypot(way[0], way[2]);
  stick.toe = [way[0] / long, 0, way[2] / long];
  stick.heel = [
    board.at[0] + stick.toe[0] * level2,
    board.at[1] - rise,
    board.at[2] + stick.toe[2] * level2 + 0.04,
  ];
  for (let k = 0; k < 3; k++) stick.up[k] = (board.at[k]! - stick.heel[k]!) / KEEPER_GRIP_M;
  board.grip = [-stick.up[0], -stick.up[1], -stick.up[2]];
}
