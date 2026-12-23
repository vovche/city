// The parts of the package's world.json the game reads. Written by map/generator/build_world.py.

/** [x, y, z] in metres, right-handed, y up, −z north. */
export type Vec3 = [number, number, number];

export interface WorldJson {
  format: 'bell-world';
  source: { exporter: string; commit?: string };
  bounds: { min: Vec3; max: Vec3 };
  player: { radius: number; height: number };
  /** yaw in radians, 0 looks towards −z */
  spawn: { x: number; y: number; z: number; yaw: number };
  /** named places for the map; parsed by drive/city-places.ts */
  places?: unknown;
  /** border heights that continue into the fog; parsed by render/horizon.ts */
  horizon?: unknown;
  buildingIds?: unknown;
}
