// Fixed fittings are baked once in the car worker, sharing the body's draw and damage transform.
import { partClassByte, type PartClass } from '../../traffic/car-parts';
import type { CarGeometryData } from '../../traffic/car-wheels';
import { addOptics } from './car-optics';
import { lightbarZ } from '../../police/lightbar';

export type Point = readonly [number, number, number];

export class Fittings {
  private positions: number[] = [];
  private normals: number[] = [];
  private colours: number[] = [];
  private indices: number[] = [];

  /** Supply outside-facing corners in mathematical order. WebGL takes the reverse winding. */
  face(part: PartClass, rgb: number, a: Point, b: Point, c: Point, d?: Point): void {
    const base = this.positions.length / 3;
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2];
    const x = c[0] - a[0],
      y = c[1] - a[1],
      z = c[2] - a[2];
    const nx = v * z - w * y,
      ny = w * x - u * z,
      nz = u * y - v * x;
    const length = Math.hypot(nx, ny, nz);
    for (const point of d ? [a, b, c, d] : [a, b, c]) {
      this.positions.push(...point);
      this.normals.push(nx / length, ny / length, nz / length);
      this.colours.push(rgb >> 16, (rgb >> 8) & 255, rgb & 255, partClassByte(part));
    }
    this.indices.push(base, base + 2, base + 1);
    if (d) this.indices.push(base, base + 3, base + 2);
  }

  box(
    part: PartClass,
    colour: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
  ): void {
    const p = (i: number, j: number, k: number): Point => [
      x + (i * width) / 2,
      y + (j * height) / 2,
      z + (k * depth) / 2,
    ];
    for (const s of [-1, 1]) {
      this.face(part, colour, p(-s, -1, s), p(s, -1, s), p(s, 1, s), p(-s, 1, s));
      this.face(part, colour, p(s, -1, s), p(s, -1, -s), p(s, 1, -s), p(s, 1, s));
      this.face(part, colour, p(-1, s, s), p(1, s, s), p(1, s, -s), p(-1, s, -s));
    }
  }

  attach(body: CarGeometryData): CarGeometryData {
    if (!this.indices.length) return body;
    const base = body.positions.length / 3;
    const positions = new Float32Array(body.positions.length + this.positions.length);
    const normals = new Float32Array(positions.length);
    const colours = new Uint8Array(body.colours.length + this.colours.length);
    const indices = new Uint32Array(body.indices.length + this.indices.length);
    const uvs = new Float32Array((positions.length / 3) * 2);
    positions.set(body.positions);
    positions.set(this.positions, body.positions.length);
    normals.set(body.normals);
    normals.set(this.normals, body.normals.length);
    colours.set(body.colours);
    colours.set(this.colours, body.colours.length);
    indices.set(body.indices);
    this.indices.forEach((v, i) => (indices[body.indices.length + i] = base + v));
    if (body.uvs) uvs.set(body.uvs);
    // Negative UVs tell the packer these faces have their own colour.
    uvs.fill(-1, base * 2);
    return { positions, normals, colours, indices, uvs, wheels: null };
  }
}

// The three grille blades follow the slope and crown of the nose, clear of the badge.
function grille(mesh: Fittings): void {
  for (const [y, z] of [
    [0.587, -2.306],
    [0.637, -2.285],
    [0.687, -2.26],
  ] as const) {
    const edge = (x: number, dy: number, depth: number): Point => [
      x,
      y + dy,
      z + 0.18 * x * x + 0.44 * dy - depth,
    ];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = side * (0.085 + i * 0.086);
        const a = Math.min(x, x + side * 0.086),
          b = Math.max(x, x + side * 0.086);
        mesh.face(
          'chrome',
          0xd6e0e9,
          edge(a, -0.006, 0.013),
          edge(a, 0.006, 0.013),
          edge(b, 0.006, 0.013),
          edge(b, -0.006, 0.013),
        );
        for (const s of [-1, 1]) {
          const m = s > 0 ? a : b,
            n = s > 0 ? b : a;
          mesh.face(
            'trim',
            s > 0 ? 0x81909b : 0x20232b,
            edge(m, s * 0.006, -0.005),
            edge(n, s * 0.006, -0.005),
            edge(n, s * 0.006, 0.013),
            edge(m, s * 0.006, 0.013),
          );
        }
      }
    }
  }
}

function patrolBar(mesh: Fittings, roof: number, z: number, close: boolean): void {
  mesh.box('trim', 0x252933, 0, roof + 0.036, z, 1.08, 0.026, 0.275);
  mesh.box('chrome', 0xe8ecf1, 0, roof + 0.082, z, 0.14, 0.067, 0.25);
  for (const s of [-1, 1]) {
    mesh.box('trim', 0x20242a, s * 0.37, roof - 0.017, z, 0.09, 0.09, 0.19);
    mesh.box('gloss', s < 0 ? 0xbd0921 : 0x044fbc, s * 0.3, roof + 0.081, z, 0.46, 0.064, 0.244);
    if (!close) continue;
    for (const face of [-1, 1])
      for (let i = 0; i < 5; i++)
        mesh.box(
          'gloss',
          s < 0 ? 0xff4340 : 0x49aaff,
          s * (0.12 + i * 0.09),
          roof + 0.081,
          z + face * 0.123,
          0.071,
          0.034,
          0.006,
        );
  }
  if (close) mesh.box('chrome', 0x999fa9, 0, roof + 0.117, z, 1.06, 0.009, 0.25);
}

/** Body only, before adding the spinning wheels. Dimensions are in metres. */
export function fitBody(
  body: CarGeometryData,
  id: string,
  height: number,
  level: number,
): CarGeometryData {
  const patrol = id === 'police-duster' || id === 'police-corolla';
  if (level > 0 && !patrol) return body;
  const mesh = new Fittings();
  if (level === 0) {
    addOptics(mesh, body, id);
    if (id === 'jetta') grille(mesh);
  }
  if (patrol) patrolBar(mesh, height, lightbarZ(id), level === 0);
  return mesh.attach(body);
}
