// The cathedral as a place to walk into: the street doors appear when the player comes near.
import { createIndoorSite, type IndoorSite, type IndoorSiteOptions } from '../indoor/site';
import {
  CENTRE,
  DOORS,
  doorFromStreet,
  doorOut,
  insideOf,
  streetOf,
  toLocal,
  type Door,
} from './plan';
import { createStreetDoors } from './street-doors';
import { clipCamera } from './view';
import { createCathedralWalker, type CathedralWalker } from './walker';

const HINT_WITHIN_M = 9;
const HINT_STREET = 'Покровський собор: заходьте в двері';
const HINT_DOOR = 'Надвір — ідіть у відчинені двері';

export interface CathedralSite extends IndoorSite<CathedralWalker> {
  /** Moves the walker inside, by the plan's metres; for the debug API. */
  place(u: number, v: number, yaw: number): void;
}

export type CathedralSiteOptions = IndoorSiteOptions;

export function createCathedralSite(options: CathedralSiteOptions): CathedralSite {
  const site = createIndoorSite<Door, CathedralWalker>(options, {
    id: 'cathedral',
    centre: CENTRE,
    entering: 'Заходимо до собору…',
    background: [0.08, 0.06, 0.04],
    within: { prefetchM: 70, unloadM: 420 },
    clip: clipCamera,
    load: () => import('./interior').then(module => module.buildInterior),
    prefetch: () => void import('./interior').catch(() => undefined),
    doorFromStreet,
    enter(door, groundY) {
      const at = insideOf(door);
      const walker = createCathedralWalker(groundY);
      walker.place(at.u, at.v, at.yaw);
      return walker;
    },
    doorOut(state) {
      const { u, v } = toLocal(state.x, state.z);
      return doorOut(u, v);
    },
    streetOf,
    firstDoor: DOORS[0]!,
    outdoor: { withinM: 260, create: createStreetDoors },
    hint(x, z, inside) {
      if (inside) {
        const { u, v } = toLocal(inside.x, inside.z);
        return u < -20 || Math.abs(v) > 9 ? HINT_DOOR : null;
      }
      const near = DOORS.some(door => {
        const spot = streetOf(door);
        return Math.hypot(x - spot.x, z - spot.z) < HINT_WITHIN_M;
      });
      return near ? HINT_STREET : null;
    },
  });
  return Object.assign(site, {
    place: (u: number, v: number, yaw: number) => site.walker?.place(u, v, yaw),
  });
}
