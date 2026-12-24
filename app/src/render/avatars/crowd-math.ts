// Quaternions and vectors in flat arrays, for posing many figures without allocations.
// Quaternions are x, y, z, w; `mul(a, b)` turns by b first, then by a.
export type Floats = Float32Array | Float64Array | number[];

export function mulQuat(
  a: Floats,
  ai: number,
  b: Floats,
  bi: number,
  out: Floats,
  oi: number,
): void {
  const ax = a[ai]!,
    ay = a[ai + 1]!,
    az = a[ai + 2]!,
    aw = a[ai + 3]!;
  const bx = b[bi]!,
    by = b[bi + 1]!,
    bz = b[bi + 2]!,
    bw = b[bi + 3]!;
  out[oi] = aw * bx + ax * bw + ay * bz - az * by;
  out[oi + 1] = aw * by - ax * bz + ay * bw + az * bx;
  out[oi + 2] = aw * bz + ax * by - ay * bx + az * bw;
  out[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

/** out = a · conjugate(b). */
export function mulConjugate(
  a: Floats,
  ai: number,
  b: Floats,
  bi: number,
  out: Floats,
  oi: number,
): void {
  const ax = a[ai]!,
    ay = a[ai + 1]!,
    az = a[ai + 2]!,
    aw = a[ai + 3]!;
  const bx = -b[bi]!,
    by = -b[bi + 1]!,
    bz = -b[bi + 2]!,
    bw = b[bi + 3]!;
  out[oi] = aw * bx + ax * bw + ay * bz - az * by;
  out[oi + 1] = aw * by - ax * bz + ay * bw + az * bx;
  out[oi + 2] = aw * bz + ax * by - ay * bx + az * bw;
  out[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

/** out = q applied to (x, y, z). */
export function rotate(
  q: Floats,
  qi: number,
  x: number,
  y: number,
  z: number,
  out: Floats,
  oi: number,
): void {
  const qx = q[qi]!,
    qy = q[qi + 1]!,
    qz = q[qi + 2]!,
    qw = q[qi + 3]!;
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  out[oi] = x + qw * tx + qy * tz - qz * ty;
  out[oi + 1] = y + qw * ty + qz * tx - qx * tz;
  out[oi + 2] = z + qw * tz + qx * ty - qy * tx;
}

export function setAxisAngle(
  x: number,
  y: number,
  z: number,
  angle: number,
  out: Floats,
  oi: number,
): void {
  const s = Math.sin(angle / 2);
  out[oi] = x * s;
  out[oi + 1] = y * s;
  out[oi + 2] = z * s;
  out[oi + 3] = Math.cos(angle / 2);
}

/** out = the shortest turn that brings unit vector `from` to unit vector `to`. */
export function setTurnBetween(
  fx: number,
  fy: number,
  fz: number,
  tx: number,
  ty: number,
  tz: number,
  out: Floats,
  oi: number,
): void {
  const w = 1 + fx * tx + fy * ty + fz * tz;
  if (w < 1e-4) {
    // Opposite: half a turn about any axis across `from`.
    const side = Math.abs(fx) < 0.7;
    const [x, y, z] = side ? [0, fz, -fy] : [fz, 0, -fx];
    const k = 1 / Math.hypot(x, y, z);
    setAxisAngle(x * k, y * k, z * k, Math.PI, out, oi);
    return;
  }
  const x = fy * tz - fz * ty;
  const y = fz * tx - fx * tz;
  const z = fx * ty - fy * tx;
  const k = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  out[oi] = x * k;
  out[oi + 1] = y * k;
  out[oi + 2] = z * k;
  out[oi + 3] = w * k;
}
