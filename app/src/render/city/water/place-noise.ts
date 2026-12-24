// The same dice at the same place every time. Pure.

/** 0..1. */
export function hash(x: number, z: number, n: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(n | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Smooth noise 0..1 over cells of `size` metres. */
export function patchNoise(x: number, z: number, size: number, n: number): number {
  const [u, v] = [x / size, z / size];
  const [ix, iz] = [Math.floor(u), Math.floor(v)];
  const [fx, fz] = [u - ix, v - iz];
  const [sx, sz] = [fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)];
  return (
    (hash(ix, iz, n) * (1 - sx) + hash(ix + 1, iz, n) * sx) * (1 - sz) +
    (hash(ix, iz + 1, n) * (1 - sx) + hash(ix + 1, iz + 1, n) * sx) * sz
  );
}
