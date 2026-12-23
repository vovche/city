// Nearest named street lookup over drive.json's street polylines, shared by the drive minimap
// and the top-left place name. Grid buckets keep the query local without a vector road index.

export interface StreetLocator {
  nearest(x: number, z: number): string | null;
}

export interface StreetSource {
  streets?: [string, number[][]][];
  regionStreets?: [string, number[][]][];
}

interface Segment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  name: string;
}

const STREET_CELL = 120;
const STREET_NEAR = 28;
const STREET_KEEP = 45;

export function createStreetLocator(surface: StreetSource): StreetLocator {
  const segments: Segment[] = [];
  const buckets = new Map<string, number[]>();
  const bucketKey = (ix: number, iz: number): string => `${ix},${iz}`;
  for (const [name, points] of [...(surface.streets ?? []), ...(surface.regionStreets ?? [])]) {
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1] as [number, number];
      const [bx, bz] = points[i] as [number, number];
      if (Math.hypot(bx - ax, bz - az) < 0.5) continue;
      const index = segments.push({ ax, az, bx, bz, name }) - 1;
      const minX = Math.floor((Math.min(ax, bx) - STREET_KEEP) / STREET_CELL);
      const maxX = Math.floor((Math.max(ax, bx) + STREET_KEEP) / STREET_CELL);
      const minZ = Math.floor((Math.min(az, bz) - STREET_KEEP) / STREET_CELL);
      const maxZ = Math.floor((Math.max(az, bz) + STREET_KEEP) / STREET_CELL);
      for (let ix = minX; ix <= maxX; ix++) {
        for (let iz = minZ; iz <= maxZ; iz++) {
          const key = bucketKey(ix, iz);
          const bucket = buckets.get(key);
          if (bucket) bucket.push(index);
          else buckets.set(key, [index]);
        }
      }
    }
  }

  let streetName: string | null = null;
  return {
    nearest(x, z) {
      const ix = Math.floor(x / STREET_CELL);
      const iz = Math.floor(z / STREET_CELL);
      let best: { name: string; distance: number } | null = null;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = buckets.get(bucketKey(ix + dx, iz + dz));
          if (!bucket) continue;
          for (const index of bucket) {
            const s = segments[index]!;
            const ex = s.bx - s.ax;
            const ez = s.bz - s.az;
            const lengthSq = ex * ex + ez * ez;
            const t = Math.min(
              Math.max(((x - s.ax) * ex + (z - s.az) * ez) / Math.max(lengthSq, 1e-6), 0),
              1,
            );
            const distance = Math.hypot(x - (s.ax + ex * t), z - (s.az + ez * t));
            if (!best || distance < best.distance) best = { name: s.name, distance };
          }
        }
      }
      if (!best) return null;
      if (best.distance <= STREET_NEAR) return (streetName = best.name);
      if (streetName !== null && best.name === streetName && best.distance <= STREET_KEEP) {
        return streetName;
      }
      return null;
    },
  };
}
