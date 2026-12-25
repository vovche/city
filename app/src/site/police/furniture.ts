// What stands in the station: the duty counter, desks, lockers, the camera, bunks and benches.
import type { Pen } from './draw';
import type { Pictures } from './pictures';
import { CELL_ITEMS, CELL_WIDTH_M, CELLS, BENCH_SEAT_M, BUNK_TOP_M, DOOR_U, MINE } from './plan';
import { PAINT } from './shell';

function cell(pen: Pen, u: number, mine: boolean): void {
  const { bunk, bench, table, toilet } = CELL_ITEMS;
  // The bunk: a steel frame, a mattress, a pillow at the back and a folded blanket at the foot.
  for (const v of [bunk.v0, bunk.v1 - 0.08])
    pen.box(u + bunk.u0, u + bunk.u1, 0, 0.36, v, v + 0.08, PAINT.steel);
  pen.box(u + bunk.u0, u + bunk.u1, 0.3, 0.38, bunk.v0, bunk.v1, PAINT.steel);
  pen.box(u + bunk.u0 + 0.02, u + bunk.u1 - 0.02, 0.38, BUNK_TOP_M, bunk.v0, bunk.v1, {
    color: [0.62, 0.6, 0.52],
    grain: 0.8,
  });
  pen.box(u + bunk.u0 + 0.14, u + bunk.u1 - 0.14, BUNK_TOP_M, 0.6, bunk.v1 - 0.42, bunk.v1 - 0.1, {
    color: [0.93, 0.92, 0.86],
  });
  pen.box(u + bunk.u0 + 0.05, u + bunk.u1 - 0.05, BUNK_TOP_M, 0.57, bunk.v0, bunk.v0 + 0.3, {
    color: [0.25, 0.36, 0.56],
    grain: 0.8,
  });
  pen.box(
    u + bench.u0,
    u + bench.u1,
    BENCH_SEAT_M - 0.07,
    BENCH_SEAT_M,
    bench.v0,
    bench.v1,
    PAINT.wood,
  );
  for (const v of [bench.v0 + 0.1, bench.v1 - 0.18])
    pen.box(
      u + bench.u0 + 0.05,
      u + bench.u1 - 0.05,
      0,
      BENCH_SEAT_M - 0.07,
      v,
      v + 0.08,
      PAINT.steel,
    );
  pen.box(u + table.u0, u + table.u1, 0.7, 0.75, table.v0, table.v1, PAINT.wood);
  pen.box(
    u + table.u0 + 0.36,
    u + table.u0 + 0.44,
    0,
    0.7,
    table.v0 + 0.25,
    table.v0 + 0.33,
    PAINT.steel,
  );
  pen.builder.lathe(
    [u + table.u0 + 0.4, 0, -(table.v0 - 0.3)],
    [
      [0.05, 0],
      [0.05, 0.38],
      [0.17, 0.4],
      [0.17, 0.45],
      [0, 0.46],
    ],
    PAINT.steel,
  );
  // Toilet and basin behind a half screen.
  pen.builder.lathe(
    [u + toilet.u0 + 0.25, 0, -(toilet.v0 + 0.25)],
    [
      [0.12, 0],
      [0.14, 0.25],
      [0.22, 0.4],
      [0.17, 0.42],
      [0, 0.36],
    ],
    { color: [0.95, 0.96, 0.97], gloss: 0.4 },
  );
  pen.box(u + 3.55, u + 3.9, 0.75, 0.86, 9.7, 9.98, { color: [0.9, 0.92, 0.94], gloss: 0.4 });
  pen.box(
    u + toilet.u0 - 0.08,
    u + toilet.u0 - 0.04,
    0.15,
    1.1,
    toilet.v0 - 0.1,
    toilet.v1,
    PAINT.dado,
  );
  if (mine)
    pen.box(u + table.u0 + 0.1, u + table.u0 + 0.22, 0.75, 0.86, table.v0 + 0.1, table.v0 + 0.22, {
      color: [0.85, 0.3, 0.2],
    });
}

export function furniture(pen: Pen, pictures: Pictures): void {
  const picture = (region: Pictures['white']) => ({ color: [1, 1, 1] as const, region });
  for (let i = 0; i < CELLS; i++) cell(pen, i * CELL_WIDTH_M, i === MINE);
  // Duty counter with its top, monitor and telephone.
  pen.box(11.45, 11.95, 0, 1.05, 1.1, 3.9, PAINT.wood);
  pen.box(11.4, 12.05, 1.05, 1.1, 1.05, 3.9, PAINT.dark);
  pen.box(12.05, 13.9, 0, 1.05, 1.1, 1.18, PAINT.wood);
  pen.box(11.6, 11.68, 1.1, 1.45, 2.9, 3.4, PAINT.dark);
  pen.box(11.62, 11.85, 1.1, 1.16, 1.5, 1.75, { color: [0.7, 0.12, 0.1] });
  pen.plate(11.39, 0.72, 2.5, 'left', 1.3, 0.33, picture(pictures.duty));
  // Waiting bench and notices.
  pen.box(5.02, 5.5, 0.4, 0.46, 0.9, 3.9, PAINT.wood);
  pen.box(5.02, 5.1, 0.46, 0.95, 0.9, 3.9, PAINT.wood);
  for (const v of [1, 2.35, 3.7]) pen.box(5.1, 5.45, 0, 0.4, v, v + 0.08, PAINT.steel);
  pen.plate(5.005, 1.75, 1.7, 'right', 1.1, 0.86, picture(pictures.info));
  pen.plate(8, 1.7, 4.895, 'front', 1.1, 0.86, picture(pictures.rules));
  pen.plate(10, 2.35, 4.895, 'front', 0.45, 0.45, picture(pictures.clock));
  pen.plate(DOOR_U, 2.62, 0.005, 'back', 1.4, 0.35, picture(pictures.police));
  pen.plate(13.895, 2.55, 4, 'left', 1.4, 0.35, picture(pictures.private));
  pen.plate(15.1, 2.55, 4.895, 'front', 1.3, 0.33, picture(pictures.processing));
  // Processing: the desk with its monitor, the camera on a tripod, the height chart.
  pen.box(17.4, 19, 0.72, 0.78, 1.1, 1.9, PAINT.wood);
  for (const u of [17.45, 18.87]) pen.box(u, u + 0.08, 0, 0.72, 1.15, 1.85, PAINT.steel);
  pen.box(18, 18.5, 0.78, 1.14, 1.18, 1.26, PAINT.dark);
  pen.plate(15.7, 1.2, 0.01, 'back', 1.6, 2.4, picture(pictures.chart));
  pen.box(15.68, 15.74, 0, 1.45, 2.05, 2.11, PAINT.steel);
  pen.box(15.58, 15.84, 1.45, 1.65, 1.98, 2.18, PAINT.dark);
  pen.builder.tube(
    [
      [15.71, 1.55, -1.98],
      [15.71, 1.55, -1.86],
    ],
    0.05,
    PAINT.dark,
    8,
  );
  // Lockers and the table with the belongings tray.
  for (let v = 0.25; v < 3; v += 0.55) {
    pen.box(19.45, 20, 0, 1.9, v, v + 0.5, { color: [0.55, 0.6, 0.66], gloss: 0.3 });
    pen.box(19.43, 19.45, 1.2, 1.3, v + 0.2, v + 0.3, PAINT.dark);
  }
  pen.box(17, 18.6, 0.75, 0.8, 4.2, 4.9, PAINT.wood);
  for (const u of [17.05, 18.47]) pen.box(u, u + 0.08, 0, 0.75, 4.3, 4.8, PAINT.steel);
  pen.box(17.5, 18.1, 0.8, 0.84, 4.35, 4.75, { color: [0.3, 0.36, 0.5] });
  // Guard post: table, chair, a kettle.
  pen.box(17.2, 18.8, 0.72, 0.78, 8.4, 9.4, PAINT.wood);
  for (const u of [17.3, 18.62]) pen.box(u, u + 0.08, 0, 0.72, 8.5, 9.3, PAINT.steel);
  pen.box(17.75, 18.25, 0.4, 0.45, 9.55, 10.05, PAINT.wood);
  pen.box(17.95, 18.05, 0, 0.4, 9.75, 9.85, PAINT.steel);
  pen.builder.lathe(
    [17.5, 0.78, -8.7],
    [
      [0.09, 0],
      [0.1, 0.16],
      [0.05, 0.22],
      [0, 0.23],
    ],
    PAINT.steel,
  );
}
