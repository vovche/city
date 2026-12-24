// The footprint of a thing as an oriented box: along its longest side.
import type { GroundBox } from '../drive/city-collision';
import type { Soup } from './prop-pieces';

/** Thinnest footprint, half, m: a fence panel is a sheet without thickness. */
const MIN_HALF_M = 0.06;

/** `below`: only corners lower than this count, so lamp arms and wires do not stop cars, m. */
export function footprint(
  parts: readonly { soup: Soup; triangles: readonly number[] }[],
  below: number,
): GroundBox | null {
  let longest = 0;
  let ux = 1;
  let uz = 0;
  const low = (y: number): boolean => y <= below;
  for (const { soup, triangles } of parts)
    for (const t of triangles)
      for (let side = 0; side < 3; side++) {
        const a = soup.indices[t * 3 + side]! * 3;
        const b = soup.indices[t * 3 + ((side + 1) % 3)]! * 3;
        if (!low(soup.positions[a + 1]!) || !low(soup.positions[b + 1]!)) continue;
        const dx = soup.positions[b]! - soup.positions[a]!;
        const dz = soup.positions[b + 2]! - soup.positions[a + 2]!;
        const length = Math.hypot(dx, dz);
        if (length <= longest) continue;
        longest = length;
        ux = dx / length;
        uz = dz / length;
      }
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const { soup, triangles } of parts)
    for (const t of triangles)
      for (let c = t * 3; c < t * 3 + 3; c++) {
        const p = soup.indices[c]! * 3;
        if (!low(soup.positions[p + 1]!)) continue;
        const x = soup.positions[p]!;
        const z = soup.positions[p + 2]!;
        const u = x * ux + z * uz;
        const v = z * ux - x * uz;
        minU = Math.min(minU, u);
        maxU = Math.max(maxU, u);
        minV = Math.min(minV, v);
        maxV = Math.max(maxV, v);
      }
  if (minU === Infinity) return null;
  const u = (minU + maxU) / 2;
  const v = (minV + maxV) / 2;
  return {
    cx: u * ux - v * uz,
    cz: u * uz + v * ux,
    ux,
    uz,
    vx: -uz,
    vz: ux,
    hu: Math.max((maxU - minU) / 2, MIN_HALF_M),
    hv: Math.max((maxV - minV) / 2, MIN_HALF_M),
  };
}
