// Things people carry. The hand is at the origin, y is up whatever the arm does, +z is ahead.
import { ANCHOR_BASE, REGION } from '../../../src/render/avatars/crowd-format';
import {
  add,
  ellipsoid,
  grid,
  join,
  lathe,
  ring,
  rigid,
  softBox,
  transform,
  tube,
  type Piece,
  type Vec3,
} from './mesh-kit';

/** Rewritten to the hand that holds it when the piece is put into the index list. */
const held = rigid(ANCHOR_BASE);
const paint = (region: number) => ({ skin: held, region });

function shoppingBag(): Piece {
  const bag = softBox([0, -0.36, 0], [0.13, 0.3, 0.27], paint(REGION.prop));
  const label = softBox([0, -0.36, 0], [0.136, 0.12, 0.14], paint(REGION.propTrim));
  const handle = (x: number): Piece =>
    tube(
      [
        [x, -0.22, -0.08],
        [x * 0.3, -0.02, -0.03],
        [x * 0.3, -0.02, 0.03],
        [x, -0.22, 0.08],
      ],
      [0.007, 0.007, 0.007, 0.007],
      4,
      paint(REGION.propTrim),
    );
  return join(bag, label, handle(0.045), handle(-0.045));
}

/** Groceries: a paper bag with a loaf and greens. */
function groceries(): Piece {
  const loaf = (x: number, z: number, lean: number): Piece =>
    tube(
      [
        [x, -0.2, z],
        [x + lean, 0.12, z],
      ],
      [0.034, 0.03],
      6,
      paint(REGION.straw),
    );
  const greens = [0, 1, 2].map(i =>
    ellipsoid(
      [-0.02 + i * 0.025, 0.02 + i * 0.02, -0.06],
      [0.03, 0.09, 0.03],
      5,
      3,
      paint(REGION.leaf),
    ),
  );
  const bag = softBox([0, -0.2, 0], [0.17, 0.32, 0.26], paint(REGION.paper));
  return transform(join(bag, loaf(0.02, 0.06, 0.05), loaf(-0.03, 0.02, -0.03), ...greens), p =>
    add(p, [0, 0.02, 0.06]),
  );
}

function bouquet(): Piece {
  const wrap = lathe(
    [0, 0, 0.02],
    [
      [0.2, 0.1],
      [0.05, 0.055],
      [-0.12, 0.02],
      [-0.13, 0],
    ],
    9,
    paint(REGION.paper),
  );
  const colors = [REGION.prop, REGION.propTrim, REGION.accent, REGION.prop, REGION.paper];
  const flowers = Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4;
    const r = 0.028 * Math.sqrt(i);
    return ellipsoid(
      [Math.cos(a) * r, 0.25 - r * 0.45, 0.02 + Math.sin(a) * r],
      [0.04, 0.034, 0.04],
      6,
      3,
      paint(colors[i % colors.length]!),
    );
  });
  const leaves = Array.from({ length: 5 }, (_, i) => {
    const a = i * 1.26;
    return ellipsoid(
      [Math.cos(a) * 0.09, 0.2, 0.02 + Math.sin(a) * 0.09],
      [0.035, 0.05, 0.035],
      5,
      2,
      paint(REGION.leaf),
    );
  });
  return join(wrap, ...flowers, ...leaves);
}

function phone(): Piece {
  const body = softBox([0, 0.05, 0.02], [0.074, 0.15, 0.012], paint(REGION.dark));
  // The screen looks back at the face.
  const screen = softBox([0, 0.052, 0.013], [0.064, 0.13, 0.008], paint(REGION.eyeWhite));
  const tilt = 0.6;
  return transform(join(body, screen), ([x, y, z]) => [
    x,
    y * Math.cos(tilt) - z * Math.sin(tilt),
    y * Math.sin(tilt) + z * Math.cos(tilt),
  ]);
}

function iceCream(): Piece {
  const cone = lathe(
    [0, 0, 0.02],
    [
      [0.06, 0.034],
      [-0.07, 0.004],
      [-0.071, 0],
    ],
    8,
    paint(REGION.straw),
  );
  return join(
    cone,
    ellipsoid([0, 0.085, 0.02], [0.044, 0.044, 0.044], 8, 5, paint(REGION.prop)),
    ellipsoid([0, 0.135, 0.02], [0.034, 0.034, 0.034], 7, 4, paint(REGION.paper)),
  );
}

function balloon(): Piece {
  const top: Vec3 = [0, 1.02, -0.05];
  return join(
    tube(
      [
        [0, -0.03, 0],
        [0.02, 0.4, -0.02],
        [0, 0.8, -0.05],
      ],
      [0.004, 0.004, 0.004],
      3,
      paint(REGION.paper),
    ),
    ellipsoid(top, [0.17, 0.21, 0.17], 12, 8, paint(REGION.prop)),
    lathe(
      [0, 0.8, -0.05],
      [
        [0.03, 0.004],
        [0, 0.024],
        [0, 0],
      ],
      6,
      paint(REGION.prop),
    ),
  );
}

function umbrella(): Piece {
  const wedges = 8;
  const canopy: Piece[] = [];
  for (let i = 0; i < wedges; i++) {
    const edge = (k: number, r: number, y: number): Vec3 => {
      const a = ((i + k) / wedges) * Math.PI * 2;
      return [Math.sin(a) * r, y, Math.cos(a) * r];
    };
    const rows = [
      [0, 0.9],
      [0.2, 0.86],
      [0.4, 0.75],
      [0.52, 0.6],
    ].map(([r, y]) => [edge(0, r!, y!), edge(0.5, r! * 0.96, y! + 0.012), edge(1, r!, y!)]);
    canopy.push(grid(rows, false, paint(i % 2 ? REGION.prop : REGION.propTrim)));
  }
  const pole = tube(
    [
      [0, -0.1, 0],
      [0, 0.94, 0],
    ],
    [0.011, 0.008],
    5,
    paint(REGION.metal),
  );
  return join(...canopy, pole);
}

function cane(): Piece {
  return tube(
    [
      [0, 0.02, -0.09],
      [0, 0.03, 0.02],
      [0, 0, 0.05],
      [0, -0.72, 0.06],
    ],
    [0.013, 0.014, 0.013, 0.011],
    5,
    paint(REGION.dark),
  );
}

function handbag(): Piece {
  const bag = softBox([0, -0.24, 0], [0.09, 0.17, 0.23], paint(REGION.prop));
  const flap = softBox([0, -0.2, 0], [0.096, 0.07, 0.236], paint(REGION.propTrim));
  const strap = tube(
    [
      [0, -0.17, -0.09],
      [0, -0.01, -0.04],
      [0, -0.01, 0.04],
      [0, -0.17, 0.09],
    ],
    [0.009, 0.009, 0.009, 0.009],
    4,
    paint(REGION.propTrim),
  );
  return join(bag, flap, strap);
}

function ball(): Piece {
  const sphere = ellipsoid([0, -0.1, 0.03], [0.11, 0.11, 0.11], 10, 7, paint(REGION.paper));
  const spots = ring([0, -0.1, 0.03], 0.075, 0.075, 5).flatMap(([x, y, z], i) =>
    ellipsoid([x, y + (i % 2 ? 0.055 : -0.05), z], [0.036, 0.036, 0.036], 5, 3, paint(REGION.dark)),
  );
  return join(sphere, ...spots);
}

export const PROPS: Record<string, () => Piece> = {
  shoppingBag,
  groceries,
  bouquet,
  phone,
  iceCream,
  balloon,
  umbrella,
  cane,
  handbag,
  ball,
};
