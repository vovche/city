// Where the third-person camera may go: clear of walls, under the ceiling of the player's floor.
import { clipCameraBy } from '../indoor/view';
import { CEILING, ENTRANCE, HALL, ROOF, STOREY, VOID, toLocal, within } from './plan';
import { solidAt } from './walkable';

const MARGIN_M = 0.2;

/** `ground` is the world height of the ground floor. */
export const createClip = (ground: () => number) =>
  clipCameraBy((x, y, z, target) => {
    const { u, v } = toLocal(x, z);
    const h = y - ground();
    const floor = Math.max(0, Math.floor((target.y - ground() - 0.3) / STOREY));
    // Over the atrium the view is free up to the skylights.
    const open = within(VOID, u, v) && within(HALL, u, v);
    const ceiling = open ? ROOF - 0.2 : floor * STOREY + CEILING - 0.1;
    if (h > ceiling) return false;
    // From the lobby the camera does not back out into the porch passage.
    const inner = ENTRANCE.lobby.v0 + MARGIN_M;
    if (v < inner && toLocal(target.x, target.z).v > inner) return false;
    const m = MARGIN_M;
    return ![
      [m, 0],
      [-m, 0],
      [0, m],
      [0, -m],
    ].some(([du, dv]) => solidAt(u + du!, v + dv!, h - 0.05, h + 0.05));
  });
