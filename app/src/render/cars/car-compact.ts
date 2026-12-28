import type { CarGeometryData } from '../../traffic/car-wheels';

/** Drop unused vertices, retaining the order in which triangles first reference them. */
export function compactCarLevel(level: CarGeometryData): CarGeometryData {
  const { positions, normals, uvs, colours, wheels, indices } = level;
  // Entries are one-based so the initial zero means the vertex has not been seen.
  const place = new Uint32Array(positions.length / 3);
  const from = new Uint32Array(Math.min(indices.length, place.length));
  const renamed = new Uint32Array(indices.length);
  let count = 0;
  for (let i = 0; i < indices.length; i++) {
    const source = indices[i]!;
    if (source >= place.length) throw new RangeError('Car index outside vertex buffer');
    if (place[source] === 0) {
      from[count] = source;
      place[source] = ++count;
    }
    renamed[i] = place[source]! - 1;
  }

  const take = <T extends Float32Array | Uint8Array>(data: T, width: number): T => {
    const out = new (data.constructor as new (n: number) => T)(count * width);
    let at = 0;
    for (let v = 0; v < count; v++) {
      const start = from[v]! * width;
      for (let k = 0; k < width; k++) out[at++] = data[start + k]!;
    }
    return out;
  };
  return {
    positions: take(positions, 3),
    normals: take(normals, 3),
    uvs: uvs && take(uvs, 2),
    colours: take(colours, 4),
    wheels: wheels && take(wheels, 4),
    indices: renamed,
  };
}
