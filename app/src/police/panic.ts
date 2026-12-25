// Shooting frightens the town round it: passers-by run or cower, drivers stop or speed away. It
// ends a while after the last shot. Pure.

export const PANIC_RADIUS_M = 200;
/** Quiet this long after the last shot, people calm down, s. */
export const PANIC_CALM_S = 8;

export interface Panic {
  shot(x: number, z: number): void;
  /** One step; where the shooting is, null when the town is calm. */
  step(dt: number): { x: number; z: number } | null;
}

export function createPanic(): Panic {
  const at = { x: 0, z: 0 };
  let leftS = 0;
  return {
    shot(x, z) {
      at.x = x;
      at.z = z;
      leftS = PANIC_CALM_S;
    },
    step(dt) {
      leftS = Math.max(0, leftS - dt);
      return leftS > 0 ? at : null;
    },
  };
}
