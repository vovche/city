// Hats, glasses and headphones cut to fit each head.
import { BONE } from '../../../src/render/avatars/people-bones';
import { REGION } from '../../../src/render/avatars/crowd-format';
import type { BodyPieces } from './body-pieces';
import { skullCap, type HairShape } from './hair-pieces';
import type { HeadMap } from './head-map';
import { add, ellipsoid, grid, join, mix, rigid, smooth, tube, type Piece } from './mesh-kit';

const DEG = Math.PI / 180;
const onHead = rigid(BONE.head);
/** Hats clear every hair style that may be worn under them, in head sizes. */
const HAT_LIFT = 0.2;

export const HATS = ['cap', 'panama', 'straw', 'flatcap', 'scarf', 'wreath'] as const;
export type Hat = (typeof HATS)[number];

/** Flat ring round the head: `reach` head sizes wide, lower at the front and back by `dip`. */
function brim(
  head: HeadMap,
  down: number,
  reach: (around: number) => number,
  dip: number,
  columns: number,
  region: number,
): Piece {
  const s = head.size;
  const rows = [0, 0.5, 1].map(t =>
    Array.from({ length: columns }, (_, c) => {
      const around = (c / columns) * Math.PI * 2;
      const p = head.at(around, down, (HAT_LIFT - 0.03) * s);
      const out = reach(around) * s * t;
      return add(p, [Math.sin(around) * out, -dip * s * t * t, Math.cos(around) * out]);
    }),
  );
  return grid(rows, true, { skin: onHead, region });
}

export function buildHat(hat: Hat, head: HeadMap, shape: HairShape): Piece {
  const s = head.size;
  const { columns } = shape;
  const crown = (front: number, back: number, top: number, side: number, region: number): Piece =>
    skullCap(
      head,
      {
        line: [
          [0, front],
          [90, (front + back) / 2],
          [180, back],
        ],
        top,
        side,
        region,
        openRim: true,
      },
      { ...shape, rows: Math.max(4, shape.rows - 2) },
    );
  const accent = REGION.accent;
  switch (hat) {
    case 'cap':
      return join(
        crown(64, 92, 0.24, HAT_LIFT, accent),
        brim(head, 68 * DEG, a => 0.85 * smooth(0.35, 0.95, Math.cos(a)), 0.16, columns, accent),
        ellipsoid(head.at(0, 0, 0.25 * s), [0.06 * s, 0.04 * s, 0.06 * s], 5, 2, {
          skin: onHead,
          region: accent,
        }),
      );
    case 'panama':
      return join(
        crown(68, 84, 0.3, 0.24, accent),
        brim(head, 76 * DEG, () => 0.42, 0.42, columns, accent),
      );
    case 'straw':
      return join(
        crown(66, 78, 0.34, 0.24, REGION.straw),
        brim(head, 72 * DEG, () => 0.95, 0.1, columns, REGION.straw),
        // The ribbon.
        grid(
          [52, 66].map(down =>
            Array.from({ length: columns }, (_, c) =>
              head.at((c / columns) * Math.PI * 2, down * DEG, 0.3 * s),
            ),
          ),
          true,
          { skin: onHead, region: accent },
        ),
      );
    case 'flatcap':
      return join(
        crown(66, 88, 0.2, 0.26, accent),
        brim(head, 70 * DEG, a => 0.42 * smooth(0.3, 0.9, Math.cos(a)), 0.12, columns, accent),
      );
    case 'scarf': {
      const cap = skullCap(
        head,
        {
          line: [
            [0, 52],
            [40, 60],
            [66, 104],
            [95, 140],
            [180, 128],
          ],
          top: 0.19,
          side: 0.17,
          region: accent,
          openRim: true,
        },
        shape,
      );
      const chin = head.at(0, 140 * DEG, 0.1 * s);
      const knot = (side: number): Piece =>
        tube(
          [
            chin,
            add(chin, [side * 0.22 * s, -0.12 * s, 0.1 * s]),
            add(chin, [side * 0.3 * s, -0.5 * s, 0.1 * s]),
          ],
          [0.07 * s, 0.14 * s, 0.05 * s],
          5,
          { skin: onHead, region: accent },
        );
      const strap = (side: number): Piece =>
        tube(
          [90, 112, 132].map(down =>
            head.at(side * mix(78, 24, (down - 90) / 42) * DEG, down * DEG, 0.08 * s),
          ),
          [0.12 * s, 0.13 * s, 0.09 * s],
          5,
          { skin: onHead, region: accent },
        );
      return join(cap, knot(1), knot(-1), strap(1), strap(-1));
    }
    case 'wreath': {
      const flowers = columns > 12 ? 14 : 9;
      const colors = [REGION.accent, REGION.prop, REGION.leaf, REGION.propTrim, REGION.paper];
      const ringOf = Array.from({ length: flowers }, (_, i) => {
        const around = (i / flowers) * Math.PI * 2;
        const down = mix(48, 72, (1 - Math.cos(around)) / 2) * DEG;
        const size = (0.2 + 0.05 * Math.sin(i * 2.3)) * s;
        return ellipsoid(head.at(around, down, 0.17 * s), [size, size * 0.8, size], 5, 3, {
          skin: onHead,
          region: colors[i % colors.length]!,
        });
      });
      const ribbons = [-1, 0, 1].map(i => {
        const from = head.at(Math.PI + i * 0.35, 78 * DEG, 0.17 * s);
        return tube(
          [
            from,
            add(from, [i * 0.1 * s, -0.9 * s, -0.22 * s]),
            add(from, [i * 0.2 * s, -1.9 * s, -0.12 * s]),
          ],
          [0.04 * s, 0.06 * s, 0.04 * s],
          4,
          { skin: onHead, region: colors[(i + 2) % 3]! },
        );
      });
      return join(...ringOf, ...ribbons);
    }
  }
}

/** Round glasses; `region` dark makes sunglasses of them. */
export function buildGlasses({ face }: BodyPieces, head: HeadMap): Piece {
  const s = face.eyeSize;
  const paint = { skin: onHead, region: REGION.dark };
  const parts: Piece[] = [];
  for (const [x, y, z] of face.eyes) {
    const side = Math.sign(x);
    const ear = head.at(side * 88 * DEG, 88 * DEG, 0.03 * head.size);
    parts.push(
      ellipsoid([x * 1.05, y - s * 0.1, z + s * 0.75], [s * 1.45, s * 1.15, s * 0.16], 8, 4, paint),
      tube([[x + side * s * 1.3, y, z + s * 0.6], ear], [s * 0.14, s * 0.14], 4, paint),
    );
  }
  const [x, y, z] = face.eyes[0];
  parts.push(
    tube(
      [
        [-x * 0.4, y, z + s * 0.95],
        [x * 0.4, y, z + s * 0.95],
      ],
      [s * 0.14, s * 0.14],
      4,
      paint,
    ),
  );
  return join(...parts);
}

export function buildHeadphones(head: HeadMap): Piece {
  const s = head.size;
  const paint = { skin: onHead, region: REGION.prop };
  const arc = [-88, -66, -44, -22, 0, 22, 44, 66, 88].map(a =>
    head.at((a < 0 ? -90 : 90) * DEG, Math.abs(a) * DEG, 0.24 * s),
  );
  const cup = (side: number): Piece =>
    ellipsoid(
      head.at(side * 90 * DEG, 98 * DEG, 0.12 * s),
      [0.16 * s, 0.34 * s, 0.3 * s],
      7,
      4,
      paint,
    );
  return join(
    tube(
      arc,
      arc.map(() => 0.07 * s),
      5,
      paint,
    ),
    cup(1),
    cup(-1),
  );
}
