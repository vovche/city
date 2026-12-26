// «Кнєжа» as a place to walk into: foyer, corridor and hall, seats to sit in and the show.
import type { GroundBox } from '../../drive/city-collision';
import { createIndoorSite, type IndoorSite, type IndoorSiteOptions } from '../indoor/site';
import { clipCameraBy } from '../indoor/view';
import { createOutdoor, outdoorSolids } from './outdoor';
import {
  atSnacks,
  cameraMayBe,
  DOOR_HALF_M,
  DOOR_U,
  inHall,
  INSIDE,
  placeName,
  SCREEN,
  seatNear,
  STREET,
  toLocal,
  toWorld,
  yawOf,
} from './plan';
import type { ScreenSound } from './screen';
import { createCinemaWalker, type CinemaWalker } from './walker';

const HINT_WITHIN_M = 10;
const CENTRE = toWorld(DOOR_U, 12);

export interface CinemaSite extends IndoorSite<CinemaWalker> {
  /** The height of the foyer's floor. */
  floor(): number;
  /** G / «Сісти»: the seat or the snack bar; false when neither is there. */
  action(): boolean;
  canAct(): boolean;
}

export interface CinemaOptions extends IndoorSiteOptions {
  addSolid(box: GroundBox): void;
  sound: ScreenSound;
  /** A panel of the game is open over the picture. */
  covered(): boolean;
  openShop(): void;
  /** Puts the player's body into the seated pose, or out of it. */
  pose(seated: boolean): void;
  /** Turns the eye to a heading and a pitch. */
  look(yaw: number, pitch: number): void;
}

/** Where the street is in front of the door. */
export const cinemaDoor = (): { x: number; z: number; yaw: number } => ({
  ...toWorld(STREET.u, STREET.v),
  yaw: STREET.yaw,
});

export function createCinemaSite(options: CinemaOptions): CinemaSite {
  let floorY = 0;
  let inside: CinemaWalker | null = null;
  for (const box of outdoorSolids()) options.addSolid(box);
  const seated = (on: boolean): void => {
    options.pose(on);
    const state = inside?.get();
    if (!on || !state) return;
    const { v } = toLocal(state.x, state.z);
    const up = SCREEN.bottom + SCREEN.height / 2 - (state.y - floorY + 1.5);
    options.look(yawOf(0, 1), Math.atan2(up, SCREEN.v - v));
  };
  const site: IndoorSite<CinemaWalker> = createIndoorSite<'main', CinemaWalker>(options, {
    id: 'cinema',
    centre: CENTRE,
    entering: 'Заходимо до кінотеатру…',
    background: [0.02, 0.02, 0.03],
    within: { prefetchM: 70, unloadM: 350 },
    clip: clipCameraBy((x, y, z) => {
      const { u, v } = toLocal(x, z);
      return cameraMayBe(u, v, y - floorY);
    }),
    load: () =>
      import('./interior').then(
        module => (scene, groundY, small) =>
          module.buildInterior(scene, groundY, small, {
            sound: options.sound,
            view: () => {
              const state = site.walker?.get();
              return {
                watching: !!state && inHall(toLocal(state.x, state.z).v),
                covered: options.covered(),
              };
            },
          }),
      ),
    prefetch: () => void import('./interior').catch(() => undefined),
    doorFromStreet(x, z, yaw) {
      const { u, v } = toLocal(x, z);
      const inwards = Math.cos(yaw - yawOf(0, 1)) > 0.5;
      return Math.abs(u - DOOR_U) < DOOR_HALF_M && v > -1.3 && v < 0.2 && inwards ? 'main' : null;
    },
    enter(_door, groundY) {
      floorY = groundY;
      inside = createCinemaWalker(groundY, seated);
      inside.place(INSIDE.u, INSIDE.v, INSIDE.yaw);
      return inside;
    },
    doorOut: state => (toLocal(state.x, state.z).v < -0.45 ? 'main' : null),
    streetOf: cinemaDoor,
    firstDoor: 'main',
    outdoor: {
      withinM: 220,
      create: (scene, groundY) => createOutdoor(scene, options.groundAt, groundY),
    },
    hint(x, z, state) {
      if (state) {
        const { u, v } = toLocal(state.x, state.z);
        if (site.walker?.seated()) return 'G або крок — встати';
        return placeName(u, v);
      }
      const spot = cinemaDoor();
      return Math.hypot(x - spot.x, z - spot.z) < HINT_WITHIN_M
        ? 'Кінотеатр «Кнєжа»: заходьте у двері'
        : null;
    },
  });
  const here = (): { u: number; v: number } | null => {
    const state = site.walker?.get();
    return state ? toLocal(state.x, state.z) : null;
  };
  const leave = site.leave.bind(site);
  return Object.defineProperties(site, {
    floor: { value: () => floorY },
    action: {
      value: (): boolean => {
        const at = here();
        if (!at) return false;
        if (site.walker!.toggleSeat()) return true;
        if (!atSnacks(at.u, at.v)) return false;
        options.openShop();
        return true;
      },
    },
    canAct: {
      value: (): boolean => {
        const at = here();
        return !!at && (site.walker!.seated() || seatNear(at.u, at.v) >= 0 || atSnacks(at.u, at.v));
      },
    },
    // A jump elsewhere takes a seated player off the seat too.
    leave: {
      value: () => {
        options.pose(false);
        return leave();
      },
    },
  }) as CinemaSite;
}
