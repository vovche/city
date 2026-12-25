// The one Cybertruck of the town: waits by the road next to the place the game starts at.
import { boxFromPose, carHalfExtents } from '../drive/city-collision';
import { findSafeLandingSpot } from '../drive/city-places';
import { CYBERTRUCK_MODEL } from '../drive/water-rules';
import type { Session } from './session';

/** Its place from the driving spawn of the map, m east and south. */
const FROM_SPAWN = { x: 14, z: -10 };
/** Free space it looks for, m. */
const CLEAR_M = 3.2;

/** Parks it once the ground round the spot is loaded; call every frame. */
export function createCybertruck(s: Session): () => void {
  let parked = false;
  return () => {
    const { fleet, collision, surface, surfaceIndex } = s;
    if (parked || !fleet || !collision || !surface) return;
    const { spawn } = surface;
    const near = { x: spawn.x + FROM_SPAWN.x, z: spawn.z + FROM_SPAWN.z };
    // Before the tile is there, the road height is unknown.
    if (surfaceIndex.heightAt(near.x, near.z) === null) return;
    const spot = findSafeLandingSpot(near.x, near.z, collision, CLEAR_M, spawn.yaw);
    const y = surfaceIndex.heightAt(spot.x, spot.z) ?? collision.walkHeight(spot.x, spot.z);
    parked = true;
    const mesh = fleet.createMesh('van', 0, CYBERTRUCK_MODEL);
    const car = fleet.park({
      kind: 'van',
      paint: 0,
      model: CYBERTRUCK_MODEL,
      mesh,
      x: spot.x,
      y,
      z: spot.z,
      yaw: spot.yaw,
    });
    const { halfLength, halfWidth } = carHalfExtents('van');
    collision.addRuntime(car.id, boxFromPose(car.x, car.z, car.yaw, halfLength, halfWidth));
    console.info(`cybertruck at ${car.x.toFixed(0)},${car.z.toFixed(0)}`);
  };
}
