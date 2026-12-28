// Tight convex collider parts for concave buildings: drive.json `buildingParts` rows
// `[buildingIndex, x0,z0,x1,z1,x2,z2,x3,z3]`. Triangles repeat their last corner.
export interface ConvexQuad {
  /** Corners in counter-clockwise (x,z) order: x0,z0,…,x3,z3. */
  corners: readonly number[];
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

const AREA_EPS = 1e-4;
const CROSS_EPS = 1e-9;
const DIST_EPS = 1e-6;

function cross(ax: number, az: number, bx: number, bz: number, cx: number, cz: number): number {
  return (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
}

export function insideQuad(quad: ConvexQuad, x: number, z: number): boolean {
  if (x < quad.minX || x > quad.maxX || z < quad.minZ || z > quad.maxZ) return false;
  const c = quad.corners;
  for (let i = 0; i < 8; i += 2) {
    const j = (i + 2) % 8;
    if (cross(c[i]!, c[i + 1]!, c[j]!, c[j + 1]!, x, z) < -DIST_EPS) return false;
  }
  return true;
}

function signedArea(corners: readonly number[]): number {
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    total += corners[2 * i]! * corners[2 * j + 1]! - corners[2 * j]! * corners[2 * i + 1]!;
  }
  return total / 2;
}

function isConvex(corners: readonly number[]): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = (2 * i) % 8;
    const b = (2 * ((i + 1) % 4)) % 8;
    const c = (2 * ((i + 2) % 4)) % 8;
    const value = cross(
      corners[a]!,
      corners[a + 1]!,
      corners[b]!,
      corners[b + 1]!,
      corners[c]!,
      corners[c + 1]!,
    );
    if (Math.abs(value) < CROSS_EPS) continue;
    const current = value > 0 ? 1 : -1;
    if (sign === 0) sign = current;
    else if (current !== sign) return false;
  }
  return sign !== 0;
}

/** First four corners of a building or car, independent of the source row. */
export function quadOfCorners(row: readonly number[]): ConvexQuad | null {
  if (row.length < 8) return null;
  return makeQuad(row.slice(0, 8));
}

/** Signed area of the first four corners. Zero also means the shape is invalid. */
export function validQuadArea(corners: readonly number[]): number {
  for (let i = 0; i < 8; i++) if (!Number.isFinite(corners[i])) return 0;
  const area = signedArea(corners);
  return Math.abs(area) >= AREA_EPS && isConvex(corners) ? area : 0;
}

function makeQuad(corners: number[]): ConvexQuad | null {
  const area = validQuadArea(corners);
  if (!area) return null;
  if (area < 0) {
    const reversed: number[] = [];
    for (let i = 3; i >= 0; i--) reversed.push(corners[2 * i]!, corners[2 * i + 1]!);
    corners.splice(0, 8, ...reversed);
  }
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < 4; i++) {
    const x = corners[2 * i]!;
    const z = corners[2 * i + 1]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { corners, minX, minZ, maxX, maxZ };
}

/** Groups valid convex parts by building index; malformed rows and parts are ignored. */
export function parseBuildingParts(rows: unknown): Map<number, ConvexQuad[]> {
  const byBuilding = new Map<number, ConvexQuad[]>();
  if (!Array.isArray(rows)) return byBuilding;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 9) continue;
    const index = row[0];
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0) continue;
    const quad = makeQuad(row.slice(1, 9));
    if (!quad) continue;
    const list = byBuilding.get(index);
    if (list) list.push(quad);
    else byBuilding.set(index, [quad]);
  }
  return byBuilding;
}

/**
 * Pushes a circle centred at (x, z) out of a convex quad by `radius`; writes the new
 * centre to `out` and returns true on a hit, false (leaving `out` untouched) otherwise.
 */
export function resolveQuad(
  quad: ConvexQuad,
  x: number,
  z: number,
  radius: number,
  out: { x: number; z: number },
): boolean {
  const c = quad.corners;
  let inside = true;
  let bestD2 = Infinity;
  let bestX = 0;
  let bestZ = 0;
  let bestNx = 0;
  let bestNz = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const ax = c[2 * i]!;
    const az = c[2 * i + 1]!;
    const bx = c[2 * j]!;
    const bz = c[2 * j + 1]!;
    const dx = bx - ax;
    const dz = bz - az;
    const edge = cross(ax, az, bx, bz, x, z);
    if (edge < -DIST_EPS) inside = false;
    const len2 = dx * dx + dz * dz;
    let px = ax;
    let pz = az;
    if (len2 > 1e-12) {
      const t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / len2, 0), 1);
      px = ax + dx * t;
      pz = az + dz * t;
    }
    const ex = x - px;
    const ez = z - pz;
    const d2 = ex * ex + ez * ez;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestX = px;
      bestZ = pz;
      const len = Math.sqrt(len2);
      if (len > 1e-12) {
        // Outward normal of a CCW edge (x,z): (dz, -dx) / length.
        bestNx = dz / len;
        bestNz = -dx / len;
      }
    }
  }
  if (bestD2 === Infinity) return false;
  const d = Math.sqrt(bestD2);
  if (inside) {
    if (d > DIST_EPS) {
      const nx = (bestX - x) / d;
      const nz = (bestZ - z) / d;
      out.x = bestX + nx * radius;
      out.z = bestZ + nz * radius;
    } else {
      out.x = bestX + bestNx * radius;
      out.z = bestZ + bestNz * radius;
    }
    return true;
  }
  if (d >= radius) return false;
  if (d > DIST_EPS) {
    out.x = bestX + ((x - bestX) / d) * radius;
    out.z = bestZ + ((z - bestZ) / d) * radius;
  } else {
    out.x = bestX + bestNx * radius;
    out.z = bestZ + bestNz * radius;
  }
  return true;
}
