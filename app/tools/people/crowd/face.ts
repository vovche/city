// Where the features of a face are, and the plain eyes that replace the modelled ones in the crowd:
// spheres of a few triangles that still read from across the street.
import { REGION } from '../../../src/render/avatars/crowd-format';
import { BONE } from '../../../src/render/avatars/people-bones';
import { ellipsoid, join, rigid, tube, type Piece, type Vec3 } from './mesh-kit';

export interface FaceMap {
  /** Front of each eye, x > 0 first. */
  eyes: [Vec3, Vec3];
  /** Half the width of the opening, m. */
  eyeSize: number;
  headTop: number;
}

export function measureFace(eyes: Piece, head: Piece): FaceMap {
  const front = (side: 1 | -1): Vec3 => {
    const own = eyes.vertices.filter(v => Math.sign(v.p[0]) === side && v.region === REGION.dark);
    const mean = [0, 1, 2].map(k => own.reduce((s, v) => s + v.p[k]!, 0) / own.length) as Vec3;
    mean[2] = Math.max(...own.map(v => v.p[2]));
    return mean;
  };
  const places: [Vec3, Vec3] = [front(1), front(-1)];
  const headTop = head.vertices.reduce(
    (top, v) => (v.bones[0] === BONE.head ? Math.max(top, v.p[1]) : top),
    0,
  );
  return { eyes: places, eyeSize: (places[0][0] - places[1][0]) * 0.21, headTop };
}

export function plainEyes({ eyes, eyeSize: s }: FaceMap, rough: boolean): Piece {
  const skin = rigid(BONE.head);
  const [columns, rows] = rough ? [6, 3] : [10, 4];
  const parts: Piece[] = [];
  for (const [x, y, z] of eyes) {
    const ball = (centre: Vec3, radii: Vec3, region: number): Piece =>
      ellipsoid(centre, radii, columns, rows, { skin, region });
    parts.push(
      ball([x, y, z - s * 0.3], [s * 0.95, s * 0.5, s * 0.34], REGION.eyeWhite),
      ball([x, y, z - s * 0.05], [s * 0.44, s * 0.46, s * 0.16], REGION.iris),
    );
    if (!rough) parts.push(ball([x, y, z + s * 0.04], [s * 0.24, s * 0.26, s * 0.1], REGION.dark));
  }
  return join(...parts);
}

/** Brows for the levels whose skin has too few vertices to paint them on. */
export function plainBrows({ eyes, eyeSize: s }: FaceMap): Piece {
  return join(
    ...eyes.map(([x, y, z]) => {
      const side = Math.sign(x);
      return tube(
        [
          [x - side * s * 0.9, y + s * 1.25, z + s * 0.3],
          [x + side * s * 0.2, y + s * 1.5, z + s * 0.2],
          [x + side * s * 1.15, y + s * 1.2, z - s * 0.35],
        ],
        [0.17 * s, 0.2 * s, 0.1 * s],
        4,
        { skin: rigid(BONE.head), region: REGION.hair },
      );
    }),
  );
}
