// The police station as a place to walk into. A free visitor gets as far as the lobby; a detention
// (app/custody.ts) brings the player through the whole house and lets them out by the same door.
import type { GroundBox } from '../../drive/city-collision';
import { createIndoorSite, type IndoorSite, type IndoorSiteOptions } from '../indoor/site';
import { clipCameraBy } from '../indoor/view';
import { createOutdoor, outdoorSolids, type OutdoorOptions } from './outdoor';
import type { StationInterior } from './interior';
import {
  cameraMayBe,
  DOOR_HALF_M,
  DOOR_U,
  INSIDE,
  placeName,
  STREET,
  toLocal,
  toWorld,
  yawOf,
} from './plan';
import { createStationWalker, type StationWalker } from './walker';

const HINT_WITHIN_M = 9;
const CENTRE = toWorld(DOOR_U, 5);

export interface StationSite extends IndoorSite<StationWalker> {
  /** The built house; null until it is loaded. */
  readonly house: StationInterior | null;
  /** The height of its floor. */
  floor(): number;
}

export interface StationOptions extends IndoorSiteOptions {
  addSolid(box: GroundBox): void;
  detained(): boolean;
  night(): boolean;
  cars: Pick<OutdoorOptions, 'createCar' | 'placeCar'>;
}

/** Where the street is in front of the door. */
export const stationDoor = (): { x: number; z: number; yaw: number } => ({
  ...toWorld(STREET.u, STREET.v),
  yaw: STREET.yaw,
});

export function createStationSite(options: StationOptions): StationSite {
  let house: StationInterior | null = null;
  let floorY = 0;
  for (const box of outdoorSolids()) options.addSolid(box);
  const site = createIndoorSite<'main', StationWalker>(options, {
    id: 'station',
    centre: CENTRE,
    entering: 'Заходимо до відділку…',
    background: [0.5, 0.62, 0.74],
    within: { prefetchM: 70, unloadM: 350 },
    clip: clipCameraBy((x, y, z) => {
      const { u, v } = toLocal(x, z);
      return cameraMayBe(u, v, y - floorY);
    }),
    load: () =>
      import('./interior').then(module => async (scene, groundY, small) => {
        const built = await module.buildInterior(scene, groundY, small, options.night);
        house = built;
        const { dispose } = built;
        built.dispose = () => {
          if (house === built) house = null;
          dispose();
        };
        return built;
      }),
    prefetch: () => void import('./interior').catch(() => undefined),
    doorFromStreet(x, z, yaw) {
      const { u, v } = toLocal(x, z);
      const inwards = Math.cos(yaw - yawOf(0, 1)) > 0.5;
      return Math.abs(u - DOOR_U) < DOOR_HALF_M + 0.2 && v > -1.3 && v < 0.2 && inwards
        ? 'main'
        : null;
    },
    enter(_door, groundY) {
      floorY = groundY;
      const walker = createStationWalker(groundY);
      walker.place(INSIDE.u, INSIDE.v, INSIDE.yaw);
      return walker;
    },
    doorOut(state) {
      // A detained player leaves only when the detention says so.
      return !options.detained() && toLocal(state.x, state.z).v < -0.45 ? 'main' : null;
    },
    streetOf: stationDoor,
    firstDoor: 'main',
    outdoor: {
      withinM: 220,
      create: (scene, groundY) =>
        createOutdoor({ scene, groundAt: options.groundAt, ...options.cars }, groundY),
    },
    hint(x, z, inside) {
      if (options.detained()) return null;
      if (inside) {
        const { u, v } = toLocal(inside.x, inside.z);
        return placeName(u, v);
      }
      const spot = stationDoor();
      return Math.hypot(x - spot.x, z - spot.z) < HINT_WITHIN_M
        ? 'Відділок поліції: заходьте у двері'
        : null;
    },
  });
  return Object.defineProperties(site, {
    house: { get: () => house },
    floor: { value: () => floorY },
  }) as StationSite;
}
