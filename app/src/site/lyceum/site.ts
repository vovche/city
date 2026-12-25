// The lyceum as a place to walk into (an invented interior, docs/school3.md).
import { createIndoorSite, type IndoorSite, type IndoorSiteOptions } from '../indoor/site';
import { INSIDE, doorFromStreet, streetPose, walkedOut, type Door } from './doors';
import { CENTRE, PLINTH, toLocal } from './plan';
import { createClip } from './view';
import { createLyceumWalker, type LyceumWalker } from './walker';
import { placeName } from './places';

const HINT_WITHIN_M = 9;
const HINT_STREET = 'Ліцей: заходьте у двері';

export interface LyceumSite extends IndoorSite<LyceumWalker> {
  /** Moves the walker inside, by the plan's metres; for the debug API. */
  place(u: number, v: number, y: number, yaw: number): void;
}

export function createLyceumSite(options: IndoorSiteOptions): LyceumSite {
  let floorY = 0;
  const site = createIndoorSite<Door, LyceumWalker>(options, {
    id: 'lyceum',
    centre: CENTRE,
    entering: 'Заходимо до ліцею…',
    background: [0.55, 0.66, 0.78],
    within: { prefetchM: 80, unloadM: 350 },
    clip: createClip(() => floorY),
    load: () => import('./interior').then(module => module.buildInterior),
    prefetch: () => void import('./interior').catch(() => undefined),
    doorFromStreet,
    enter(_door, groundY) {
      floorY = groundY + PLINTH;
      const walker = createLyceumWalker(floorY);
      walker.place(INSIDE.u, INSIDE.v, INSIDE.y, INSIDE.yaw);
      return walker;
    },
    doorOut(state) {
      const { u, v } = toLocal(state.x, state.z);
      return walkedOut(u, v) ? 'main' : null;
    },
    streetOf: streetPose,
    firstDoor: 'main',
    hint(x, z, inside) {
      if (inside) {
        const { u, v } = toLocal(inside.x, inside.z);
        return placeName(u, v, inside.y - floorY);
      }
      const spot = streetPose();
      return Math.hypot(x - spot.x, z - spot.z) < HINT_WITHIN_M ? HINT_STREET : null;
    },
  });
  return Object.assign(site, {
    place: (u: number, v: number, y: number, yaw: number) => site.walker?.place(u, v, y, yaw),
  });
}
