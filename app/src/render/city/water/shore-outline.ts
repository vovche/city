// The shore of a sheet of triangles. Pure.
/** Points this close are the same corner, m. */
const WELD_M = 0.02;

/** Edges that belong to one triangle only, with the side the water is not on. */
export function outlineOf(triangles: Float32Array): Float32Array {
  const corner = (o: number): string =>
    `${Math.round(triangles[o]! / WELD_M)},${Math.round(triangles[o + 2]! / WELD_M)}`;
  const edges = new Map<string, number[] | null>();
  for (let t = 0; t < triangles.length; t += 9)
    for (let k = 0; k < 3; k++) {
      const a = t + k * 3;
      const b = t + ((k + 1) % 3) * 3;
      const c = t + ((k + 2) % 3) * 3;
      const [p, q] = [corner(a), corner(b)];
      if (p === q) continue;
      const key = p < q ? `${p} ${q}` : `${q} ${p}`;
      if (edges.has(key)) {
        edges.set(key, null);
        continue;
      }
      const [ax, az, bx, bz] = [triangles[a]!, triangles[a + 2]!, triangles[b]!, triangles[b + 2]!];
      const length = Math.hypot(bx - ax, bz - az);
      let nx = (bz - az) / length;
      let nz = (ax - bx) / length;
      if ((triangles[c]! - ax) * nx + (triangles[c + 2]! - az) * nz > 0) {
        nx = -nx;
        nz = -nz;
      }
      edges.set(key, [ax, az, bx, bz, nx, nz]);
    }
  return Float32Array.from([...edges.values()].flatMap(edge => edge ?? []));
}
