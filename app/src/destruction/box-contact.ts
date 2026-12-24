// Contact of two oriented boxes on the ground plane: where they touch and which way they part.
// Separating axes over the four edge normals; no allocation, no Babylon.
import type { GroundBox } from '../drive/city-collision';

/** Below this closing speed an axis says nothing about how the boxes met, m/s. */
const MIN_CLOSING_MPS = 0.1;

export interface BoxContact {
  /** Unit direction that pushes the first box out of the second. */
  nx: number;
  nz: number;
  /** Overlap along the normal, m. */
  depth: number;
  /** Middle of the overlap in the world. */
  x: number;
  z: number;
}

export const createContact = (): BoxContact => ({ nx: 1, nz: 0, depth: 0, x: 0, z: 0 });

/** Half of the shadow a box throws on a unit axis. */
const reach = (box: GroundBox, ax: number, az: number): number =>
  box.hu * Math.abs(box.ux * ax + box.uz * az) + box.hv * Math.abs(box.vx * ax + box.vz * az);

const contains = (box: GroundBox, x: number, z: number): boolean => {
  const dx = x - box.cx;
  const dz = z - box.cz;
  return (
    Math.abs(dx * box.ux + dz * box.uz) <= box.hu + 1e-6 &&
    Math.abs(dx * box.vx + dz * box.vz) <= box.hv + 1e-6
  );
};

const middle = { x: 0, z: 0, count: 0 };
function addCornersInside(of: GroundBox, inside: GroundBox): void {
  for (let i = 0; i < 4; i++) {
    const u = i & 1 ? of.hu : -of.hu;
    const v = i & 2 ? of.hv : -of.hv;
    const x = of.cx + of.ux * u + of.vx * v;
    const z = of.cz + of.uz * u + of.vz * v;
    if (!contains(inside, x, z)) continue;
    middle.x += x;
    middle.z += z;
    middle.count++;
  }
}

/** Nearest point of `box` to the centre of `other`: used when no corner lies inside. */
function addNearest(box: GroundBox, other: GroundBox): void {
  const dx = other.cx - box.cx;
  const dz = other.cz - box.cz;
  const u = Math.min(Math.max(dx * box.ux + dz * box.uz, -box.hu), box.hu);
  const v = Math.min(Math.max(dx * box.vx + dz * box.vz, -box.hv), box.hv);
  middle.x += box.cx + box.ux * u + box.vx * v;
  middle.z += box.cz + box.uz * u + box.vz * v;
  middle.count++;
}

/**
 * Writes the contact of `a` with `b` to `out`; false when they do not overlap. (vx, vz) is the
 * velocity of `a` seen from `b`: the axis that closed last is the face that was hit, so a pole
 * under the corner of the bumper counts as a frontal hit even when it is nearer to the side.
 */
export function boxContact(
  a: GroundBox,
  b: GroundBox,
  vx: number,
  vz: number,
  out: BoxContact,
): boolean {
  const dx = a.cx - b.cx;
  const dz = a.cz - b.cz;
  let soonest = Infinity;
  let shallowest = Infinity;
  let sx = 1;
  let sz = 0;
  for (let axis = 0; axis < 4; axis++) {
    const box = axis < 2 ? a : b;
    let ax = axis % 2 === 0 ? box.ux : box.vx;
    let az = axis % 2 === 0 ? box.uz : box.vz;
    const apart = dx * ax + dz * az;
    const depth = reach(a, ax, az) + reach(b, ax, az) - Math.abs(apart);
    if (depth <= 0) return false;
    if (apart < 0) {
      ax = -ax;
      az = -az;
    }
    if (depth < shallowest) {
      shallowest = depth;
      sx = ax;
      sz = az;
    }
    const closing = -(vx * ax + vz * az);
    if (closing < MIN_CLOSING_MPS || depth / closing >= soonest) continue;
    soonest = depth / closing;
    out.nx = ax;
    out.nz = az;
    out.depth = depth;
  }
  if (soonest === Infinity) {
    out.nx = sx;
    out.nz = sz;
    out.depth = shallowest;
  }
  middle.x = middle.z = middle.count = 0;
  addCornersInside(a, b);
  addCornersInside(b, a);
  if (middle.count === 0) {
    addNearest(a, b);
    addNearest(b, a);
  }
  out.x = middle.x / middle.count;
  out.z = middle.z / middle.count;
  return true;
}
