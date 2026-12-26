// Triangles of a car modelled in code: every triangle is turned to face a hint direction, so the
// shapes need no care about winding.
import type { PartClass } from '../../../src/traffic/car-parts';
import type { ModelTriangle } from '../mesh';
import type { Rgb } from '../recipes';
import { cross, sub, type Vec3 } from '../soup';

export interface Look {
  part: PartClass;
  colour: Rgb;
  pictured?: boolean;
}

const rgb = (part: PartClass, r: number, g: number, b: number): Look => ({
  part,
  colour: [r, g, b],
});

/** Painted sheet: lacquer whose colour and lines come from the picture of the car. */
export const BODY: Look = { part: 'gloss', colour: [1, 1, 1], pictured: true };
/** Lacquer of a fixed colour. */
export const lacquer = (r: number, g: number, b: number): Look => rgb('gloss', r, g, b);
export const BLACK = rgb('trim', 0.055, 0.057, 0.06);
export const PLASTIC = rgb('trim', 0.14, 0.145, 0.15);
export const GLASS = rgb('glass', 0.055, 0.057, 0.06);
/** Dark film on side windows: still a mirror, nothing to be seen inside. */
export const TINT = rgb('gloss', 0.045, 0.06, 0.075);
export const CHROME = rgb('chrome', 0.66, 0.68, 0.7);
export const HEADLAMP = rgb('frontLamp', 0.86, 0.9, 0.92);
export const TAILLAMP = rgb('rearLamp', 0.72, 0.05, 0.04);
export const AMBER = rgb('frontLamp', 0.92, 0.42, 0.05);

/** Material of the triangles that show the picture of the car. */
export const PICTURED = 'pictured';

export class Soup {
  readonly triangles: ModelTriangle[] = [];

  tri(points: [Vec3, Vec3, Vec3], outward: Vec3, { part, colour, pictured }: Look): void {
    const [a, b, c] = points;
    const n = cross(sub(b, a), sub(c, a));
    if (Math.hypot(...n) < 1e-7) return;
    const facing = n[0] * outward[0] + n[1] * outward[1] + n[2] * outward[2];
    const order = facing >= 0 ? [a, b, c] : [a, c, b];
    this.triangles.push({
      corners: order.map(p => ({
        p: [...p],
        n: [0, 1, 0],
        uv: [0, 0],
      })) as ModelTriangle['corners'],
      material: pictured ? PICTURED : '',
      image: -1,
      part,
      colour,
    });
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, outward: Vec3, look: Look): void {
    this.tri([a, b, c], outward, look);
    this.tri([a, c, d], outward, look);
  }

  /** An axis-parallel box. */
  box([x, y, z]: Vec3, [w, h, d]: Vec3, look: Look): void {
    const at = (i: number, j: number, k: number): Vec3 => [
      x + (i * w) / 2,
      y + (j * h) / 2,
      z + (k * d) / 2,
    ];
    for (const s of [-1, 1]) {
      this.quad(at(s, -1, -1), at(s, 1, -1), at(s, 1, 1), at(s, -1, 1), [s, 0, 0], look);
      this.quad(at(-1, s, -1), at(1, s, -1), at(1, s, 1), at(-1, s, 1), [0, s, 0], look);
      this.quad(at(-1, -1, s), at(1, -1, s), at(1, 1, s), at(-1, 1, s), [0, 0, s], look);
    }
  }

  /** A short drum along z with a domed face towards `towards`: round lamps and the spare wheel. */
  drum(
    [x, y, z]: Vec3,
    radius: number,
    depth: number,
    towards: 1 | -1,
    side: Look,
    face: Look,
    around = 16,
    dome = 0.2,
  ): void {
    const ring = (i: number, r: number, along: number): Vec3 => {
      const angle = (i / around) * Math.PI * 2;
      return [x + Math.cos(angle) * r, y + Math.sin(angle) * r, z + along * towards];
    };
    for (let i = 0; i < around; i++) {
      const mid = ((i + 0.5) / around) * Math.PI * 2;
      const out: Vec3 = [Math.cos(mid), Math.sin(mid), 0];
      const half = depth / 2;
      this.quad(
        ring(i, radius, -half),
        ring(i + 1, radius, -half),
        ring(i + 1, radius, half),
        ring(i, radius, half),
        out,
        side,
      );
      this.tri(
        [
          ring(i, radius, half),
          ring(i + 1, radius, half),
          [x, y, z + (half + radius * dome) * towards],
        ],
        [0, 0, towards],
        face,
      );
    }
  }
}
