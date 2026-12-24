// Finds the nearest triangle for every pixel; judge.py starts this file and talks to it through pipes.
// It is here because the same loops in numpy take a minute per picture.
//   first  : u32 levels, then per level u32 size and layers * size * size bytes of leaf alpha
//   request: u32 width, height, vertices, triangles; f64 screen x, y and 1 / distance per vertex;
//            f32 u, v and layer (-1: bark) per vertex; u32 corners; f32 mip level per triangle
//   answer : f32 depth, i32 triangle (-1: none), f32 x 3 weights per pixel
import { readSync, writeSync } from 'node:fs';

const ALPHA_TEST = 0.4 * 255;
const LAYERS = 6;

function read(bytes: number): ArrayBuffer | null {
  const out = new Uint8Array(bytes);
  let at = 0;
  while (at < bytes) {
    let got = 0;
    try {
      got = readSync(0, out, at, bytes - at, null);
    } catch (error) {
      const { code } = error as { code?: string };
      if (code === 'EAGAIN') continue;
      if (code !== 'EOF') throw error;
    }
    if (got === 0) return null;
    at += got;
  }
  return out.buffer;
}

function write(data: ArrayBufferView): void {
  const out = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  for (let at = 0; at < out.length;) at += writeSync(1, out, at, out.length - at);
}

const levels: { size: number; alpha: Uint8Array }[] = [];
const [count] = new Uint32Array(read(4)!);
for (let i = 0; i < count!; i++) {
  const [size] = new Uint32Array(read(4)!);
  levels.push({ size: size!, alpha: new Uint8Array(read(LAYERS * size! * size!)!) });
}

function alphaAt(level: number, layer: number, u: number, v: number): number {
  const { size, alpha } = levels[level]!;
  const x = u * size - 0.5;
  const y = v * size - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const from = layer * size * size;
  const left = (x0 + size) % size;
  const right = (x0 + 1 + size) % size;
  const top = from + ((y0 + size) % size) * size;
  const low = from + ((y0 + 1 + size) % size) * size;
  return (
    (alpha[top + left]! * (1 - fx) + alpha[top + right]! * fx) * (1 - fy) +
    (alpha[low + left]! * (1 - fx) + alpha[low + right]! * fx) * fy
  );
}

for (;;) {
  const head = read(16);
  if (!head) break;
  const [width, height, vertices, triangles] = new Uint32Array(head) as unknown as number[];
  const place = new Float64Array(read(vertices! * 24)!);
  const uv = new Float32Array(read(vertices! * 12)!);
  const corners = new Uint32Array(read(triangles! * 12)!);
  const mips = new Float32Array(read(triangles! * 4)!);
  const depth = new Float32Array(width! * height!).fill(-Infinity);
  const hit = new Int32Array(width! * height!).fill(-1);
  const weights = new Float32Array(width! * height! * 3);
  for (let t = 0; t < triangles!; t++) {
    const a = corners[t * 3]! * 3;
    const b = corners[t * 3 + 1]! * 3;
    const c = corners[t * 3 + 2]! * 3;
    const ax = place[a]!;
    const ay = place[a + 1]!;
    const bx = place[b]! - ax;
    const by = place[b + 1]! - ay;
    const cx = place[c]! - ax;
    const cy = place[c + 1]! - ay;
    const area = bx * cy - by * cx;
    if (Math.abs(area) < 1e-9) continue;
    const fromX = Math.max(Math.ceil(ax + Math.min(0, bx, cx) - 0.5), 0);
    const fromY = Math.max(Math.ceil(ay + Math.min(0, by, cy) - 0.5), 0);
    const toX = Math.min(Math.floor(ax + Math.max(0, bx, cx) - 0.5), width! - 1);
    const toY = Math.min(Math.floor(ay + Math.max(0, by, cy) - 0.5), height! - 1);
    const layer = uv[a + 2]!;
    const mip = Math.min(Math.max(Math.round(mips[t]!), 0), levels.length - 1);
    for (let y = fromY; y <= toY; y++)
      for (let x = fromX; x <= toX; x++) {
        const px = x + 0.5 - ax;
        const py = y + 0.5 - ay;
        let w1 = (px * cy - py * cx) / area;
        let w2 = (bx * py - by * px) / area;
        let w0 = 1 - w1 - w2;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        w0 *= place[a + 2]!;
        w1 *= place[b + 2]!;
        w2 *= place[c + 2]!;
        const z = w0 + w1 + w2;
        const at = y * width! + x;
        if (z <= depth[at]!) continue;
        w0 /= z;
        w1 /= z;
        w2 /= z;
        if (layer >= 0) {
          const u = uv[a]! * w0 + uv[b]! * w1 + uv[c]! * w2;
          const v = uv[a + 1]! * w0 + uv[b + 1]! * w1 + uv[c + 1]! * w2;
          if (alphaAt(mip, layer, u, v) < ALPHA_TEST) continue;
        }
        depth[at] = z;
        hit[at] = t;
        weights[at * 3] = w0;
        weights[at * 3 + 1] = w1;
        weights[at * 3 + 2] = w2;
      }
  }
  write(depth);
  write(hit);
  write(weights);
}
