// What only a goalkeeper wears, and the sticks of everybody. Pure.
import { ANCHOR_BASE, REGION } from '../avatars/crowd-format';
import { add, lerp, rigid, type Cut, type GearKit } from './gear-kit';
import type { Point } from '../avatars/crowd-vertex';
import { limbAxes, SIDES, type Joint } from './skater-gear';

const X: Point = [1, 0, 0];
const Z: Point = [0, 0, 1];

/** A stick hangs on the first anchor: its heel is the origin, the shaft goes along +y. */
const STICK = rigid(ANCHOR_BASE);
/** From the heel of the blade to the end of the shaft, m. */
export const STICK_M = 1.42;
export const BLADE_LONG_M = 0.3;
/** Angle between the shaft and the ice the blade is cut for, rad. */
export const LIE_RAD = 0.75;
const TOE: Point = [0, -Math.sin(LIE_RAD), Math.cos(LIE_RAD)];
const UP: Point = [0, Math.cos(LIE_RAD), Math.sin(LIE_RAD)];

const plank = (at: Point, w: number, d: number, region: number, front = Z): Cut => ({
  at,
  ...{ w, d, side: X, front, square: 5, skin: STICK, region },
});

/** `curve`: 1 bends the toe to the left of the player, −1 to the right. */
export function stick(kit: GearKit, curve: number): void {
  const { prop, propTrim, dark } = REGION;
  const shaft = (y: number, region: number): Cut => plank([0, y, 0], 0.0125, 0.017, region);
  kit.loft(
    [
      shaft(0.02, prop),
      shaft(0.42, propTrim),
      shaft(0.62, prop),
      shaft(STICK_M - 0.16, REGION.paper),
      shaft(STICK_M, REGION.paper),
    ],
    { start: true, end: true },
  );
  const steps = kit.round > 8 ? 6 : 3;
  const blade = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const at = add(add([0, 0, 0], TOE, -0.02 + t * BLADE_LONG_M), UP, 0.038);
    const high = (0.026 + 0.012 * Math.min(1, t * 2)) * (i === steps ? 0.72 : 1);
    return plank(add(at, X, curve * 0.035 * t * t), 0.006, high, i ? dark : prop, UP);
  });
  kit.loft(blade, { start: true, end: true });
}

export const KEEPER_STICK_M = 1.16;
/** From the heel to the place the blocker hand holds, m. */
export const KEEPER_GRIP_M = 0.66;
export function keeperStick(kit: GearKit): void {
  const { prop, propTrim, paper } = REGION;
  kit.loft(
    [
      plank([0, 0.0, 0.012], 0.011, 0.045, prop),
      plank([0, 0.1, 0.012], 0.011, 0.046, propTrim),
      plank([0, 0.56, 0.012], 0.011, 0.044, prop),
      plank([0, 0.63, 0], 0.012, 0.018, prop),
      plank([0, KEEPER_STICK_M - 0.06, 0], 0.012, 0.016, paper),
      plank([0, KEEPER_STICK_M, 0], 0.02, 0.022, paper),
    ],
    { start: true, end: true },
  );
  const blade = [0, 0.5, 1].map(t =>
    plank(add(add([0, 0, 0], TOE, -0.03 + t * 0.38), UP, 0.048), 0.008, 0.045, REGION.dark, UP),
  );
  kit.loft(blade, { start: true, end: true });
}

/** The pads: a wide board before each leg, from the skate to over the knee. */
export function legPads(kit: GearKit, joint: Joint): void {
  const main: number = REGION.mask;
  const trim: number = REGION.maskTrim;
  for (const { side, leg } of SIDES) {
    const [knee, ankle] = [joint(leg + 1), joint(leg + 2)];
    const skin = rigid(leg + 1);
    const at = (t: number, ahead: number): Point =>
      add(add(lerp(knee, ankle, t), Z, ahead), X, side * 0.012);
    const board = (t: number, w: number, d: number, ahead: number, region = main): Cut => ({
      at: at(t, ahead),
      ...{ w, d, side: X, front: Z, square: 5, skin, region },
    });
    kit.loft(
      [
        board(-0.44, 0.125, 0.03, 0.1),
        board(-0.36, 0.138, 0.042, 0.115, trim),
        board(-0.24, 0.142, 0.05, 0.12),
        board(0.02, 0.146, 0.062, 0.118, trim),
        board(0.14, 0.146, 0.058, 0.112),
        board(0.55, 0.144, 0.054, 0.095, trim),
        board(0.66, 0.142, 0.052, 0.092),
        board(0.95, 0.135, 0.048, 0.105),
        board(1.1, 0.11, 0.04, 0.14),
      ],
      { start: true, end: true },
    );
    // What holds it behind the calf.
    for (const t of [0.05, 0.4, 0.75])
      kit.box(at(t, 0.0), [0.095, 0, 0], [0, 0.022, 0], [0, 0, 0.085], REGION.dark, skin);
  }
}

/** The board on the hand with the stick, and the mitt of the other one. */
export function keeperHands(kit: GearKit, joint: Joint, mitt: number, board: number): void {
  const main: number = REGION.mask;
  const trim: number = REGION.maskTrim;
  const outOf = (arm: number): number => (joint(arm)[0] > 0 ? 1 : -1);
  {
    const wrist = joint(board + 2);
    const { along, side, thumb } = limbAxes(joint(board + 1), wrist);
    const out = outOf(board);
    const skin = rigid(board + 2);
    const face = add(add(wrist, along, 0.0), side, out * 0.075);
    const half = (k: Point, n: number): Point => [k[0] * n, k[1] * n, k[2] * n];
    kit.box(face, half(side, 0.022), half(thumb, 0.1), half(along, 0.17), main, skin);
    const rim = add(face, side, out * 0.005);
    kit.box(add(rim, along, 0.1), half(side, 0.022), half(thumb, 0.09), half(along, 0.03), trim, skin); // prettier-ignore
    kit.box(add(rim, along, -0.1), half(side, 0.022), half(thumb, 0.09), half(along, 0.03), trim, skin); // prettier-ignore
  }
  const wrist = joint(mitt + 2);
  const { along, side, thumb } = limbAxes(joint(mitt + 1), wrist);
  const inward = -outOf(mitt);
  const skin = rigid(mitt + 2);
  // The pocket opens to the shooter when the palm does.
  const pocket = (deep: number, r: number, region: number): Cut => ({
    at: add(add(add(wrist, along, 0.1), side, inward * deep), thumb, 0.02),
    ...{ w: r, d: r * 1.12, side: along, front: thumb, skin, region },
  });
  kit.loft(
    [
      pocket(0.055, 0.155, trim),
      pocket(0.03, 0.165, main),
      pocket(-0.03, 0.15, main),
      pocket(-0.085, 0.1, main),
      pocket(-0.1, 0.05, main),
    ],
    { end: true },
  );
  const web = (deep: number, r: number): Cut => pocket(deep, r, REGION.dark);
  kit.loft([web(0.05, 0.14), web(0.0, 0.115), web(-0.04, 0.05)], { end: true });
  const cuff = (at: number, w: number): Cut => ({
    at: add(wrist, along, at),
    ...{ w, d: w * 1.25, side, front: thumb, square: 3, skin, region: trim },
  });
  kit.loft([cuff(-0.15, 0.075), cuff(-0.04, 0.066), cuff(0.02, 0.05)], { start: true });
}
