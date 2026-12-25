// Parked and left cars around the helicopter as convex quads, so that it can not fly through them.
import type { CityCollision } from './city-collision';
import type { ConvexQuad } from './drive-parts';
import { quadOfCorners } from './helicopter-obstacles';

export function carQuads(
  collision: CityCollision,
  x: number,
  z: number,
  reach: number,
): ConvexQuad[] {
  const quads: ConvexQuad[] = [];
  collision.forEachCar(x, z, reach, (_source, _id, b) => {
    const corner = (u: number, v: number): [number, number] => [
      b.cx + b.ux * u * b.hu + b.vx * v * b.hv,
      b.cz + b.uz * u * b.hu + b.vz * v * b.hv,
    ];
    const quad = quadOfCorners([
      ...corner(1, 1),
      ...corner(-1, 1),
      ...corner(-1, -1),
      ...corner(1, -1),
    ]);
    if (quad) quads.push(quad);
  });
  return quads;
}
