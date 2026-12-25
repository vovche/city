// The four piers with their pairs of flat Ionic columns.
import type { Builder } from './builder';
import type { Pictures } from './pictures';
import { PIERS } from './plan';
import { MOULDING } from './palette';
import { ceilingAt } from './vaults';
import { relief, wall, type Spot } from './walls';

/** Height of the moulding that runs round the church, m. */
export const CORNICE_Y = 10.55;

/** The four piers with their pairs of flat Ionic columns and the cornice on top. */
export function piers(builder: Builder, pictures: Pictures): void {
  builder.room('nave');
  for (const r of PIERS) {
    const faces: [Spot, Spot][] = [
      [
        [r.u0, r.v0],
        [r.u1, r.v0],
      ],
      [
        [r.u1, r.v0],
        [r.u1, r.v1],
      ],
      [
        [r.u1, r.v1],
        [r.u0, r.v1],
      ],
      [
        [r.u0, r.v1],
        [r.u0, r.v0],
      ],
    ];
    for (const [a, b] of faces) {
      const [from, to] = [b, a];
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
      const [nx, nz] = [-uz, ux];
      wall(builder, {
        from,
        to,
        height: s => ceilingAt(from[0] + ux * s + nx * 0.02, from[1] + uz * s + nz * 0.02),
      });
      for (const s of [0.95, length - 0.95]) {
        const middle = [from[0] + ux * s, from[1] + uz * s] as const;
        const block = (half: number, deep: number, y0: number, y1: number): void => {
          const du = Math.abs(ux) * half + Math.abs(nx) * deep;
          const dv = Math.abs(uz) * half + Math.abs(nz) * deep;
          builder.box(
            [middle[0] - du, y0, middle[1] - dv],
            [middle[0] + du, y1, middle[1] + dv],
            MOULDING,
          );
        };
        block(0.4, 0.14, 0, 0.7);
        block(0.3, 0.09, 0.7, 9.7);
        block(0.38, 0.14, 9.95, 10.15);
        block(0.45, 0.18, 10.35, 10.55);
        // The scrolls of the capital.
        relief(
          builder,
          [middle[0] + nx * 0.14, 10.05, middle[1] + nz * 0.14],
          [nx, nz],
          0.95,
          0.55,
          {
            color: [1, 1, 1],
            region: pictures.crest,
          },
        );
      }
    }
    for (const [y, height, out] of [
      [CORNICE_Y, 0.22, 0.2],
      [CORNICE_Y + 0.22, 0.23, 0.36],
    ] as const)
      builder.box([r.u0 - out, y, r.v0 - out], [r.u1 + out, y + height, r.v1 + out], MOULDING);
  }
}
