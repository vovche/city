export type UniformTransform = readonly [scale: number, x: number, y: number, z: number];

export interface PackedPair {
  positions: Int16Array;
  normals: Int8Array;
}

const SNORM16_MAX = 32767;
const SNORM8_MAX = 127;

export function copyPacked(
  packed: PackedPair,
  uniform: UniformTransform,
  offset: number,
  positions: Float32Array,
  normals: Float32Array,
  colors: Float32Array,
  tint: { r: number; g: number; b: number },
): void {
  const { positions: p, normals: n } = packed;
  const [scale, x, y, z] = uniform;
  const { r, g, b } = tint;
  // Match Babylon's intermediate Float32Array rounding before applying the world transform.
  for (let i = 0, at = offset * 3, c = offset * 4; i < p.length; i += 4, at += 3, c += 4) {
    positions[at] = Math.fround(Math.max(-1, p[i]! / SNORM16_MAX)) * scale + x;
    positions[at + 1] = Math.fround(Math.max(-1, p[i + 1]! / SNORM16_MAX)) * scale + y;
    positions[at + 2] = Math.fround(Math.max(-1, p[i + 2]! / SNORM16_MAX)) * scale + z;
    normals[at] = Math.fround(Math.max(-1, n[i]! / SNORM8_MAX)) * scale;
    normals[at + 1] = Math.fround(Math.max(-1, n[i + 1]! / SNORM8_MAX)) * scale;
    normals[at + 2] = Math.fround(Math.max(-1, n[i + 2]! / SNORM8_MAX)) * scale;
    colors[c] = r;
    colors[c + 1] = g;
    colors[c + 2] = b;
    colors[c + 3] = 1;
  }
}
