// Hero wheel: a lathed tyre with shoulders and tread grooves, a 10-spoke dished alloy with a
// polished lip, lug nuts and centre cap, and a brake disc behind the spokes. Built around the
// origin with the axle along x and the outer face towards +x; the caliper is static (body mesh).
import { HeroBuilder, faceNormal, type V3 } from './hero-builder';
import { Slot } from './hero-slots';

const AROUND = 56;
const SPOKES = 10;
const SPOKE_STEPS = 5;
const LUGS = 5;

export interface WheelSize {
  radius: number;
  width: number;
}

/** Lathe around the x axis: profile (x, r) walked so that the surface faces away from the axle. */
export function lathe(
  builder: HeroBuilder,
  slot: Slot,
  profile: readonly (readonly [number, number])[],
  segments = AROUND,
  centre: V3 = [0, 0, 0],
): void {
  const points: V3[][] = profile.map(([x, r]) => {
    const row: V3[] = [];
    for (let i = 0; i < segments; i++) {
      const phi = (-2 * Math.PI * i) / segments;
      row.push([centre[0] + x, centre[1] + r * Math.cos(phi), centre[2] + r * Math.sin(phi)]);
    }
    return row;
  });
  builder.grid(slot, points, true);
}

/** Rim radius (alloy outer lip) of a wheel. */
export function rimRadius(size: WheelSize): number {
  return size.radius * 0.71;
}

export function buildWheel(size: WheelSize): HeroBuilder {
  const builder = new HeroBuilder();
  const R = size.radius;
  const hw = size.width / 2;
  const rr = rimRadius(size);
  const groove = (x: number): [number, number][] => [
    [x - 0.006, R],
    [x - 0.005, R - 0.008],
    [x + 0.005, R - 0.008],
    [x + 0.006, R],
  ];
  lathe(builder, Slot.tyre, [
    [-hw + 0.012, rr + 0.004],
    [-hw, rr + 0.03],
    [-hw - 0.004, R - 0.045],
    [-hw + 0.006, R - 0.012],
    [-hw + 0.028, R],
    ...groove(-0.045),
    ...groove(0),
    ...groove(0.045),
    [hw - 0.028, R],
    [hw - 0.006, R - 0.012],
    [hw + 0.004, R - 0.045],
    [hw, rr + 0.03],
    [hw - 0.012, rr + 0.004],
  ]);
  const face = hw - 0.022;
  // Polished lip, then the dark barrel seen between the spokes (faces the axle: reversed walk).
  lathe(builder, Slot.chrome, [
    [face - 0.012, rr + 0.004],
    [face + 0.004, rr + 0.002],
    [face + 0.008, rr - 0.012],
    [face - 0.004, rr - 0.022],
  ]);
  lathe(builder, Slot.plastic, [
    [face - 0.004, rr - 0.022],
    [-hw + 0.02, rr - 0.03],
  ]);
  // Brake disc with a hat, facing outwards.
  const discX = face - 0.085;
  lathe(builder, Slot.disc, [
    [discX, rr - 0.035],
    [discX + 0.002, rr - 0.04],
    [discX + 0.002, 0.085],
    [discX + 0.03, 0.075],
    [discX + 0.03, 0.0],
  ]);
  addSpokes(builder, face, rr);
  // Hub face, centre cap and lug nuts.
  lathe(builder, Slot.rim, [
    [face - 0.03, 0.075],
    [face - 0.004, 0.068],
    [face + 0.002, 0.05],
    [face + 0.002, 0.034],
  ]);
  lathe(builder, Slot.gloss, [
    [face + 0.002, 0.034],
    [face + 0.01, 0.03],
    [face + 0.012, 0.0],
  ]);
  for (let i = 0; i < LUGS; i++) {
    const phi = (2 * Math.PI * (i + 0.5)) / LUGS;
    const c: V3 = [0, 0.044 * Math.cos(phi), 0.044 * Math.sin(phi)];
    lathe(
      builder,
      Slot.chrome,
      [
        [face, 0.009],
        [face + 0.01, 0.009],
        [face + 0.012, 0.004],
        [face + 0.012, 0],
      ],
      6,
      c,
    );
  }
  return builder;
}

/** Twin spokes: tapered bars from the hub out to the lip, dished back towards the hub. */
function addSpokes(builder: HeroBuilder, face: number, rr: number): void {
  const r0 = 0.06;
  const r1 = rr - 0.016;
  const depth = 0.03;
  for (let s = 0; s < SPOKES; s++) {
    // Pairs: spokes 2k and 2k+1 lean towards each other near the hub.
    const pair = Math.floor(s / 2);
    const lean = s % 2 === 0 ? -1 : 1;
    const centre = (2 * Math.PI * pair) / (SPOKES / 2);
    const ring: { front: V3[]; back: V3[]; phi: number }[] = [];
    for (let i = 0; i <= SPOKE_STEPS; i++) {
      const t = i / SPOKE_STEPS;
      const r = r0 + (r1 - r0) * t;
      const spread = 0.1 + 0.16 * t; // angular offset of the twin from the pair centre, rad
      const halfW = (0.017 - 0.006 * t) / r; // half width as an angle
      const phi = centre + lean * spread;
      // Dish: the spoke face rises from the hub towards the lip.
      const x = face - 0.018 * (1 - t) * (1 - t) - 0.004;
      const at = (angle: number, xx: number): V3 => [xx, r * Math.cos(angle), r * Math.sin(angle)];
      ring.push({
        front: [at(phi - halfW, x), at(phi + halfW, x)],
        back: [at(phi - halfW * 0.8, x - depth), at(phi + halfW * 0.8, x - depth)],
        phi,
      });
    }
    for (let i = 0; i < SPOKE_STEPS; i++) {
      const a = ring[i]!;
      const b = ring[i + 1]!;
      quadOut(builder, Slot.rim, a.front[0]!, b.front[0]!, b.front[1]!, a.front[1]!, [1, 0, 0]);
      const phi = (a.phi + b.phi) / 2;
      const low: V3 = [0, Math.sin(phi), -Math.cos(phi)];
      const high: V3 = [0, -Math.sin(phi), Math.cos(phi)];
      quadOut(builder, Slot.rim, a.back[0]!, b.back[0]!, b.front[0]!, a.front[0]!, low);
      quadOut(builder, Slot.rim, a.front[1]!, b.front[1]!, b.back[1]!, a.back[1]!, high);
    }
  }
}

/** Quad wound so that its normal agrees with `hint`. */
function quadOut(builder: HeroBuilder, slot: Slot, a: V3, b: V3, c: V3, d: V3, hint: V3): void {
  const n = faceNormal(a, b, c);
  if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) builder.quad(slot, d, c, b, a);
  else builder.quad(slot, a, b, c, d);
}

/**
 * Brake caliper hugging the disc at the rear-top, in body space: wheel centre (x, y, z) with the
 * outer face towards `side` (±1).
 */
export function addCaliper(builder: HeroBuilder, size: WheelSize, centre: V3, side: number): void {
  const rr = rimRadius(size);
  const r0 = rr - 0.09;
  const r1 = rr - 0.04;
  const x0 = size.width / 2 - 0.115;
  const x1 = size.width / 2 - 0.07;
  const steps = 5;
  const from = Math.PI * 0.18;
  const to = Math.PI * 0.48;
  const p = (x: number, r: number, phi: number): V3 => [
    centre[0] + side * x,
    centre[1] + r * Math.sin(phi),
    centre[2] + r * Math.cos(phi),
  ];
  for (let i = 0; i < steps; i++) {
    const f0 = from + ((to - from) * i) / steps;
    const f1 = from + ((to - from) * (i + 1)) / steps;
    const outer: V3 = [side, 0, 0];
    quadOut(
      builder,
      Slot.caliper,
      p(x1, r0, f0),
      p(x1, r0, f1),
      p(x1, r1, f1),
      p(x1, r1, f0),
      outer,
    );
    const radial: V3 = [0, Math.sin((f0 + f1) / 2), Math.cos((f0 + f1) / 2)];
    quadOut(
      builder,
      Slot.caliper,
      p(x0, r1, f0),
      p(x1, r1, f0),
      p(x1, r1, f1),
      p(x0, r1, f1),
      radial,
    );
    const inward: V3 = [0, -radial[1], -radial[2]];
    quadOut(
      builder,
      Slot.caliper,
      p(x0, r0, f0),
      p(x1, r0, f0),
      p(x1, r0, f1),
      p(x0, r0, f1),
      inward,
    );
  }
  for (const [f, sign] of [
    [from, -1],
    [to, 1],
  ] as const) {
    const tangent: V3 = [0, sign * Math.cos(f), -sign * Math.sin(f)];
    quadOut(builder, Slot.caliper, p(x0, r0, f), p(x1, r0, f), p(x1, r1, f), p(x0, r1, f), tangent);
  }
}
