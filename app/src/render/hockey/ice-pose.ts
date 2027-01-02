// The pose of a body on the ice: where its hips, skates, hands and stick are. Body space: metres, y up
// from the ice, the chest looks to +z, the left hand is at +x. ice-rig.ts turns it into joints. Pure.
export type Vec = [number, number, number];

export interface Skate {
  /** Where the blade stands, m. */
  at: Vec;
  /** Where the toe looks: about the upright, up and down, and over the edge, rad. */
  yaw: number;
  pitch: number;
  roll: number;
  /** 1 turns the front of the shin forwards, as the pads of a goalkeeper on the ice. */
  flare: number;
}
export interface Hand {
  /** Middle of the fist, m. */
  at: Vec;
  /** Along what it holds, towards the thumb; zero length = it holds nothing. */
  grip: Vec;
  /** Where the elbow goes. */
  elbow: Vec;
}
/** Turns about the upright, forwards and to the right, rad; applied in this order. */
export type Lean = [yaw: number, pitch: number, roll: number];

export interface IcePose {
  /** Left, right. */
  skates: [Skate, Skate];
  hands: [Hand, Hand];
  hips: Vec;
  hipLean: Lean;
  chestLean: Lean;
  headLean: Lean;
  /** Heel of the blade, and where the shaft and the toe go from it. */
  stick: { heel: Vec; up: Vec; toe: Vec };
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
}

const skate = (side: number): Skate => ({
  ...{ at: [side * 0.18, 0, 0], yaw: 0, pitch: 0, roll: 0, flare: 0 },
});
const hand = (side: number): Hand => ({
  ...{ at: [side * 0.3, 0.9, 0.3], grip: [0, 0, 0], elbow: [side, -0.4, -0.6] },
});
export const createIcePose = (): IcePose => ({
  skates: [skate(1), skate(-1)],
  hands: [hand(1), hand(-1)],
  hips: [0, 1.05, 0],
  hipLean: [0, 0, 0],
  chestLean: [0, 0, 0],
  headLean: [0, 0, 0],
  stick: { heel: [0, 0, 1], up: [0, 1, 0], toe: [0, 0, 1] },
  ...{ x: 0, y: 0, z: 0, yaw: 0, scale: 1 },
});
