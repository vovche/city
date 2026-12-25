// Where the camera watches a detention from, in the station: plan u, v and a height.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { toWorld } from '../site/police/plan';
import type { Session } from './session';

type View = readonly [readonly [number, number, number], readonly [number, number, number]];
const VIEWS = {
  desk: [
    [8, 0.7, 2.6],
    [11.8, 2.6, 1.1],
  ],
  process: [
    [15.6, 4.5, 2.5],
    [15.7, 1, 1.1],
  ],
  lockers: [
    [14.6, 1.4, 2.5],
    [17.8, 3.8, 0.9],
  ],
  // Inside the cell: the bars would hide the player.
  bench: [
    [4.5, 7.15, 2.1],
    [7.6, 8.9, 0.7],
  ],
  bunk: [
    [7.5, 7.15, 2.3],
    [4.6, 9.4, 0.5],
  ],
} as const satisfies Record<string, View>;
export type ViewName = keyof typeof VIEWS;

/** Watches from the named place, or gives the camera back with null. */
export function createCustodyViews(s: Session, floor: () => number) {
  const eye = new Vector3();
  const aim = new Vector3();
  const set = (target: Vector3, [u, v, y]: readonly [number, number, number]): void => {
    const at = toWorld(u, v);
    target.set(at.x, floor() + y, at.z);
  };
  return (name: ViewName | null): void => {
    if (!name) return s.playerCamera.setScene(null);
    set(eye, VIEWS[name][0]);
    set(aim, VIEWS[name][1]);
    s.playerCamera.setScene({ eye, aim });
  };
}
