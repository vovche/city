// Hats of the town that `humans` has not got, cut to fit each head.
import { BONE } from '../../../src/render/avatars/people-bones';
import { REGION } from '../../../src/render/avatars/crowd-format';
import { skullCap, type CapShape } from './skull-cap';
import type { HeadMap } from './head-map';
import { add, ellipsoid, grid, join, mix, rigid, smooth, tube, type Piece } from './mesh-kit';

const DEG = Math.PI / 180;
const onHead = rigid(BONE.head);
/** Hats clear every hair style that may be worn under them, in head sizes. */
const HAT_LIFT = 0.2;

export type Hat = 'flatcap' | 'scarf' | 'wreath';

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

export function buildHat(hat: Hat, head: HeadMap, shape: CapShape): Piece {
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
      },
      { ...shape, rows: Math.max(4, shape.rows - 2) },
    );
  const accent = REGION.accent;
  switch (hat) {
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
