// Where the arena stands: the island of the roundabout in the middle of the town, a few steps from
// where the game begins. Everything in it is counted from the middle of the ring. Pure.
import { boxFromPose, type GroundBox } from '../drive/city-collision';

/** Middle of the island, and the turn that shows the front of the ring to who starts the game. */
export const ARENA_AT = { x: 552.5, z: 337.9, yaw: 0.845 } as const;
/** The floor of the ring over the grass, and how far the ring and its canvas go, m. */
export const FLOOR_M = 0.62;
export const CANVAS_HALF_M = 3.95;
/** Where the ropes hang, m. */
export const ROPES_HALF_M = 3.62;
/** The stands along the four sides: first row, depth of a row, its rise, and half the width, m. */
export const STANDS = { fromM: 5.75, rows: 3, rowM: 0.78, firstM: 0.14, riseM: 0.24, halfM: 3.5 };
/** The legs of the light frame, over the corners, m. */
export const LEG_M = 4.75;
/** Collider numbers of the arena; no other solid of the running game uses them. */
export const ARENA_SOLIDS = { from: 900_300, count: 9 } as const;
/** How near the walker comes to be invited, m from the middle. */
export const INVITE_M = 9.6;
const LEG_HALF_M = 0.22;

const [SIN, COS] = [Math.sin(ARENA_AT.yaw), Math.cos(ARENA_AT.yaw)];
/** From the ring, x across and z along it, to the town. */
export const fromRing = (x: number, z: number): { x: number; z: number } => ({
  x: ARENA_AT.x + x * COS + z * SIN,
  z: ARENA_AT.z - x * SIN + z * COS,
});

/** Middle of a side of the ring at `away` from its middle; 0 = +z, then round by +x. */
export const sideAt = (side: number, away: number, along = 0): { x: number; z: number } => {
  const turn = (side * Math.PI) / 2;
  const [s, c] = [Math.round(Math.sin(turn)), Math.round(Math.cos(turn))];
  return { x: s * away + c * along, z: c * away - s * along };
};

/** What a walker and a car cannot pass: the ring, the stands, the legs of the frame. */
export function arenaSolids(): GroundBox[] {
  const box = (x: number, z: number, halfX: number, halfZ: number): GroundBox => {
    const at = fromRing(x, z);
    // `boxFromPose` takes the half along the way first, and a yaw that looks to -z.
    return boxFromPose(at.x, at.z, ARENA_AT.yaw, halfZ, halfX);
  };
  const deep = (STANDS.rows * STANDS.rowM) / 2;
  const boxes = [box(0, 0, CANVAS_HALF_M, CANVAS_HALF_M)];
  for (let side = 0; side < 4; side++) {
    const at = sideAt(side, STANDS.fromM + deep - STANDS.rowM / 2);
    boxes.push(
      side % 2 ? box(at.x, at.z, deep, STANDS.halfM) : box(at.x, at.z, STANDS.halfM, deep),
    );
  }
  for (const x of [-LEG_M, LEG_M])
    for (const z of [-LEG_M, LEG_M]) boxes.push(box(x, z, LEG_HALF_M, LEG_HALF_M));
  return boxes;
}
