// The iconostasis: an ivory screen with gilded frames in stepped tiers, the royal doors in the
// middle and a cross on top. Arrangement follows photographs; the pictures are our own.
import type { Builder, Paint } from './builder';
import type { Region } from './atlas';
import type { Vec } from './light';
import type { Pictures } from './pictures';
import { ICONOSTASIS_HALF, ICONOSTASIS_U } from './plan';
import { GOLD, IVORY, MOULDING } from './palette';

const BOARD = 0.3;
const x = ICONOSTASIS_U;

export function iconostasis(builder: Builder, pictures: Pictures): void {
  builder.room('nave');
  // `a` runs to the right for someone facing the screen (south), `y` up.
  const slab = (a: number, y0: number, width: number, height: number, deep: number, paint: Paint) =>
    builder.box([x - deep, y0, a - width / 2], [x + BOARD, y0 + height, a + width / 2], paint, 0.9);
  const flat = (a: number, y0: number, width: number, height: number, out: number, paint: Paint) =>
    builder.face([x - out, y0, a - width / 2], [0, 0, width], [0, height, 0], paint, 0.6);
  const picture = (region: Region): Paint => ({ color: [1, 1, 1], region, gloss: 0.08 });

  /** A gilded frame with a picture in it; `arched` rounds the head with a gold bow. */
  const icon = (a: number, y0: number, w: number, h: number, region: Region, arched = false) => {
    slab(a, y0 - 0.08, w + 0.16, h + 0.16, 0.07, GOLD);
    flat(a, y0, w, h, 0.09, picture(region));
    const rim: Vec[] = [
      [x - 0.11, y0, a - w / 2],
      [x - 0.11, y0 + h, a - w / 2],
      [x - 0.11, y0 + h, a + w / 2],
      [x - 0.11, y0, a + w / 2],
      [x - 0.11, y0, a - w / 2],
    ];
    builder.tube(rim, 0.045, GOLD);
    if (!arched) return;
    const bow: Vec[] = Array.from({ length: 11 }, (_, i) => {
      const t = (Math.PI * i) / 10;
      return [x - 0.14, y0 + h - w * 0.28 + Math.sin(t) * w * 0.42, a - Math.cos(t) * (w / 2)];
    });
    builder.tube(bow, 0.05, GOLD);
  };
  const cornice = (y: number, half: number): void => {
    builder.box([x - 0.22, y, -half - 0.1], [x + BOARD, y + 0.08, half + 0.1], GOLD, 0.8);
    builder.box([x - 0.14, y + 0.08, -half], [x + BOARD, y + 0.16, half], MOULDING, 0.8);
  };
  const band = (y: number, half: number, height: number): void => {
    for (let a = -half; a < half - 0.01; a += 2.85) {
      const width = Math.min(2.85, half - a);
      builder.face(
        [x - 0.16, y, a],
        [0, 0, width],
        [0, height, 0],
        picture(pictures.ornament),
        0.9,
      );
    }
  };

  // The tiers of the screen itself.
  const H = ICONOSTASIS_HALF;
  for (const [y0, y1, half] of [
    [0.32, 3.95, H],
    [3.95, 6.15, H],
    [6.15, 7.25, H],
    [7.25, 9.45, H - 0.2],
    [9.45, 11.45, 3.3],
    [11.45, 12.55, 1.1],
  ] as const) {
    slab(0, y0, half * 2, y1 - y0, 0, IVORY);
    cornice(y1 - 0.16, half);
  }
  band(0.6, H, 0.32);
  band(3.72, H, 0.24);

  // Lowest tier: the royal doors under the arched picture of the protecting veil.
  const saint = (i: number): Region => pictures.saints[i % pictures.saints.length]!;
  const feast = (i: number): Region => pictures.feasts[i % pictures.feasts.length]!;
  icon(0, 0.36, 1.6, 2.75, pictures.royal);
  icon(0, 3.25, 1.25, 0.95, pictures.veil, true);
  [-4.75, -3.2, -1.75, 1.75, 3.2, 4.75].forEach((a, i) =>
    icon(a, 1.25, 0.95, 2.2, saint(i), Math.abs(a) > 3 && Math.abs(a) < 4),
  );
  // Second tier: feasts, with two gilded angels either side of the middle.
  [-4.65, -3.15, 3.15, 4.65].forEach((a, i) => icon(a, 4.35, 1.1, 1.45, feast(i), true));
  for (const a of [-1.75, 1.75])
    builder.face(
      [x - 0.25, 4.2, a - 0.65],
      [0, 0, 1.3],
      [0, 1.85, 0],
      { color: [1, 0.76, 0.28], region: pictures.archangel, gloss: 0.6 },
      0.4,
    );
  // Third tier: narrow scenes and the supper.
  [-4.75, -3.3, -1.85, 1.85, 3.3, 4.75].forEach((a, i) => icon(a, 6.3, 1.2, 0.7, feast(i + 4)));
  icon(0, 6.22, 2.05, 0.85, pictures.supper, true);
  // Fourth and fifth: the apostles around the risen one, the enthroned one above.
  [-4.6, -3.2, -1.75, 1.75, 3.2, 4.6].forEach((a, i) => icon(a, 7.55, 0.92, 1.6, saint(i + 6)));
  icon(0, 7.55, 1.05, 1.6, feast(9), true);
  [-2.2, 0, 2.2].forEach((a, i) => icon(a, 9.65, a ? 0.9 : 1.05, 1.5, saint(i + 12), a === 0));
  icon(0, 11.6, 0.65, 0.65, pictures.medals[0]!, true);
  for (const a of [-3.9, 3.9]) icon(a, 9.6, 0.6, 0.6, pictures.medals[a < 0 ? 1 : 2]!, true);

  columns(builder);
  crownwork(builder);
}

/** Twisted gilded columns beside the doors and at the quarter points. */
function columns(builder: Builder): void {
  for (const a of [-1.08, 1.08, -2.48, 2.48, -5.55, 5.55]) {
    const tall = Math.abs(a) > 5 ? 8.1 : 5.3;
    builder.lathe(
      [x - 0.3, 0.32, a],
      [
        [0.17, 0],
        [0.17, 0.5],
        [0.11, 0.6],
        [0.11, tall],
        [0.19, tall + 0.3],
        [0.19, tall + 0.4],
      ],
      IVORY,
    );
    for (const phase of [0, Math.PI]) {
      const spiral: Vec[] = Array.from({ length: Math.ceil(tall * 9) }, (_, i) => {
        const y = 0.95 + (i / Math.ceil(tall * 9)) * (tall - 0.65);
        return [x - 0.3 + Math.cos(y * 5 + phase) * 0.12, y, a + Math.sin(y * 5 + phase) * 0.12];
      });
      builder.tube(spiral, 0.03, GOLD, 4);
    }
    builder.lathe(
      [x - 0.3, 0.32 + tall, a],
      [
        [0.12, 0],
        [0.2, 0.28],
        [0.18, 0.4],
      ],
      GOLD,
      8,
    );
  }
}

/** The cross on top, scrolls down the steps of the silhouette and the rays over the doors. */
function crownwork(builder: Builder): void {
  const cross = (a: number, y: number, size: number): void => {
    builder.box([x - 0.06, y, a - 0.04 * size], [x + 0.04, y + 1.1 * size, a + 0.04 * size], GOLD);
    builder.box(
      [x - 0.06, y + 0.68 * size, a - 0.3 * size],
      [x + 0.04, y + 0.77 * size, a + 0.3 * size],
      GOLD,
    );
  };
  cross(0, 12.55, 1);
  for (const side of [-1, 1]) {
    cross(side * 5.3, 9.45, 0.5);
    for (const [from, y0, to, y1] of [
      [5.3, 9.5, 3.4, 11],
      [3.2, 11.5, 1.2, 12.3],
    ] as const) {
      const curve: Vec[] = Array.from({ length: 17 }, (_, i) => {
        const t = i / 16;
        return [
          x - 0.05,
          y0 + (y1 - y0) * t * t + Math.sin(t * Math.PI * 3) * 0.12,
          side * (from + (to - from) * t),
        ];
      });
      builder.tube(curve, 0.09, GOLD);
    }
  }
  for (let i = 0; i <= 12; i++) {
    const t = (Math.PI * i) / 12;
    const at = (r: number): Vec => [x - 0.3, 4.28 + Math.sin(t) * r, Math.cos(t) * r];
    builder.tube([at(0.45), at(i % 2 ? 0.85 : 1.15)], 0.022, GOLD, 4);
  }
}
