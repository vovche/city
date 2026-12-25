// Draws crowd pieces to an image without a GPU, to look at the bake while modelling.
import type { Piece, Vec3 } from './mesh-kit';
import { normalize, sub } from './mesh-kit';

const COLORS: Vec3[] = [
  [236, 188, 152], // skin
  [70, 130, 200],
  [60, 66, 90],
  [240, 240, 240],
  [92, 58, 34], // hair
  [214, 60, 60],
  [240, 180, 60],
  [90, 160, 90],
  [150, 90, 160], // outer
  [90, 60, 40],
  [196, 96, 88], // lips
  [220, 120, 60],
  [245, 245, 245], // eye white
  [40, 28, 24],
  [170, 175, 180],
  [80, 150, 70],
  [245, 240, 225],
  [222, 190, 120],
];
const LIGHT = normalize([0.45, 0.8, 0.6]);

export interface View {
  piece: Piece;
  yaw: number;
  /** World point in the middle of the cell and the height it shows. */
  centre: Vec3;
  height: number;
}

/** A row of views; returns a binary PPM. */
export function render(views: View[], cell: number, columns: number): Buffer {
  const rows = Math.ceil(views.length / columns);
  const [width, height] = [cell * columns, cell * rows];
  const image = Buffer.alloc(width * height * 3, 150);
  const depth = new Float32Array(width * height).fill(-1e9);
  views.forEach((view, index) => {
    const ox = (index % columns) * cell;
    const oy = Math.floor(index / columns) * cell;
    const k = cell / view.height;
    const [c, s] = [Math.cos(view.yaw), Math.sin(view.yaw)];
    const turn = (p: Vec3): Vec3 => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
    const { vertices, triangles } = view.piece;
    const screen = vertices.map(v => {
      const [x, y, z] = turn(sub(v.p, view.centre));
      return [cell / 2 + x * k, cell / 2 - y * k, z] as Vec3;
    });
    const lit = vertices.map(v => {
      const n = turn(v.n);
      const l =
        0.45 +
        0.3 * (n[1] * 0.5 + 0.5) +
        0.45 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
      return l * v.shade;
    });
    const tones = vertices.map(({ region, tint = region, mix = 0 }) =>
      COLORS[region]!.map((c, k) => c + (COLORS[tint]![k]! - c) * mix),
    );
    for (let t = 0; t < triangles.length; t += 3) {
      const ids = [triangles[t]!, triangles[t + 1]!, triangles[t + 2]!];
      const [a, b, d] = ids.map(i => screen[i]!) as [Vec3, Vec3, Vec3];
      const area = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
      if (Math.abs(area) < 1e-9) continue;
      const back = area > 0;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0])));
      const x1 = Math.min(cell - 1, Math.ceil(Math.max(a[0], b[0], d[0])));
      const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1])));
      const y1 = Math.min(cell - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const [px, py] = [x + 0.5, y + 0.5];
          const w0 = ((b[0] - px) * (d[1] - py) - (b[1] - py) * (d[0] - px)) / area;
          const w1 = ((d[0] - px) * (a[1] - py) - (d[1] - py) * (a[0] - px)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * a[2] + w1 * b[2] + w2 * d[2];
          const at = (oy + y) * width + ox + x;
          if (z <= depth[at]!) continue;
          depth[at] = z;
          const light =
            (back ? 0.35 : 1) * (w0 * lit[ids[0]!]! + w1 * lit[ids[1]!]! + w2 * lit[ids[2]!]!);
          for (let ch = 0; ch < 3; ch++) {
            const at3 = (k: number): number => tones[ids[k]!]![ch]!;
            const color = w0 * at3(0) + w1 * at3(1) + w2 * at3(2);
            image[at * 3 + ch] = Math.min(255, color * light);
          }
        }
    }
  });
  return Buffer.concat([Buffer.from(`P6\n${width} ${height}\n255\n`), image]);
}
