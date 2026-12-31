// The summer cafés come after the streets: nothing that stood in the streets before moves or changes its paint.
import { squareTentSeed } from './appearance';
import { putNear, SQUARES } from './places';
import { SOFT, SOFT_OR_PAVED, type Site } from './site';

/** Armiiska street 6: a green tent, a low fence along the pavement and two spruces beside them. */
const ARMIISKA = {
  at: [281.6, 904.9],
  yaw: 2.955,
  /** Middles of the sections from the tent on, and how far the fence stands before it, m. */
  fence: [4.1, 6.51, 8.92, 11.33, 13.74],
  ahead: 2.1,
} as const;
/** The house behind the tent and the pole under the wires before it: along and forward, m. */
const HOUSE = { along: 1.6, front: -7.05 } as const;
const POLE = { along: -2.29, front: 4.05 } as const;
/** The kvass barrel: its tap looks at the tables, and there is room to walk around it. */
const BARREL = { along: -5.4, front: 1.2 } as const;
/** The foundation of the house is made for this much of a slope, m. */
const HOUSE_SLOPE_M = 0.7;
/** Sections all but touch. */
const TOUCH_M = 0;
/** The seed that leaves a tent in the first paint of its model. */
const GREEN_SEED = 0;
const SLOPE_M = 0.45;

export function furnishCafes(site: Site): void {
  const { at, yaw, fence, ahead } = ARMIISKA;
  // Along the street to the east, and forward to the pavement.
  const [ux, uz] = [-Math.cos(yaw), Math.sin(yaw)];
  const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
  const spot = (name: string, along: number, front: number) => ({
    name,
    x: at[0] + ux * along + fx * front,
    z: at[1] + uz * along + fz * front,
    // The post of a section is at its left end, seen from the lawn.
    yaw: yaw + Math.PI,
  });
  const group = [
    { ...spot('summer-tent', 0, 0), yaw },
    ...fence.map(along => spot('brick-fence', along, ahead)),
    spot('brick-post', fence.at(-1)! + 1.44, ahead),
  ];
  if (!site.putGroup(group, SOFT, TOUCH_M, SLOPE_M))
    throw new Error('The café of Armiiska street does not fit');
  site.rows['summer-tent']!.at(-1)![4] = GREEN_SEED;
  // One tent on every square where people wait and meet.
  SQUARES.forEach(({ at: middle, from, reach }, n) => {
    const placed = putNear(site, 'summer-tent', middle, {
      from,
      reach,
      yaw: 'middle',
      kinds: SOFT_OR_PAVED,
      seed: n / SQUARES.length,
    });
    if (placed) site.rows['summer-tent']!.at(-1)![4] = squareTentSeed(middle);
  });
  for (const [name, { along, front }] of [
    ['brick-cafe', HOUSE],
    ['concrete-pole', POLE],
    ['kvass-trailer', BARREL],
  ] as const) {
    const { x, z } = spot(name, along, front);
    if (!site.put(name, x, z, yaw, SOFT, TOUCH_M, HOUSE_SLOPE_M))
      throw new Error(`${name} does not fit in Armiiska street`);
  }
}
