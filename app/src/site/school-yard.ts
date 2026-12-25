// The ground of the school yard, in the school's own metres. bell's lawn is a slope: the back yard
// is level with the ground floor, the front yard 1.5 m lower, while the town's land under the site
// is flat at the front level. Cars and walkers need the slope, and a skirt brings the raised lawn
// down to the land around it. Pure math.

/** Where the lawn of the model ends. */
export const YARD = { x0: -60, x1: 60, z0: -70, z1: 40 };
/** The slope between the level back yard and the level front yard. */
export const SLOPE = { z0: -16, z1: 12.84 };
export const BACK_Y = 0;
export const FRONT_Y = -1.5;
export const SKIRT_M = 12;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Height of the lawn or its skirt at (lx, lz); null beyond the skirt. */
export function yardHeight(lx: number, lz: number): number | null {
  const x = clamp(lx, YARD.x0, YARD.x1);
  const z = clamp(lz, YARD.z0, YARD.z1);
  const out = Math.hypot(lx - x, lz - z);
  if (out > SKIRT_M) return null;
  const down = clamp((z - SLOPE.z0) / (SLOPE.z1 - SLOPE.z0), 0, 1);
  const lawn = BACK_Y + (FRONT_Y - BACK_Y) * down;
  return FRONT_Y + (lawn - FRONT_Y) * (1 - out / SKIRT_M);
}
