// The gear of a hockey player over the body of a pedestrian: a jersey over shoulder pads, breezers,
// socks over shin pads, skates, gloves, a helmet with a visor. All of it follows the joints of the
// body it is made for, so one set fits every height. Pure.
import { REGION } from '../avatars/crowd-format';
import { BONE } from '../avatars/people-bones';
import { add, between, cross, lerp, rigid, sub, unit, type Cut, type GearKit } from './gear-kit';
import type { Point } from '../avatars/crowd-vertex';

/** Height of a skate blade under the sole, m. */
export const BLADE_M = 0.075;
/** How far the blade reaches from the ankle, m. */
export const HEEL_M = 0.1;
export const TOE_M = 0.25;
/** From the wrist to the middle of the fist, m. */
export const FIST_M = 0.07;

export type Joint = (bone: number) => Point;
export interface Bulk {
  /** 1 for a skater, more for the pads of a goalkeeper. */
  chest: number;
  legs: number;
}

const X: Point = [1, 0, 0];
const Y: Point = [0, 1, 0];
const Z: Point = [0, 0, 1];
export const SIDES = [
  { side: 1, arm: BONE.upperarm_l, leg: BONE.thigh_l },
  { side: -1, arm: BONE.upperarm_r, leg: BONE.thigh_r },
] as const;

/** Axes across a limb: `thumb` is where the thumb of a fist looks in rest. */
export function limbAxes(from: Point, to: Point): { along: Point; side: Point; thumb: Point } {
  const along = unit(sub(to, from));
  const side = unit(cross(Y, along));
  return { along, side, thumb: cross(along, side) };
}

/** `plain`: the sweater of an official has no bands. */
export function jersey(kit: GearKit, joint: Joint, { chest }: Bulk, plain = false): void {
  const pelvis = joint(BONE.pelvis)[1];
  const shoulder = joint(BONE.upperarm_l)[1];
  const neck = joint(BONE.neck_01)[1];
  const up = (t: number): number => pelvis + (shoulder - pelvis) * t;
  const low = between(BONE.pelvis, BONE.spine_01, 0.3);
  const waist = between(BONE.spine_01, BONE.spine_02, 0.5);
  const ribs = between(BONE.spine_02, BONE.spine_03, 0.7);
  const top = rigid(BONE.spine_03);
  const cut = (y: number, w: number, d: number, z: number, skin = top, region = 1): Cut => ({
    at: [0, y, z],
    ...{ w: w * chest, d: d * chest, side: X, front: Z, square: 2.5, skin, region },
  });
  const trim = plain ? REGION.shirt : REGION.shirtTrim;
  const band = plain ? REGION.shirt : REGION.hatTrim;
  kit.loft([
    cut(up(-0.36), 0.236, 0.196, 0, rigid(BONE.pelvis)),
    cut(up(-0.26), 0.234, 0.19, 0, rigid(BONE.pelvis), trim),
    cut(up(-0.1), 0.228, 0.18, 0, low, band),
    cut(up(-0.04), 0.224, 0.176, 0, low),
    cut(up(0.2), 0.213, 0.163, 0, waist),
    cut(up(0.5), 0.222, 0.165, 0, ribs),
    cut(up(0.8), 0.238, 0.172, 0.002),
    cut(up(0.95), 0.225, 0.158, 0.002),
    cut(up(1.06), 0.185, 0.128, 0.006),
    cut(up(1.13), 0.125, 0.098, 0.014, top, trim),
    cut(neck + 0.005, 0.078, 0.078, 0.018),
    cut(neck + 0.03, 0.068, 0.07, 0.022),
  ]);
  for (const { arm } of SIDES) {
    const [a, b, c] = [joint(arm), joint(arm + 1), joint(arm + 2)];
    const upper = limbAxes(a, b);
    const lower = limbAxes(b, c);
    const sleeve = (at: Point, w: number, skin = rigid(arm), region = 1, axes = upper): Cut => ({
      at,
      ...{ w: w * chest, d: w * chest, side: axes.side, front: axes.thumb, skin, region },
    });
    const elbow = between(arm, arm + 1, 0.5);
    kit.loft(
      [
        sleeve(add(a, upper.along, -0.085), 0.07, between(BONE.spine_03, arm, 0.35)),
        sleeve(add(a, upper.along, -0.045), 0.108, between(BONE.spine_03, arm, 0.7)),
        sleeve(add(a, upper.along, 0.02), 0.118),
        sleeve(lerp(a, b, 0.5), 0.1),
        sleeve(lerp(a, b, 0.66), 0.094, rigid(arm), trim),
        sleeve(lerp(a, b, 0.86), 0.09, between(arm, arm + 1, 0.2), band),
        sleeve(lerp(b, c, 0.02), 0.088, elbow, 1, lower),
        sleeve(lerp(b, c, 0.3), 0.08, rigid(arm + 1), 1, lower),
        sleeve(lerp(b, c, 0.6), 0.074, rigid(arm + 1), 1, lower),
        sleeve(lerp(b, c, 0.78), 0.068, rigid(arm + 1), 1, lower),
      ],
      { start: true, end: true },
    );
  }
}

/** Padded shorts to the knee, or the long trousers of an official. */
export function breezers(kit: GearKit, joint: Joint, { legs }: Bulk, long = false): void {
  const pelvis = joint(BONE.pelvis);
  const hip = rigid(BONE.pelvis);
  const region = REGION.pants;
  const cut = (y: number, w: number, d: number): Cut => ({
    at: [0, pelvis[1] + y, -0.004],
    ...{ w: w * legs, d: d * legs, side: X, front: Z, square: 2.4, skin: hip, region },
  });
  kit.loft([cut(0.06, 0.16, 0.13), cut(-0.06, 0.185, 0.148), cut(-0.17, 0.185, 0.145)], {
    end: true,
  });
  for (const { side, leg } of SIDES) {
    const [a, b, c] = [joint(leg), joint(leg + 1), joint(leg + 2)];
    const tube = (at: Point, w: number, d: number, skin = rigid(leg), shade = 1): Cut => ({
      at: add(at, X, side * 0.012),
      ...{ w: w * legs, d: d * legs, side: X, front: Z, square: 2.3, skin, region, shade },
    });
    const slim = long ? 0.86 : 1;
    const cuts = [
      tube(add(a, Y, -0.02), 0.1, 0.135, between(BONE.pelvis, leg, 0.45), 0.85),
      tube(lerp(a, b, 0.25), 0.104 * slim, 0.14 * slim, between(BONE.pelvis, leg, 0.85)),
      tube(lerp(a, b, 0.55), 0.116 * slim, 0.134 * slim),
      tube(lerp(a, b, 0.84), 0.112 * slim, 0.122 * slim),
    ];
    if (long)
      cuts.push(
        tube(b, 0.084, 0.09, between(leg, leg + 1, 0.5)),
        tube(lerp(b, c, 0.5), 0.078, 0.084, rigid(leg + 1)),
        tube(lerp(b, c, 0.86), 0.074, 0.08, rigid(leg + 1)),
      );
    kit.loft(cuts, { start: true, end: true });
    // The stripe down the side.
    const from = lerp(a, b, 0.4);
    const to = lerp(a, b, 0.82);
    const out = add(lerp(from, to, 0.5), X, side * (0.012 + 0.108 * legs));
    const tall: Point = [(from[0] - to[0]) / 2, (from[1] - to[1]) / 2, 0];
    if (!long) kit.box(out, [0.01, 0, 0], tall, [0, 0, 0.034], REGION.pantsTrim, rigid(leg));
  }
}

/** Socks over the shin pads, with two stripes. */
export function socks(kit: GearKit, joint: Joint): void {
  const trim = REGION.outerTrim;
  for (const { leg } of SIDES) {
    const [a, b, c] = [joint(leg), joint(leg + 1), joint(leg + 2)];
    const tube = (at: Point, w: number, d: number, skin = rigid(leg + 1), region = 8): Cut => ({
      at: add(at, Z, 0.008),
      ...{ w, d, side: X, front: Z, skin, region },
    });
    kit.loft([
      tube(lerp(a, b, 0.78), 0.078, 0.085, rigid(leg)),
      tube(lerp(a, b, 0.96), 0.076, 0.09, between(leg, leg + 1, 0.5)),
      tube(lerp(b, c, 0.1), 0.077, 0.094),
      tube(lerp(b, c, 0.28), 0.077, 0.09),
      tube(lerp(b, c, 0.42), 0.076, 0.086, rigid(leg + 1), trim),
      tube(lerp(b, c, 0.54), 0.073, 0.08),
      tube(lerp(b, c, 0.62), 0.07, 0.076, rigid(leg + 1), trim),
      tube(lerp(b, c, 0.68), 0.066, 0.07),
      tube(lerp(b, c, 0.9), 0.056, 0.06, between(leg + 1, leg + 2, 0.5)),
    ]);
  }
}

export function skates(kit: GearKit, joint: Joint): void {
  for (const { leg } of SIDES) {
    const foot = leg + 2;
    const skin = rigid(foot);
    const [x, , z] = joint(foot);
    const boot = (along: number, top: number, w: number, region: number = REGION.shoes): Cut => ({
      at: [x, top / 2 + 0.002, z + along],
      ...{ w, d: top / 2, side: X, front: Y, square: 3, skin, region },
    });
    kit.loft(
      [
        boot(-0.085, 0.1, 0.03),
        boot(-0.07, 0.15, 0.042),
        boot(0.01, 0.17, 0.05),
        boot(0.065, 0.135, 0.05),
        boot(0.12, 0.1, 0.051, REGION.shoeTrim),
        boot(0.2, 0.08, 0.048, REGION.shoeTrim),
        boot(0.245, 0.055, 0.03),
      ],
      { start: true, end: true },
    );
    const cuff = (y: number, w: number, region: number = REGION.shoes): Cut => ({
      at: [x, y, z + 0.005],
      ...{ w, d: w * 1.16, side: X, front: Z, skin, region },
    });
    kit.loft([cuff(0.1, 0.052), cuff(0.19, 0.056, REGION.shoeTrim), cuff(0.215, 0.058)]);
    // The tongue, the holder and the steel.
    kit.box([x, 0.2, z + 0.062], [0.034, 0, 0], [0, 0.05, 0.012], [0, -0.002, 0.008], 27, skin);
    for (const [from, to] of [
      [-0.07, 0],
      [0.12, 0.21],
    ] as const)
      kit.box(
        [x, -0.018, z + (from + to) / 2],
        ...([
          [0.017, 0, 0],
          [0, 0.02, 0],
          [0, 0, (to - from) / 2],
        ] as [Point, Point, Point]),
        ...([REGION.shoeSole, skin] as const),
      );
    kit.box([x, -0.043, z + 0.07], [0.008, 0, 0], [0, 0.008, 0], [0, 0, 0.155], 28, skin);
    const edge = (along: number, y: number): Point[] => [
      [x, y, z + along],
      [x, -0.045, z + along],
    ];
    const low = -BLADE_M;
    const steel = [
      edge(-HEEL_M, -0.058),
      edge(-HEEL_M + 0.02, low),
      edge(TOE_M - 0.05, low),
      edge(TOE_M - 0.015, low + 0.008),
      edge(TOE_M, -0.05),
    ];
    for (const side of [-1, 1] as const)
      kit.sheet(
        steel.map(row => row.map(p => add(p, X, side * 0.0035))),
        () => [side, 0, 0],
        REGION.metal,
        skin,
      );
  }
}

/** A fist in a padded glove that closes round the shaft; its cuff covers the end of the sleeve. */
export function glove(kit: GearKit, joint: Joint, arm: number, size = 1): void {
  const wrist = joint(arm + 2);
  const { along, side, thumb } = limbAxes(joint(arm + 1), wrist);
  const hand = rigid(arm + 2);
  const cut = (at: number, w: number, d: number, region: number = REGION.gloves): Cut => ({
    at: add(wrist, along, at),
    ...{ w: w * size, d: d * size, side, front: thumb, square: 2.8, skin: hand, region },
  });
  kit.loft(
    [
      cut(-0.105, 0.08, 0.084),
      cut(-0.09, 0.08, 0.084, REGION.glovesTrim),
      cut(-0.072, 0.077, 0.081),
      cut(-0.03, 0.066, 0.072),
      cut(0.0, 0.056, 0.064),
      cut(0.035, 0.064, 0.078, REGION.glovesTrim),
      cut(0.055, 0.066, 0.082),
      cut(0.075, 0.064, 0.08, REGION.glovesTrim),
      cut(0.09, 0.062, 0.079),
      cut(0.125, 0.05, 0.07),
      cut(0.145, 0.03, 0.05),
    ],
    { start: true, end: true },
  );
}
