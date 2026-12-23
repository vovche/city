// Solid add-on parts of a hero car (both sides): door mirrors, exhaust tips, a front splitter
// blade, a trunk lip spoiler and the inner walls of the wheel arches.
import { HeroBuilder, faceNormal, type V3 } from './hero-builder';
import { emitMirrored } from './hero-body';
import { Slot } from './hero-slots';
import { KEY, type HeroSurface } from './hero-surface';

const AROUND = 20;

/** Surface of revolution around an axis through `centre`; profile (axial, radius), outward. */
function revolve(
  builder: HeroBuilder,
  slot: Slot,
  profile: readonly (readonly [number, number])[],
  centre: V3,
  axis: 'x' | 'z',
  segments = AROUND,
): void {
  const points = profile.map(([t, r]) => {
    const row: V3[] = [];
    for (let i = 0; i < segments; i++) {
      const phi = (-2 * Math.PI * i) / segments;
      const u = r * Math.cos(phi);
      const v = r * Math.sin(phi);
      row.push(
        axis === 'x'
          ? [centre[0] + t, centre[1] + u, centre[2] + v]
          : [centre[0] + u, centre[1] + v, centre[2] + t],
      );
    }
    return row;
  });
  builder.grid(slot, points, true);
}

const mirrorX = (p: V3): V3 => [-p[0], p[1], p[2]];

const spow = (v: number, p: number): number => Math.sign(v) * Math.abs(v) ** p;
/** Roundness of the mirror pod (superellipsoid exponent; 1 = ellipsoid, lower = boxier). */
const MIRROR_ROUNDNESS = 0.6;

/** Superellipsoid pod squashed flat behind `backZ` (the mirror face), outward normals. */
function mirrorShell(builder: HeroBuilder, c: V3, r: V3, backZ: number): void {
  const rows = 10;
  const cols = 16;
  const grid: V3[][] = [];
  for (let i = 0; i <= rows; i++) {
    const theta = -Math.PI / 2 + (Math.PI * i) / rows;
    const row: V3[] = [];
    for (let j = 0; j < cols; j++) {
      const phi = (-2 * Math.PI * j) / cols;
      const q = MIRROR_ROUNDNESS;
      const ct = spow(Math.cos(theta), q);
      const x = c[0] + r[0] * ct * spow(Math.cos(phi), q);
      const z = Math.min(c[2] + r[2] * ct * spow(Math.sin(phi), q), backZ);
      row.push([x, c[1] + r[1] * spow(Math.sin(theta), q), z]);
    }
    grid.push(row);
  }
  for (const side of [1, -1]) {
    const pts = side > 0 ? grid : grid.map(row => row.map(mirrorX));
    // Latitude rows × longitude columns face inwards on the right side, hence the flip.
    builder.grid(Slot.paint, pts, true, side > 0);
  }
}

/** Box from min to max corner (axis aligned), both sides of the car. */
function box(builder: HeroBuilder, slot: Slot, lo: V3, hi: V3): void {
  for (const side of [1, -1]) {
    const p = (x: number, y: number, z: number): V3 => (side > 0 ? [x, y, z] : [-x, y, z]);
    const faces: V3[][] = [
      [
        p(hi[0], lo[1], lo[2]),
        p(hi[0], hi[1], lo[2]),
        p(hi[0], hi[1], hi[2]),
        p(hi[0], lo[1], hi[2]),
      ],
      [
        p(lo[0], lo[1], lo[2]),
        p(lo[0], lo[1], hi[2]),
        p(lo[0], hi[1], hi[2]),
        p(lo[0], hi[1], lo[2]),
      ],
      [
        p(lo[0], hi[1], lo[2]),
        p(lo[0], hi[1], hi[2]),
        p(hi[0], hi[1], hi[2]),
        p(hi[0], hi[1], lo[2]),
      ],
      [
        p(lo[0], lo[1], lo[2]),
        p(hi[0], lo[1], lo[2]),
        p(hi[0], lo[1], hi[2]),
        p(lo[0], lo[1], hi[2]),
      ],
      [
        p(lo[0], lo[1], hi[2]),
        p(hi[0], lo[1], hi[2]),
        p(hi[0], hi[1], hi[2]),
        p(lo[0], hi[1], hi[2]),
      ],
      [
        p(lo[0], lo[1], lo[2]),
        p(lo[0], hi[1], lo[2]),
        p(hi[0], hi[1], lo[2]),
        p(hi[0], lo[1], lo[2]),
      ],
    ];
    const centre: V3 = p((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    for (const [a, b, c, d] of faces as [V3, V3, V3, V3][]) {
      const n = faceNormal(a, b, c);
      const out = (a[0] - centre[0]) * n[0] + (a[1] - centre[1]) * n[1] + (a[2] - centre[2]) * n[2];
      if (out >= 0) builder.quad(slot, a, b, c, d);
      else builder.quad(slot, d, c, b, a);
    }
  }
}

/** Horizontal outward direction of the shell at (a, b): up × tangent along a. */
function outward(surface: HeroSurface, a: number, b: number): V3 {
  const p0 = surface.point(Math.max(a - 0.004, 0), b);
  const p1 = surface.point(Math.min(a + 0.004, 3), b);
  const tx = p1[0] - p0[0];
  const tz = p1[2] - p0[2];
  const len = Math.hypot(tx, tz) || 1;
  return [tz / len, 0, -tx / len];
}

/** A strip profile swept along the shell line b over [a0, a1]; profile(p, out, t ∈ 0…1). */
function sweep(
  builder: HeroBuilder,
  surface: HeroSurface,
  slot: Slot,
  a0: number,
  a1: number,
  b: number,
  profile: (p: V3, out: V3, t: number) => V3[],
  steps = 24,
): void {
  const rows: V3[][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    rows.push(profile(surface.point(a, b), outward(surface, a, b), i / steps));
  }
  // Each profile edge is its own flat-ish strip, so corners stay crisp.
  for (let c = 0; c < rows[0]!.length - 1; c++) {
    emitMirrored(
      builder,
      rows.map(row => [row[c]!, row[c + 1]!]),
      () => slot,
    );
  }
}

export function addHeroParts(builder: HeroBuilder, surface: HeroSurface): void {
  const { spec } = surface;
  // Door mirrors on the front doors, at the base of the A pillar.
  const zM = spec.cowlZ + 0.2;
  const belt = surface.point(surface.aOfZ(zM), KEY.belt);
  const c: V3 = [belt[0] + 0.11, belt[1] + 0.075, zM + 0.03];
  const r: V3 = [0.1, 0.05, 0.065];
  const backZ = c[2] + r[2] * 0.35;
  mirrorShell(builder, c, r, backZ);
  for (const side of [1, -1]) {
    const pts: V3[] = [];
    for (let i = 0; i < 14; i++) {
      const phi = (2 * Math.PI * i) / 14;
      pts.push([
        c[0] + 0.088 * spow(Math.cos(phi), 0.7),
        c[1] + 0.042 * spow(Math.sin(phi), 0.7),
        backZ + 0.002,
      ]);
    }
    const centre: V3 = [c[0], c[1], backZ + 0.002];
    const n: V3 = [0, 0, 1];
    for (let i = 0; i < pts.length; i++) {
      const p = side > 0 ? pts : pts.map(mirrorX);
      const cc = side > 0 ? centre : mirrorX(centre);
      const i0 = builder.vertex(Slot.chrome, cc, n);
      const i1 = builder.vertex(Slot.chrome, p[i]!, n);
      const i2 = builder.vertex(Slot.chrome, p[(i + 1) % p.length]!, n);
      if (side > 0) builder.tri(Slot.chrome, i0, i1, i2);
      else builder.tri(Slot.chrome, i0, i2, i1);
    }
  }
  box(
    builder,
    Slot.gloss,
    [belt[0] - 0.02, belt[1] + 0.025, zM - 0.005],
    [c[0] - 0.05, belt[1] + 0.05, zM + 0.04],
  );

  // Twin exhaust tips each side, in the diffuser.
  const tipZ = spec.tailZ - spec.tailRake[KEY.sill]! * 0.5;
  for (const side of [1, -1]) {
    for (const x of [0.42, 0.56]) {
      const centre: V3 = [side * x, 0.25, tipZ];
      revolve(
        builder,
        Slot.chrome,
        [
          [-0.12, 0.04],
          [0.02, 0.04],
          [0.03, 0.036],
          [0.024, 0.031],
        ],
        centre,
        'z',
      );
      revolve(
        builder,
        Slot.well,
        [
          [0.024, 0.031],
          [-0.03, 0.03],
          [-0.03, 0.0],
        ],
        centre,
        'z',
      );
    }
  }

  // Front splitter blade along the bottom of the bumper.
  const splitEnd = surface.aOfZ(spec.archZ[0] - spec.archRadius - 0.03);
  sweep(builder, surface, Slot.gloss, 0, splitEnd, KEY.sill, (p, o) => {
    const y = p[1] + 0.004;
    const at = (d: number, dy: number): V3 => [p[0] + o[0] * d, y + dy, p[2] + o[2] * d];
    return [
      at(-0.03, 0.012),
      at(0.035, 0.012),
      at(0.045, 0.0),
      at(0.035, -0.008),
      at(-0.03, -0.008),
    ];
  });

  // Trunk lip spoiler (sedan) / roof-edge spoiler (hatch, van) along the rear top edge.
  if (spec.spoiler > 0) {
    const b = spec.hatch ? KEY.roof + 0.4 : KEY.shoulder;
    const a0 = 3 - surface.aOfCorner(spec.hatch ? 0.75 : 0.9);
    sweep(builder, surface, Slot.gloss, a0, 3, b, (p, o, t) => {
      // The lip fades out towards the corner (t = 0) so it never sticks out sideways.
      const a = Math.min(t / 0.3, 1) ** 0.5;
      const at = (d: number, dy: number): V3 => [p[0] + o[0] * d, p[1] + dy, p[2] + o[2] * d];
      return [
        at(-0.12 * a, 0.003),
        at(0.0, spec.spoiler * a),
        at(0.028 * a, spec.spoiler * a + 0.004 * a),
        at(0.015 * a, -0.006 * a),
      ];
    });
  }

  // Inner arch walls: hide the tunnel across the car behind each wheel.
  for (const zA of spec.archZ) {
    const x = spec.trackHalf - spec.tyreWidth / 2 - 0.05;
    const R = spec.archRadius + 0.01;
    const cy = spec.wheelRadius;
    for (const side of [1, -1]) {
      const n: V3 = [side, 0, 0];
      const at = (y: number, z: number): V3 => [side * x, y, z];
      const hub = builder.vertex(Slot.well, at(cy, zA), n);
      const rim: number[] = [];
      for (let i = 0; i <= 12; i++) {
        const phi = (Math.PI * i) / 12;
        rim.push(builder.vertex(Slot.well, at(cy + R * Math.sin(phi), zA + R * Math.cos(phi)), n));
      }
      for (let i = 0; i < 12; i++) {
        if (side > 0) builder.tri(Slot.well, hub, rim[i + 1]!, rim[i]!);
        else builder.tri(Slot.well, hub, rim[i]!, rim[i + 1]!);
      }
      const lo = 0.12;
      const quad: V3[] = [at(lo, zA - R), at(lo, zA + R), at(cy, zA + R), at(cy, zA - R)];
      if (side > 0) builder.quad(Slot.well, quad[0]!, quad[3]!, quad[2]!, quad[1]!);
      else builder.quad(Slot.well, quad[0]!, quad[1]!, quad[2]!, quad[3]!);
    }
  }
}
