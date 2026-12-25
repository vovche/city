// Over the central square: walls above the four arches, the four corner triangles with painted
// medallions that turn the square into an octagon, the drum with eight windows, the pale blue
// cloister vault with yellow ribs and the lantern.
import { add, cross, dot, scale, sub, unit, type Builder, type Paint } from './builder';
import type { Vec } from './light';
import type { Pictures } from './pictures';
import { BAY } from './plan';
import { CREAM, DOME_BLUE, MOULDING, OCHRE, RIB } from './palette';
import { relief } from './walls';
import { armHeight } from './vaults';
import { wall } from './walls';

/** Bottom tip of the corner triangles. */
const PENDANT_Y = 13.5;
export const DRUM_Y = 20.3;
const DRUM_TOP = 27.4;
const VAULT_TOP = 33.6;
export const LANTERN_TOP = 37.2;
const LANTERN_R = 0.95;
/** Half of one side of the octagon whose faces lie on the square's sides. */
const SIDE = BAY * Math.tan(Math.PI / 8);

/** Corner k of an octagon of apothem `a`: faces look along the axes and the diagonals. */
const corner = (a: number, k: number, y: number): Vec => {
  const angle = (k + 0.5) * (Math.PI / 4);
  const r = a / Math.cos(Math.PI / 8);
  return [Math.cos(angle) * r, y, Math.sin(angle) * r];
};

/** A ring of eight faces between two octagons, looking inwards. */
function ring(
  builder: Builder,
  a0: number,
  y0: number,
  a1: number,
  y1: number,
  paint: Paint,
): void {
  for (let k = 0; k < 8; k++) {
    const p = [corner(a0, k, y0), corner(a0, k + 1, y0), corner(a1, k, y1), corner(a1, k + 1, y1)];
    let n = unit(cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!)));
    if (dot(n, [-p[0]![0], 0, -p[0]![2]]) < 0 && dot(n, [0, -1, 0]) <= 0) n = scale(n, -1);
    builder.sheet(
      (s, t) => {
        const low = add(p[0]!, scale(sub(p[1]!, p[0]!), s));
        const high = add(p[2]!, scale(sub(p[3]!, p[2]!), s));
        return { p: add(low, scale(sub(high, low), t)), n };
      },
      5,
      builder.steps(Math.hypot(...sub(p[2]!, p[0]!)), 0.8),
      paint,
    );
  }
}

/** Height of the wall above an arch at `z` across it: up to the slanted edge of the corner. */
const edgeTop = (z: number): number =>
  Math.abs(z) <= SIDE
    ? DRUM_Y
    : PENDANT_Y + ((BAY - Math.abs(z)) / (BAY - SIDE)) * (DRUM_Y - PENDANT_Y);

/** The columns of the vault below, so that the edges meet, and the two kinks of the top edge. */
const COLUMNS = [...Array.from({ length: 13 }, (_, i) => -BAY + (BAY * i) / 6), -SIDE, SIDE].sort(
  (a, b) => a - b,
);

export function dome(builder: Builder, pictures: Pictures): void {
  builder.room('nave');
  const sides: { n: readonly [number, number]; at: (z: number, y: number) => Vec }[] = [
    { n: [-1, 0], at: (z, y) => [BAY, y, z] },
    { n: [1, 0], at: (z, y) => [-BAY, y, z] },
    { n: [0, -1], at: (z, y) => [z, y, BAY] },
    { n: [0, 1], at: (z, y) => [z, y, -BAY] },
  ];
  for (const side of sides) {
    for (let i = 1; i < COLUMNS.length; i++)
      builder.sheet(
        (s, t) => {
          const z = COLUMNS[i - 1]! + (COLUMNS[i]! - COLUMNS[i - 1]!) * s;
          const low = armHeight(z);
          const high = Math.max(low, edgeTop(z));
          return { p: side.at(z, low + (high - low) * t), n: [side.n[0], 0, side.n[1]] };
        },
        1,
        10,
        CREAM,
      );
    // A white moulding round the arch and a cartouche over it.
    const arc: Vec[] = Array.from({ length: 25 }, (_, i) => {
      const z = -BAY + (2 * BAY * i) / 24;
      const p = side.at(z, armHeight(z) + 0.08);
      return [p[0] + side.n[0] * 0.06, p[1], p[2] + side.n[1] * 0.06];
    });
    builder.tube(arc, 0.11, MOULDING);
    relief(builder, side.at(0, 18.55), side.n, 3.4, 1.5, {
      color: [1, 1, 1],
      region: pictures.crest,
    });
  }
  let medal = 0;
  for (const su of [-1, 1])
    for (const sv of [-1, 1]) {
      const tip: Vec = [su * BAY, PENDANT_Y, sv * BAY];
      const a: Vec = [su * BAY, DRUM_Y, sv * SIDE];
      const b: Vec = [su * SIDE, DRUM_Y, sv * BAY];
      let n = unit(cross(sub(a, tip), sub(b, tip)));
      if (dot(n, [-su, 0, -sv]) < 0) n = scale(n, -1);
      builder.sheet(
        (s, t) => {
          const high = add(a, scale(sub(b, a), s));
          return { p: add(tip, scale(sub(high, tip), t)), n };
        },
        8,
        10,
        OCHRE,
      );
      for (const edge of [a, b])
        builder.tube([add(tip, scale(n, 0.05)), add(edge, scale(n, 0.05))], 0.07, MOULDING);
      // The round picture, flat on the slope.
      const middle = add(
        add(tip, scale(sub(add(scale(a, 0.5), scale(b, 0.5)), tip), 0.64)),
        scale(n, 0.08),
      );
      const right = unit(cross([0, 1, 0], n));
      const up = unit(cross(n, right));
      const picture = (size: number, lift: number, paint: Paint): void => {
        const o = add(add(middle, scale(n, lift)), scale(add(right, up), -size / 2));
        builder.face(o, scale(right, size), scale(up, size), paint, 0.4);
      };
      picture(2.3, 0, { color: [1, 1, 1], region: pictures.crest });
      picture(1.45, 0.03, { color: [1, 1, 1], region: pictures.medals[medal++]! });
    }

  // Stepped cornice with its row of drops.
  ring(builder, BAY, DRUM_Y, BAY - 0.3, DRUM_Y + 0.15, MOULDING);
  ring(builder, BAY - 0.3, DRUM_Y + 0.15, BAY - 0.3, DRUM_Y + 0.45, MOULDING);
  ring(builder, BAY - 0.3, DRUM_Y + 0.45, BAY, DRUM_Y + 0.6, MOULDING);
  for (let k = 0; k < 8; k++) {
    const [a, b] = [corner(BAY - 0.06, k, DRUM_Y), corner(BAY - 0.06, k + 1, DRUM_Y)];
    for (let i = 0; i < 9; i++) {
      const p = add(a, scale(sub(b, a), (i + 0.5) / 9));
      builder.lathe(
        p,
        [
          [0, -0.3],
          [0.09, -0.22],
          [0.04, 0],
        ],
        MOULDING,
        5,
      );
    }
  }
  drumWindows(builder, pictures);
  vault(builder);
  lantern(builder, pictures);
}

function drumWindows(builder: Builder, pictures: Pictures): void {
  const base = DRUM_Y + 0.6;
  for (let k = 0; k < 8; k++) {
    const [a, b] = [corner(BAY, k, 0), corner(BAY, k + 1, 0)];
    // A larger angle first keeps the room on the right of the wall.
    const from = [a[0], a[2]] as const;
    const to = [b[0], b[2]] as const;
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const window = {
      at: length / 2,
      half: 0.65,
      y0: base + 0.9,
      y1: base + 4.3,
      arch: 0.65,
      depth: 0.6,
      glass: pictures.window,
    };
    wall(builder, {
      from,
      to,
      base,
      dado: 0,
      paint: CREAM,
      height: () => DRUM_TOP,
      holes: [window],
    });
    const middle = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2] as const;
    const inward = [-middle[0] / BAY, -middle[1] / BAY] as const;
    // White surround of the window and the crest over it.
    const along = [(to[0] - from[0]) / length, (to[1] - from[1]) / length] as const;
    const point = (d: number, y: number): Vec => [
      middle[0] + along[0] * d + inward[0] * 0.05,
      y,
      middle[1] + along[1] * d + inward[1] * 0.05,
    ];
    const head = window.y1 - window.arch;
    const frame = Array.from({ length: 13 }, (_, i) => {
      const angle = Math.PI - (Math.PI * i) / 12;
      return point(0.78 * Math.cos(angle), head + 0.78 * Math.sin(angle));
    });
    builder.tube(
      [point(-0.78, window.y0), ...frame, point(0.78, window.y0), point(-0.78, window.y0)],
      0.11,
      MOULDING,
    );
    relief(builder, [middle[0], window.y1 + 0.75, middle[1]], inward, 1.9, 0.75, {
      color: [1, 1, 1],
      region: pictures.crest,
    });
    builder.tube([corner(BAY - 0.05, k, base), corner(BAY - 0.05, k, DRUM_TOP)], 0.1, MOULDING);
  }
  ring(builder, BAY, DRUM_TOP, BAY - 0.18, DRUM_TOP + 0.2, MOULDING);
  ring(builder, BAY - 0.18, DRUM_TOP + 0.2, BAY, DRUM_TOP + 0.35, MOULDING);
}

const vaultAt = (t: number): [number, number] => [
  LANTERN_R + (BAY - LANTERN_R) * Math.cos((t * Math.PI) / 2),
  DRUM_TOP + 0.35 + (VAULT_TOP - DRUM_TOP - 0.35) * Math.sin((t * Math.PI) / 2),
];

function vault(builder: Builder): void {
  const steps = 9;
  for (let i = 0; i < steps; i++) {
    const [a0, y0] = vaultAt(i / steps);
    const [a1, y1] = vaultAt((i + 1) / steps);
    ring(builder, a0, y0, a1, y1, DOME_BLUE);
  }
  for (let k = 0; k < 8; k++) {
    const rib = Array.from({ length: steps + 1 }, (_, i) => {
      const [a, y] = vaultAt(i / steps);
      return corner(a - 0.04, k, y);
    });
    builder.tube(rib, 0.09, RIB);
    // The scalloped foot of each web.
    const [a, b] = [
      corner(BAY - 0.08, k, DRUM_TOP + 0.4),
      corner(BAY - 0.08, k + 1, DRUM_TOP + 0.4),
    ];
    const lune = Array.from({ length: 11 }, (_, i): Vec => {
      const t = i / 10;
      const lift = Math.sin(Math.PI * t) * 1.15;
      const p = add(a, scale(sub(b, a), t));
      const inset = 1 - (lift * 0.14) / BAY;
      return [p[0] * inset, p[1] + lift, p[2] * inset];
    });
    builder.tube(lune, 0.09, MOULDING);
  }
}

function lantern(builder: Builder, pictures: Pictures): void {
  ring(builder, LANTERN_R, VAULT_TOP, LANTERN_R - 0.1, VAULT_TOP + 0.2, MOULDING);
  ring(builder, LANTERN_R - 0.1, VAULT_TOP + 0.2, LANTERN_R, VAULT_TOP + 0.5, MOULDING);
  ring(builder, LANTERN_R, VAULT_TOP + 0.5, LANTERN_R, LANTERN_TOP, CREAM);
  for (let k = 0; k < 8; k++) {
    const [a, b] = [corner(LANTERN_R - 0.02, k, 0), corner(LANTERN_R - 0.02, k + 1, 0)];
    const o = add(a, scale(sub(b, a), 0.18));
    builder.face(
      [o[0], VAULT_TOP + 0.9, o[2]],
      scale(sub(b, a), 0.64),
      [0, LANTERN_TOP - VAULT_TOP - 1.3, 0],
      { color: [1, 1, 1], region: pictures.window, glow: true },
      0.5,
    );
  }
  ring(builder, LANTERN_R, LANTERN_TOP, 0.02, LANTERN_TOP + 0.5, DOME_BLUE);
}
