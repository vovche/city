// Where the school's buildings, paths and trees stand, school-local metres (bell 080-outside.js).

const PX = 4.15;
const WIN = 3.2;
const BZ = 12.84;
const EL = 1.5;
const slotEdge = (i: number): number => PX + (i - 14.5) * WIN;
const SQ = { x0: slotEdge(12), x1: slotEdge(17), z0: BZ + 5.3, z1: BZ + 5.6 + 2 * 6.72 };
const FRONT_PATH = [BZ + 1.4, BZ + 5.4] as const;

/** Footprints of the wings; inside them the lamps are on. */
export const SCHOOL_BUILDINGS = [
  { x0: slotEdge(0) - 0.95, x1: slotEdge(21) + 0.95, z0: -3.33, z1: BZ },
  { x0: -4.7, x1: 6.0, z0: -30.84, z1: -3.33 },
  { x0: 6.0, x1: 18.15, z0: -30.84, z1: -23.34 },
  { x0: -4.7, x1: 18.15, z0: -44.84, z1: -30.84 },
  { x0: -43.2, x1: -41.0, z0: -57.0, z1: -52.5 },
];
export const SCHOOL_ROOF_Y = 7.3;

const PATHS: [number, number, number, number][] = [
  [SQ.x0, SQ.x1, SQ.z0, SQ.z1],
  [PX - 1.5, PX + 1.5, SQ.z1, 40],
  [slotEdge(0) - 0.95 - 3.7, slotEdge(13), FRONT_PATH[0], FRONT_PATH[1]],
  [slotEdge(16), 31.6, FRONT_PATH[0], FRONT_PATH[1]],
  [slotEdge(0) - 0.95 - 3.7, slotEdge(0) - 0.95 - 1.3, -47, FRONT_PATH[1]],
  [29, 31.6, -49.6, FRONT_PATH[1]],
];

export const schoolGroundY = (x: number, z: number): number => {
  const base = z >= BZ ? -EL : z <= -16 ? 0 : (-EL * (z + 16)) / (BZ + 16);
  const court = { x0: -4.7, x1: 18.15, z0: -51.84, z1: -44.84 };
  const dip = Math.max(
    0,
    Math.min(1, x - court.x0 + 1, court.x1 + 1 - x, z - court.z0 + 1, court.z1 + 1 - z),
  );
  return base - (z < BZ && dip > 0 ? 0.5 * dip : 0);
};

const blocked = (x: number, z: number): boolean => {
  if (SCHOOL_BUILDINGS.some(b => x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1))
    return true;
  if (
    PATHS.some(([x0, x1, z0, z1]) => x > x0 - 1.5 && x < x1 + 1.5 && z > z0 - 1.5 && z < z1 + 1.5)
  )
    return true;
  return Math.hypot(x + 20, z - 26) < 9 || Math.hypot(x + 25, z + 31) < 9;
};

export interface SchoolTreePlace {
  x: number;
  z: number;
  /** Size factor of a tall spruce; the small ornamental trees have none. */
  spruce?: number;
}

export function schoolTreePlaces(): SchoolTreePlace[] {
  const trees: SchoolTreePlace[] = [
    [-45, 30],
    [-50, 20],
    [40, 30],
    [50, 22],
    [35, -40],
    [-50, -60],
    [45, -10],
    [20, -60],
    [-5, -58],
    [45, -30],
    [-55, -5],
    [-55, 8],
    [-12, 24],
    [-30, 22],
    [-24, 34],
    [-40, 30],
    [-8, 36],
    [-34, -52],
    [10, -58],
  ].map(([x, z]) => ({ x: x!, z: z! }));
  let seed = 7;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let x = SQ.x1 + 2; x < SQ.x1 + 17; x += 2.8)
    for (let z = SQ.z0 - 0.5; z < SQ.z1 + 3; z += 2.8)
      trees.push({ x: x + (rnd() - 0.5) * 1.2, z: z + (rnd() - 0.5) * 1.2 });
  const result = trees.filter(({ x, z }) => !blocked(x, z));
  let spruceSeed = 11;
  const srnd = (): number => (spruceSeed = (spruceSeed * 16807) % 2147483647) / 2147483647;
  const rx = SQ.x0 - 1.7;
  const rz = FRONT_PATH[1] + 1.5;
  for (let z = rz + 2.6; z < SQ.z1; z += 2.7)
    result.push({ x: rx + (srnd() - 0.5) * 0.4, z, spruce: 0.85 + srnd() * 0.3 });
  for (let x = rx; x > -30; x -= 2.9)
    result.push({ x, z: rz + (srnd() - 0.5) * 0.4, spruce: 0.85 + srnd() * 0.3 });
  return result;
}
