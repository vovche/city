// Hair as one smooth volume over the head: it reads from across the street, where thin alpha cards
// turn into noise. Every style is a cap with its own hairline, plus what hangs or stands out.
import { BONE } from '../../../src/render/avatars/people-bones';
import { REGION } from '../../../src/render/avatars/crowd-format';
import type { BodyPieces } from './body-pieces';
import type { HeadMap } from './head-map';
import {
  add,
  between,
  clamp01,
  ellipsoid,
  grid,
  join,
  mix,
  rigid,
  smooth,
  tube,
  type Piece,
  type Skin,
  type Vec3,
} from './mesh-kit';

const DEG = Math.PI / 180;
/** Hairline by angle from the face: how far down from the crown the cap reaches, degrees. */
type Hairline = readonly [angle: number, down: number][];
const SHORT: Hairline = [
  [0, 52],
  [35, 56],
  [62, 74],
  [84, 92],
  [112, 98],
  [140, 116],
  [180, 122],
];
const FULL: Hairline = [
  [0, 50],
  [35, 56],
  [60, 80],
  [82, 108],
  [112, 120],
  [140, 124],
  [180, 126],
];
const FRINGE: Hairline = [
  [0, 70],
  [35, 72],
  [60, 86],
  [82, 108],
  [112, 120],
  [140, 124],
  [180, 126],
];
const RECEDING: Hairline = [
  [0, 34],
  [30, 44],
  [62, 74],
  [84, 92],
  [112, 98],
  [140, 114],
  [180, 120],
];

interface Cap {
  line: Hairline;
  /** Thickness at the crown and at the sides, in head sizes. */
  top: number;
  side: number;
  /** Extra height above the forehead, in head sizes. */
  quiff?: number;
  /** Uneven surface, in head sizes. */
  curls?: number;
  region?: number;
  /** Hats end in an edge; hair (default) tucks its rim into the skin. */
  openRim?: boolean;
}

export interface HairShape {
  columns: number;
  rows: number;
  /** Extra thickness that keeps a coarse head from showing through, in head sizes. */
  puff: number;
}
export const NEAR_HAIR: HairShape = { columns: 18, rows: 7, puff: 0 };
export const FAR_HAIR: HairShape = { columns: 12, rows: 4, puff: 0.045 };

/** Angle from the face, 0 … 180 on both sides. */
const fromFace = (around: number): number => Math.abs(((around / DEG + 540) % 360) - 180);

function lineAt(line: Hairline, around: number): number {
  const angle = 180 - Math.abs(180 - ((around / DEG) % 360));
  for (let i = 1; i < line.length; i++) {
    const [a1, d1] = line[i]!;
    if (angle > a1) continue;
    const [a0, d0] = line[i - 1]!;
    return mix(d0, d1, smooth(a0, a1, angle)) * DEG;
  }
  return line.at(-1)![1] * DEG;
}

const headSkin = rigid(BONE.head);

/** A cap over the skull; its rim tucks into the skin. */
export function skullCap(head: HeadMap, cap: Cap, shape: HairShape): Piece {
  const { columns, rows } = shape;
  const s = head.size;
  const points = Array.from({ length: rows + 1 }, (_, r) => {
    const t = r / rows;
    return Array.from({ length: columns }, (_, c) => {
      const around = (c / columns) * Math.PI * 2;
      const down = Math.max(0.001, lineAt(cap.line, around) * t);
      const front =
        clamp01(Math.cos(around)) * smooth(0.25, 0.75, t) * (1 - smooth(0.9, 1, t) * 0.4);
      let lift = mix(cap.top, cap.side, smooth(0.1, 0.8, t)) + shape.puff;
      if (!cap.openRim) lift *= 1 - smooth(0.82, 1, t) * 0.75;
      lift += (cap.quiff ?? 0) * front;
      if (cap.curls)
        lift += cap.curls * (Math.sin(c * 2.4 + r * 1.9) * Math.cos(c * 1.3 - r * 2.7));
      return head.at(around, r === 0 ? 0 : down, lift * s);
    });
  });
  const piece = grid(points, true, { skin: headSkin, region: cap.region ?? REGION.hair });
  if (cap.region !== undefined) return piece;
  // Strands: neighbouring columns differ a little, the rim is darker.
  piece.vertices.forEach((v, i) => {
    const [r, c] = [Math.floor(i / columns), i % columns];
    v.shade = (0.9 + 0.1 * Math.sin(c * 2.7) * Math.cos(c * 1.1)) * (1 - 0.22 * (r / rows) ** 3);
  });
  return piece;
}

/** Hair that falls from the sides and the back down to `length` head sizes below the centre. */
function curtain(
  body: BodyPieces,
  head: HeadMap,
  options: { length: number; open: number; thickness: number; curlIn: number },
  shape: HairShape,
): Piece {
  const { length, open, thickness, curlIn } = options;
  const s = head.size;
  const columns = shape.columns;
  const rows = Math.max(2, shape.rows);
  const shoulderY = body.bones[BONE.upperarm_l]![1] + 0.035;
  const from = open * DEG;
  const points: Vec3[][] = [];
  const outer = (around: number): number => {
    const widest = head.radius(around, 85 * DEG);
    return widest + thickness * s;
  };
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    points.push(
      Array.from({ length: columns + 1 }, (_, c) => {
        const around = from + (c / columns) * (2 * Math.PI - 2 * from);
        const behind = smooth(95, 150, fromFace(around));
        const end = Math.max(head.centre[1] - length * s, mix(shoulderY, -1, behind));
        const y = mix(head.centre[1] + 0.1 * s, end, t);
        const wave = Math.sin(c * 1.9) * 0.02 * s * t;
        const r0 = outer(around) * (1 - curlIn * t * t) + wave;
        // Below the nape hair lies on the back.
        const back = behind * smooth(0.35, 1, t) * 0.3 * s;
        return [
          head.centre[0] + Math.sin(around) * r0 * mix(1, 0.92, t),
          y,
          head.centre[2] + Math.cos(around) * (r0 + back),
        ] as Vec3;
      }),
    );
  }
  const skin = (p: Vec3): Skin =>
    between(BONE.head, BONE.spine_03, 0.75 * smooth(head.centre[1] - s, shoulderY - 0.12, p[1]));
  const piece = grid(points, false, { skin, region: REGION.hair });
  piece.vertices.forEach((v, i) => {
    const c = i % (columns + 1);
    v.shade = 0.9 + 0.1 * Math.sin(c * 2.7) * Math.cos(c * 1.1);
  });
  return piece;
}

/** A tail from a point on the head, hanging `length` head sizes. */
function tail(
  head: HeadMap,
  around: number,
  down: number,
  length: number,
  thick: number,
  columns: number,
) {
  const s = head.size;
  const root = head.at(around, down, 0.05 * s);
  const out: Vec3 = [Math.sin(around), 0, Math.cos(around)];
  const path = [0, 0.2, 0.55, 1].map((t): Vec3 => {
    const reach = (0.1 + 0.45 * Math.sin(Math.min(1, t * 1.6) * 1.7)) * s;
    return add(root, [out[0] * reach, (0.18 * Math.sin(t * 3) - t * length) * s, out[2] * reach]);
  });
  const radii = [0.12, 0.27, 0.23, 0.06].map(k => k * s * thick);
  const band = ellipsoid(
    add(root, [out[0] * 0.08 * s, 0.02 * s, out[2] * 0.08 * s]),
    [0.12 * s, 0.12 * s, 0.12 * s],
    Math.max(5, columns - 2),
    3,
    { skin: headSkin, region: REGION.accent },
  );
  return join(tube(path, radii, columns, { skin: headSkin, region: REGION.hair }), band);
}

export const HAIR_STYLES = [
  'short',
  'quiff',
  'curly',
  'receding',
  'bob',
  'fringe',
  'long',
  'ponytail',
  'pigtails',
  'bun',
] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];

export function buildHair(
  style: HairStyle,
  body: BodyPieces,
  head: HeadMap,
  shape: HairShape,
): Piece {
  const columns = shape.columns > 12 ? 8 : 5;
  const cap = (over: Partial<Cap> = {}): Piece =>
    skullCap(head, { line: SHORT, top: 0.13, side: 0.08, ...over }, shape);
  switch (style) {
    case 'short':
      return cap();
    case 'quiff':
      return cap({ top: 0.17, side: 0.06, quiff: 0.13 });
    case 'curly':
      return cap({ top: 0.26, side: 0.2, curls: 0.05, line: FULL });
    case 'receding':
      return cap({ line: RECEDING, top: 0.05, side: 0.08 });
    case 'bob':
      return join(
        cap({ line: FULL, top: 0.15, side: 0.13 }),
        curtain(body, head, { length: 1.15, open: 62, thickness: 0.12, curlIn: 0.1 }, shape),
      );
    case 'fringe':
      return join(
        cap({ line: FRINGE, top: 0.16, side: 0.13 }),
        curtain(body, head, { length: 1.3, open: 66, thickness: 0.12, curlIn: 0.06 }, shape),
      );
    case 'long':
      return join(
        cap({ line: FULL, top: 0.15, side: 0.13 }),
        curtain(body, head, { length: 2.7, open: 64, thickness: 0.13, curlIn: -0.04 }, shape),
      );
    case 'ponytail':
      return join(
        cap({ line: FULL, top: 0.1, side: 0.07 }),
        tail(head, Math.PI, 62 * DEG, 1.5, 1, columns),
      );
    case 'pigtails':
      return join(
        cap({ line: FULL, top: 0.11, side: 0.08 }),
        tail(head, 115 * DEG, 78 * DEG, 1.1, 0.85, columns),
        tail(head, -115 * DEG, 78 * DEG, 1.1, 0.85, columns),
      );
    case 'bun':
      return join(
        cap({ line: FULL, top: 0.1, side: 0.08 }),
        ellipsoid(
          head.at(Math.PI, 48 * DEG, 0.22 * head.size),
          [0.34, 0.3, 0.32].map(k => k * head.size) as Vec3,
          columns + 1,
          5,
          { skin: headSkin, region: REGION.hair },
        ),
      );
  }
}
