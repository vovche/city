// The boards of the winter rink and the low stands beside it stop cars and walkers.
import { boxFromPose, type CityCollision } from '../drive/city-collision';
import { onRink, rinkEdge, TERRACE } from '../render/hockey/rink-shape';
import type { StadiumBuild } from '../render/stadium-build';

/** After the number of the winter fir; no other runtime collider is as high. */
const FIRST_ID = 900_100;
const HALF_WALL_M = 0.14;
/** Every so many points of the edge are one wall. */
const STEP = 2;

export function hockeyWalls(build: StadiumBuild, collision: CityCollision | null) {
  const edge = rinkEdge(HALF_WALL_M);
  const turn = build.mesh.rotation.y;
  const boxes: Parameters<CityCollision['setSolid']>[1][] = [];
  const wall = (x: number, z: number, angle: number, half: number, thick: number): void => {
    const at = build.point(x, z);
    // `boxFromPose` measures its length along −z of the pose.
    boxes.push(boxFromPose(at.x, at.z, turn - angle - Math.PI / 2, half, thick));
  };
  for (let i = 0; i < edge.length; i += STEP) {
    const a = edge[i]!;
    const b = edge[(i + STEP) % edge.length] ?? edge[0]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    wall((a.x + b.x) / 2, (a.z + b.z) / 2, Math.atan2(b.z - a.z, b.x - a.x), long / 2, HALF_WALL_M);
  }
  const deep = (TERRACE.rows * TERRACE.step) / 2;
  for (const side of [-1, 1])
    wall(0, side * (TERRACE.from - TERRACE.step / 2 + deep), 0, TERRACE.half, deep);

  let stands = false;
  const remove = (): void => {
    if (stands) boxes.forEach((_, i) => collision?.removeSolid(FIRST_ID + i));
    stands = false;
  };
  return {
    /** Whoever is on the pitch when the rink appears walks out first: nobody is locked in. */
    keep(player: { x: number; z: number } | null | undefined): void {
      if (stands || !collision) return;
      if (player) {
        const dx = player.x - build.mesh.position.x;
        const dz = player.z - build.mesh.position.z;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const [x, z] = [dx * c - dz * s, dx * s + dz * c];
        const terrace = Math.abs(x) < TERRACE.half + 1 && Math.abs(z) < TERRACE.from + 2 * deep + 1;
        if (onRink(x, z, 1) || terrace) return;
      }
      stands = true;
      boxes.forEach((box, i) => collision.setSolid(FIRST_ID + i, box));
    },
    remove,
  };
}
