// Line of sight on the ground plane: buildings hide. Pure.

/** Distance between two looks along the line, m. */
const STEP_M = 1.5;

export function clearLine(
  blocked: (x: number, z: number) => boolean,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): boolean {
  const far = Math.hypot(bx - ax, bz - az);
  const steps = Math.ceil(far / STEP_M);
  for (let i = 1; i < steps; i++) {
    if (blocked(ax + ((bx - ax) * i) / steps, az + ((bz - az) * i) / steps)) return false;
  }
  return true;
}
