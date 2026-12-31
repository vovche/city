// The planetarium as a place to walk into: a corridor, a round hall, seats and the sky.
import type { Direction } from '../../sky/astronomy';
import { createIndoorSite, type IndoorSite, type IndoorSiteOptions } from '../indoor/site';
import { clipCameraBy } from '../indoor/view';
import type { Figure } from './figures';
import { createOutdoor } from './outdoor';
import {
  cameraMayBe,
  DOOR_HALF_M,
  INSIDE,
  MIDDLE_V,
  PLINTH_M,
  seatNear,
  STREET,
  toLocal,
  toWorld,
  yawOf,
} from './plan';
import { createShow, type Show, type SkyCaption } from './show';
import { createPlanetariumWalker, type PlanetariumWalker } from './walker';

const HINT_WITHIN_M = 12;
/** The view as one lies back: at the sky over the opposite wall, radians. */
const LIE_BACK = 0.75;
const CENTRE = toWorld(0, MIDDLE_V);

export interface PlanetariumSite extends IndoorSite<PlanetariumWalker> {
  /** Sits down; in a seat goes on with the show. */
  action(): boolean;
  canAct(): boolean;
  watching(): boolean;
}

export interface PlanetariumOptions extends IndoorSiteOptions {
  instant(): Date;
  night(): boolean;
  /** Dusk or night: the game's glow of bright things is on. */
  evening(): boolean;
  covered(): boolean;
  /** Puts the player's body into the seated pose with the eyes' own view, or out of it. */
  pose(seated: boolean): void;
  look(yaw: number, pitch: number): void;
  caption(caption: SkyCaption | null): void;
}

export const planetariumDoor = (): { x: number; z: number; yaw: number } => ({
  ...toWorld(STREET.u, STREET.v),
  yaw: STREET.yaw,
});

const evening = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Kyiv',
});

export function createPlanetariumSite(options: PlanetariumOptions): PlanetariumSite {
  let floorY = 0;
  let figures: readonly Figure[] = [];
  let date = '';
  let show: Show | null = null;
  let turn: Direction | null = null;
  const seated = (on: boolean): void => {
    show = on ? createShow(figures, date) : null;
    turn = null;
    options.pose(on);
    if (!on) return options.caption(null);
    const state = site.walker?.get();
    if (state) options.look(state.yaw, LIE_BACK);
  };
  const site: IndoorSite<PlanetariumWalker> = createIndoorSite<'main', PlanetariumWalker>(options, {
    id: 'planetarium',
    centre: CENTRE,
    entering: 'Заходимо до планетарію…',
    background: [0.02, 0.02, 0.04],
    within: { prefetchM: 60, unloadM: 350 },
    clip: clipCameraBy((x, y, z) => {
      const { u, v } = toLocal(x, z);
      return cameraMayBe(u, v, y - floorY);
    }),
    load: () =>
      import('./interior').then(
        module => (scene, groundY, small) =>
          module.buildInterior(scene, groundY, small, {
            instant: options.instant,
            night: options.night,
            evening: options.evening,
            covered: options.covered,
            look: options.look,
            show: () => show,
            onFigures(next, at) {
              figures = next;
              date = evening.format(at);
            },
            takeTurn() {
              const to = turn;
              turn = null;
              return to;
            },
          }),
      ),
    prefetch: () => void import('./interior').catch(() => undefined),
    doorFromStreet(x, z, yaw) {
      const { u, v } = toLocal(x, z);
      const inwards = Math.cos(yaw - yawOf(0, 1)) > 0.5;
      return Math.abs(u) < DOOR_HALF_M + 0.15 && v > -1.4 && v < 0.2 && inwards ? 'main' : null;
    },
    enter(_door, groundY) {
      floorY = groundY + PLINTH_M;
      const walker = createPlanetariumWalker(floorY, seated);
      walker.place(INSIDE.u, INSIDE.v, INSIDE.yaw);
      return walker;
    },
    doorOut: state => (toLocal(state.x, state.z).v < -0.45 ? 'main' : null),
    streetOf: planetariumDoor,
    firstDoor: 'main',
    outdoor: { withinM: 150, create: createOutdoor },
    hint(x, z, state) {
      if (state) {
        if (show) return null;
        const { u, v } = toLocal(state.x, state.z);
        return seatNear(u, v) >= 0
          ? 'G — сісти й дивитися небо'
          : 'Планетарій: зала прямо, вихід — двері на вулицю';
      }
      const spot = planetariumDoor();
      return Math.hypot(x - spot.x, z - spot.z) < HINT_WITHIN_M
        ? 'Планетарій: заходьте у двері'
        : null;
    },
  });
  const seatHere = (): boolean => {
    const state = site.walker?.get();
    if (!state) return false;
    const { u, v } = toLocal(state.x, state.z);
    return seatNear(u, v) >= 0;
  };
  const leave = site.leave.bind(site);
  const update = site.update.bind(site);
  return Object.defineProperties(site, {
    action: {
      value: (): boolean => {
        if (!show) return site.walker?.sit() ?? false;
        turn = show.advance();
        return true;
      },
    },
    canAct: { value: () => show !== null || seatHere() },
    watching: { value: () => show !== null },
    update: {
      value: (x: number, z: number) => {
        update(x, z);
        if (show) options.caption(show.caption());
      },
    },
    // A jump elsewhere takes a seated player off the seat too.
    leave: {
      value: () => {
        if (show) seated(false);
        return leave();
      },
    },
  }) as PlanetariumSite;
}
