// Geometry of the sun shadow map: the box of space one map covers, seen along the sunbeams.
// Pure numbers, no GL. Distances in metres, `toSun` points from the ground to the sun.

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** How far a map reaches around its centre on flat ground, and how fine it is. */
export interface SunViewSize {
  /** Half-width of the covered ground, m. */
  radiusM: number;
  /** Side of the square map, texels. */
  mapSize: number;
}

/** Tallest thing that still gets its whole shadow into the map, m. */
const CASTER_HEIGHT_M = 45;
/** Extra depth behind the ground for valleys and river banks, m. */
const GROUND_DROP_M = 25;

/**
 * World to map transform as a column-major 4x4 matrix: x and y of the result are the place on the
 * map (-1..1), z is the depth along the beams (-1 nearest to the sun).
 */
export interface SunView {
  matrix: Float32Array;
  /** Half extents of the box across the beams (u, v) and along them, m. */
  halfU: number;
  halfV: number;
  halfDepth: number;
  /** Unit axes of the box in the world. */
  u: Vec3;
  v: Vec3;
  beam: Vec3;
  /** Texel size on the u axis, m. */
  texelM: number;
}

const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const snap = (value: number, step: number): number => Math.round(value / step) * step;

export function createSunView(): SunView {
  const axis = (): Vec3 => ({ x: 0, y: 0, z: 0 });
  return {
    matrix: new Float32Array(16),
    halfU: 1,
    halfV: 1,
    halfDepth: 1,
    u: axis(),
    v: axis(),
    beam: axis(),
    texelM: 1,
  };
}

/**
 * Fills `view` for a map centred on `centre`, a point of the ground. The centre is snapped to whole
 * texels, so the edge of a standing shadow does not crawl when the map is drawn again elsewhere.
 */
export function aimSunView(view: SunView, centre: Vec3, toSun: Vec3, size: SunViewSize): SunView {
  const length = Math.hypot(toSun.x, toSun.y, toSun.z) || 1;
  const s = { x: toSun.x / length, y: toSun.y / length, z: toSun.z / length };
  const flat = Math.hypot(s.x, s.z);
  const { u, v, beam } = view;
  // u lies flat across the beams, v rises towards the sun side; an overhead sun looks along z.
  if (flat > 1e-4) Object.assign(u, { x: s.z / flat, y: 0, z: -s.x / flat });
  else Object.assign(u, { x: 1, y: 0, z: 0 });
  v.x = s.y * u.z - s.z * u.y;
  v.y = s.z * u.x - s.x * u.z;
  v.z = s.x * u.y - s.y * u.x;
  beam.x = -s.x;
  beam.y = -s.y;
  beam.z = -s.z;
  view.halfU = size.radiusM;
  // Flat ground is foreshortened along v: the map spends its texels on what it sees.
  view.halfV = size.radiusM * s.y + GROUND_DROP_M * flat * 0.5;
  view.halfDepth = size.radiusM * flat + CASTER_HEIGHT_M / Math.max(s.y, 0.2);
  view.texelM = (2 * view.halfU) / size.mapSize;
  const cu = snap(dot(centre, u), view.texelM);
  const cv = snap(dot(centre, v), (2 * view.halfV) / size.mapSize);
  const cd = dot(centre, beam);
  const m = view.matrix;
  const row = (at: number, axis: Vec3, c: number, half: number): void => {
    m[at] = axis.x / half;
    m[at + 4] = axis.y / half;
    m[at + 8] = axis.z / half;
    m[at + 12] = -c / half;
  };
  row(0, u, cu, view.halfU);
  row(1, v, cv, view.halfV);
  row(2, beam, cd, view.halfDepth);
  m[3] = m[7] = m[11] = 0;
  m[15] = 1;
  return view;
}

/** True when a world box can throw its shadow into the map. */
export function boxInSunView(view: SunView, min: Vec3, max: Vec3): boolean {
  const cx = (min.x + max.x) / 2;
  const cy = (min.y + max.y) / 2;
  const cz = (min.z + max.z) / 2;
  const ex = (max.x - min.x) / 2;
  const ey = (max.y - min.y) / 2;
  const ez = (max.z - min.z) / 2;
  const m = view.matrix;
  for (let r = 0; r < 3; r++) {
    const at = m[r]! * cx + m[r + 4]! * cy + m[r + 8]! * cz + m[r + 12]!;
    const reach = Math.abs(m[r]!) * ex + Math.abs(m[r + 4]!) * ey + Math.abs(m[r + 8]!) * ez;
    if (Math.abs(at) - reach > 1) return false;
  }
  return true;
}
