// Readiness of the respawn destination in the streamed city.
import type { NearProbe } from '../drive/city-collision';

/** The street seen around the spawn must be there too, not only the tile under the feet, m. */
const RESPAWN_VIEW_M = 60;
const OFFSETS = [-RESPAWN_VIEW_M, 0, RESPAWN_VIEW_M] as const;

/** True when every tile around (x, z) is published in full detail; `near` is null without streaming. */
export function respawnGroundReady(near: NearProbe | null, x: number, z: number): boolean {
  return !near || OFFSETS.every(dx => OFFSETS.every(dz => near(x + dx, z + dz)));
}
