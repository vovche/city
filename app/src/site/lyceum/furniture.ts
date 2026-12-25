// The furniture of the plan's item list, each in its own frame: `s` across, `f` forward.
import type { Paint, Pen, Vec } from './draw';
import { ITEMS, type Item, type ItemKind } from './items';
import type { Pictures } from './pictures';
import { STOREY } from './plan';

const c = (r: number, g: number, b: number): Paint => ({ color: [r, g, b] });
const WOOD = c(0.82, 0.62, 0.4);
const DARK = c(0.42, 0.28, 0.18);
const STEEL = c(0.45, 0.48, 0.52);
const BLACK = c(0.12, 0.12, 0.14);
const GREEN = c(0.24, 0.55, 0.24);
const LEAF = c(0.34, 0.66, 0.28);
const CLAY = c(0.72, 0.38, 0.24);
const PAPER = c(1, 1, 0.98);
const SEATS = [c(0.25, 0.5, 0.75), c(0.8, 0.35, 0.3), c(0.35, 0.62, 0.38), c(0.9, 0.65, 0.2)];
const LOCKERS = [c(0.45, 0.66, 0.82), c(0.93, 0.72, 0.36), c(0.55, 0.76, 0.56)];

interface Frame {
  item: Item;
  /** A box from `s0..s1` across, `f0..f1` forward and `y0..y1` above the floor. */
  box(s0: number, s1: number, f0: number, f1: number, y0: number, y1: number, paint: Paint): void;
  /** A picture that faces forward (`way` 1) or backward (-1). */
  face(s: number, f: number, y: number, w: number, h: number, way: 1 | -1, paint: Paint): void;
  at(s: number, f: number, y: number): Vec;
}

function frame(pen: Pen, item: Item): Frame {
  const [fu, fv] = item.face;
  const y = item.floor * STOREY;
  const at = (s: number, f: number, h: number): Vec => [
    item.u - fv * s + fu * f,
    y + h,
    item.v + fu * s + fv * f,
  ];
  return {
    item,
    at,
    box(s0, s1, f0, f1, y0, y1, paint) {
      const a = at(s0, f0, y0);
      const b = at(s1, f1, y1);
      pen.box(
        [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
        [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
        paint,
        y0 > 0.4,
      );
    },
    face(s, f, h, w, height, way, paint) {
      pen.panel(at(s, f, h), [fu * way, 0, fv * way], w, height, paint);
    },
  };
}

const chair = (t: Frame, s: number, f: number, seat: Paint): void => {
  t.box(s - 0.22, s + 0.22, f - 0.2, f + 0.2, 0.4, 0.46, seat);
  t.box(s - 0.22, s + 0.22, f - 0.24, f - 0.19, 0.46, 0.85, seat);
  t.box(s - 0.2, s + 0.2, f - 0.18, f + 0.18, 0, 0.4, STEEL);
};
const top = (t: Frame, w: number, d: number, h: number, paint: Paint): void => {
  t.box(-w / 2, w / 2, -d / 2, d / 2, h - 0.05, h, paint);
  for (const s of [-w / 2 + 0.05, w / 2 - 0.1])
    t.box(s, s + 0.05, -d / 2 + 0.05, d / 2 - 0.05, 0, h - 0.05, STEEL);
};
const pot = (t: Frame, size: number, tall: number): void => {
  t.box(-size / 3, size / 3, -size / 3, size / 3, 0, 0.4, CLAY);
  t.box(-size / 2, size / 2, -size / 4, size / 4, 0.5, tall * 0.7, GREEN);
  t.box(-size / 4, size / 4, -size / 2, size / 2, 0.55, tall * 0.85, LEAF);
  t.box(-size / 3, size / 3, -size / 3, size / 3, 0.7, tall, GREEN);
};

function drawers(pictures: Pictures): Record<ItemKind, (t: Frame, n: number) => void> {
  const books = { color: [1, 1, 1] as const, region: pictures.books };
  const screen = { color: [1, 1, 1] as const, region: pictures.screen, glow: true };
  return {
    desk(t, n) {
      top(t, 1.2, 0.55, 0.74, WOOD);
      for (const s of [-0.3, 0.3]) {
        chair(t, s, -0.55, SEATS[(n >> 2) % 4]!);
        t.box(
          s - 0.12,
          s + 0.12,
          -0.12,
          0.15,
          0.74,
          0.76,
          (n + s * 10) % 3 ? PAPER : SEATS[n % 4]!,
        );
      }
    },
    computer(t, n) {
      top(t, 1.2, 0.65, 0.74, c(0.85, 0.86, 0.88));
      t.box(-0.3, 0.3, 0.12, 0.17, 0.88, 1.24, BLACK);
      t.face(0, 0.11, 1.06, 0.54, 0.32, -1, screen);
      t.box(-0.05, 0.05, 0.14, 0.18, 0.74, 0.9, BLACK);
      t.box(-0.22, 0.22, -0.2, -0.05, 0.74, 0.77, BLACK);
      chair(t, 0, -0.55, SEATS[n % 4]!);
    },
    easel(t, n) {
      for (const s of [-0.28, 0.24]) t.box(s, s + 0.04, 0, 0.04, 0, 1.5, DARK);
      t.box(-0.32, 0.32, -0.02, 0.02, 0.8, 1.45, PAPER);
      t.face(0, -0.03, 1.12, 0.5, 0.55, -1, {
        color: [1, 1, 1],
        region: pictures.posters[[3, 2, 5, 1][n % 4]!]!,
      });
      chair(t, 0, -0.55, SEATS[n % 4]!);
    },
    table(t, n) {
      const { w, d } = t.item;
      top(t, w, d, 0.76, WOOD);
      for (const s of [-w / 2 + 0.35, w / 2 - 0.35]) {
        t.box(s - 0.12, s + 0.12, -0.1, 0.1, 0.76, 0.8, PAPER);
        t.box(s - 0.04, s + 0.04, 0.2, 0.28, 0.76, 0.9, SEATS[n % 4]!);
        if (d < 1.5) chair(t, s, -d / 2 - 0.15, SEATS[(n + 1) % 4]!);
      }
    },
    teacher(t) {
      top(t, 1.5, 0.75, 0.78, DARK);
      t.box(-0.6, -0.2, -0.1, 0.15, 0.78, 0.9, SEATS[1]!);
      t.box(0.3, 0.55, -0.2, 0.05, 0.78, 0.81, PAPER);
      chair(t, 0, -0.55, BLACK);
    },
    shelf(t) {
      const { w, d } = t.item;
      t.box(-w / 2, w / 2, -d / 2, d / 2, 0, 1.9, DARK);
      for (const way of [1, -1] as const)
        t.face(0, way * (d / 2 + 0.005), 1, w - 0.1, 1.7, way, books);
    },
    cupboard(t) {
      const { w, d } = t.item;
      t.box(-w / 2, w / 2, -d / 2, d / 2, 0, 1.8, WOOD);
      t.face(0, d / 2 + 0.005, 1.3, w - 0.15, 0.8, 1, books);
    },
    rack(t, n) {
      const w = t.item.w;
      for (const s of [-w / 2, w / 2 - 0.06]) t.box(s, s + 0.06, -0.03, 0.03, 0, 1.6, STEEL);
      t.box(-w / 2, w / 2, -0.03, 0.03, 1.55, 1.6, STEEL);
      for (let i = 0, s = -w / 2 + 0.2; s < w / 2 - 0.3; s += 0.42, i++)
        t.box(s, s + 0.3, -0.2, 0.2, 0.65 + ((i + n) % 3) * 0.1, 1.5, SEATS[(i + n) % 4]!);
    },
    lockers(t, n) {
      const paint = LOCKERS[n % 3]!;
      t.box(-0.9, 0.9, -0.22, 0.18, 0, 1.8, paint);
      for (let s = -0.9; s <= 0.91; s += 0.45)
        t.box(s - 0.008, s + 0.008, 0.18, 0.19, 0, 1.8, STEEL);
      for (let s = -0.6; s < 0.9; s += 0.45) t.box(s, s + 0.04, 0.18, 0.21, 0.95, 1.1, BLACK);
    },
    bench(t) {
      const w = t.item.w;
      t.box(-w / 2, w / 2, -0.2, 0.2, 0.4, 0.47, WOOD);
      for (const s of [-w / 2 + 0.1, w / 2 - 0.16]) t.box(s, s + 0.06, -0.18, 0.18, 0, 0.4, STEEL);
    },
    plant: t => pot(t, t.item.w, 1.3),
    tree(t) {
      t.box(-0.5, 0.5, -0.5, 0.5, 0, 0.5, c(0.66, 0.6, 0.52));
      t.box(-0.06, 0.06, -0.06, 0.06, 0.5, 1.7, DARK);
      t.box(-0.55, 0.55, -0.35, 0.35, 1.5, 2.2, GREEN);
      t.box(-0.35, 0.35, -0.55, 0.55, 1.65, 2.4, LEAF);
      t.box(-0.25, 0.25, -0.25, 0.25, 2.2, 2.75, GREEN);
    },
    globe(t) {
      const size = t.item.w;
      t.box(-0.25, 0.25, -0.25, 0.25, 0, 0.7, DARK);
      for (const [r, y0, y1] of [
        [0.3, 0.72, 0.84],
        [0.42, 0.84, 1.2],
        [0.3, 1.2, 1.32],
      ] as const)
        t.box(-r * size, r * size, -r * size, r * size, y0, y1, c(0.25, 0.55, 0.85));
      t.box(-0.45 * size, 0.1, -0.2 * size, 0.43 * size, 0.95, 1.12, LEAF);
    },
    piano(t) {
      const w = t.item.w;
      t.box(-w / 2, w / 2, -0.3, 0.1, 0, 1.2, BLACK);
      t.box(-w / 2, w / 2, 0.1, 0.35, 0.68, 0.74, BLACK);
      t.box(-w / 2 + 0.08, w / 2 - 0.08, 0.14, 0.32, 0.74, 0.76, PAPER);
    },
    sofa(t) {
      const w = t.item.w;
      t.box(-w / 2, w / 2, -0.45, 0.45, 0, 0.42, SEATS[0]!);
      t.box(-w / 2, w / 2, -0.45, -0.25, 0.42, 0.95, SEATS[0]!);
    },
    counter(t) {
      const w = t.item.w;
      t.box(-w / 2, w / 2, -0.35, 0.35, 0, 1, c(0.9, 0.92, 0.95));
      t.box(-w / 2, w / 2, -0.4, 0.4, 1, 1.06, STEEL);
      for (let i = 0, s = -w / 2 + 0.3; s < w / 2 - 0.2; s += 0.6, i++)
        t.box(s, s + 0.3, -0.15, 0.15, 1.06, 1.18, i % 2 ? c(0.95, 0.75, 0.35) : CLAY);
    },
    chairs(t, n) {
      for (let s = -0.85; s <= 0.9; s += 0.57) chair(t, s, 0, SEATS[n % 2]!);
    },
    stage(t) {
      const { w, d } = t.item;
      t.box(-w / 2, w / 2, -d / 2, d / 2, 0, 0.45, WOOD);
      // Curtains at the back wall and two children's balloons.
      t.box(-w / 2, -w / 2 + 0.7, -d / 2, -d / 2 + 0.15, 0.45, 2.9, c(0.7, 0.14, 0.16));
      t.box(w / 2 - 0.7, w / 2, -d / 2, -d / 2 + 0.15, 0.45, 2.9, c(0.7, 0.14, 0.16));
      t.box(-w / 2, w / 2, -d / 2, -d / 2 + 0.18, 2.6, 2.95, c(0.6, 0.1, 0.12));
    },
    carpet(t) {
      const { w, d } = t.item;
      t.box(-w / 2, w / 2, -d / 2, d / 2, 0, 0.012, c(0.3, 0.55, 0.75));
      t.box(-w / 3, w / 3, -d / 3, d / 3, 0, 0.016, c(0.95, 0.75, 0.3));
    },
  };
}

export function furniture(pen: Pen, pictures: Pictures, from: number, to: number): void {
  const draw = drawers(pictures);
  for (let i = from; i < Math.min(to, ITEMS.length); i++) {
    const item = ITEMS[i]!;
    draw[item.kind](frame(pen, item), i);
  }
}
