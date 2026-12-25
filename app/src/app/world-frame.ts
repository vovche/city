// Global double-precision world coordinates versus the small render-space frame used by the GPU.
// A single Okhtyrka pack keeps shift (0, 0), so today's behaviour is unchanged; country-scale
// packs get a streaming origin shift that rebases when the camera travels far from it.

export interface WorldFrame {
  /** Global coordinates of the render origin, metres. */
  originX: number;
  originZ: number;
}

/** Distance from the current render origin at which the frame should be rebased, m. */
export const REBASE_DISTANCE_M = 4000;

export const createWorldFrame = (originX = 0, originZ = 0): WorldFrame => ({ originX, originZ });

/** Global coordinates → render space (what tiles, colliders, actors and the camera use). */
export const toRender = (frame: WorldFrame, x: number, z: number): { x: number; z: number } => ({
  x: x - frame.originX,
  z: z - frame.originZ,
});

/** Render space → double-precision global coordinates. */
export const toGlobal = (frame: WorldFrame, x: number, z: number): { x: number; z: number } => ({
  x: x + frame.originX,
  z: z + frame.originZ,
});

/** A new frame around the given global point when the camera left the current one; null otherwise. */
export function rebaseIfNeeded(
  frame: WorldFrame,
  cameraGlobalX: number,
  cameraGlobalZ: number,
  distanceM = REBASE_DISTANCE_M,
): WorldFrame | null {
  if (Math.hypot(cameraGlobalX - frame.originX, cameraGlobalZ - frame.originZ) <= distanceM) {
    return null;
  }
  return { originX: cameraGlobalX, originZ: cameraGlobalZ };
}

/** Local coordinates inside a pack anchor (tile/pack data) → global metres. */
export const localToGlobal = (
  anchor: { x: number; z: number },
  localX: number,
  localZ: number,
): { x: number; z: number } => ({ x: anchor.x + localX, z: anchor.z + localZ });
