// The seasonal fair in the running game: stalls, goods, sellers and buyers come and go together, and
// only while nobody sees it. The stalls are rows of the plan of the streets (tools/things/fair.ts).
import { fairAt, GOODS, type FairSeason } from '../calendar/fair';
import type { PeopleCategory } from '../render/avatars/people-variants';
import type { ThingModel } from '../render/city/things/library-types';
import { wallOf } from '../render/city/things/thing-places';
import type { PlacedThing, ThingStore } from '../render/city/things/thing-store';
import { buildPath, samplePath } from '../render/pedestrian-network';
import type { Quality } from '../render/quality-levels';
import { seasonNow } from '../season/state';
import type { Session } from './session';

export const isStall = (name: string): boolean => /^fair-(tent|table)$/.test(name);

/** Time between two looks at the clock, s. */
const LOOK_S = 0.25;
/** Out of the picture and further than this, or this far in any case, nobody sees a change, m. */
const BEHIND_M = 60;
const FAR_M = 450;
/** Cosine to the view direction under which the whole fair is off the screen at `BEHIND_M`. */
const BEHIND_COS = 0;
/** People and walls are there within this distance, and go a little further out, m. */
const PEOPLE_M = 200;
const LEAVE_M = 230;
/** Solids of the stalls, one number each; no other solid of the running game uses them. */
export const FAIR_SOLIDS = { from: 900_100, count: 100 } as const;
/** Behind the table and before it, from its middle, m. */
const SELLER_M = 0.82;
const BUYER_M = 0.95;
const ASIDE_M = 0.25;

const SELLERS: readonly PeopleCategory[] = ['oldWoman', 'woman', 'man', 'oldWoman', 'oldMan'];
const BUYERS: readonly PeopleCategory[] = ['woman', 'man', 'oldWoman', 'woman', 'oldMan'];
/** Stalls that have somebody before them, the first ones on slow machines. */
const BUSY = [0, 9, 3, 6, 1, 11, 7] as const;
const BUYER_COUNT: Record<Quality, number> = { low: 2, medium: 5, high: BUSY.length };
const STROLLERS: readonly PeopleCategory[] = ['woman', 'oldMan', 'man', 'oldWoman'];
const STROLLER_COUNT: Record<Quality, number> = { low: 1, medium: 3, high: STROLLERS.length };
/**
 * The way of the strollers along both rows, x and z: the stalls are to the right of it. It keeps to
 * the pavement and goes between the stalls and the car parked in Batiuka street.
 */
export const PAVEMENT = [
  [650, 666.1, 662.94, 661.08, 659.22, 659.85, 651.77],
  [1038.3, 1043.5, 1051.91, 1053.02, 1057.87, 1059.94, 1080.94],
] as const;

/** Whether a change of the fair at `away` m, `ahead` m of them in the view direction, is unseen. */
export const changesUnseen = (away: number, ahead: number): boolean =>
  away > FAR_M || (away > BEHIND_M && ahead < BEHIND_COS * away);

/** A place at a stall: `front` before its middle, `aside` to its right. */
export function placeAt({ x, z, yaw }: PlacedThing, front: number, aside: number) {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return { x: x - sin * front + cos * aside, z: z - cos * front - sin * aside };
}

interface FairTown {
  store: ThingStore;
  models: readonly ThingModel[];
  refreshSun(): void;
}

export function startFair(s: Session, stalls: readonly PlacedThing[], town: FairTown): void {
  if (!stalls.length) return;
  const { store, models } = town;
  const lane = buildPath([...PAVEMENT[0]], [...PAVEMENT[1]], 'footway')!;
  const middle = {
    x: stalls.reduce((sum, { x }) => sum + x, 0) / stalls.length,
    z: stalls.reduce((sum, { z }) => sum + z, 0) / stalls.length,
  };
  const goodsOf = (season: FairSeason): number[] => {
    const names = GOODS[season].split(' ');
    return stalls.map((stall, i) => {
      const model = models.findIndex(({ name }) => name === `fair-${names[i % names.length]}`);
      return model < 0 ? -1 : store.add({ ...stall, model });
    });
  };
  const tables = stalls.map(stall => store.add(stall));
  const goods = { winter: goodsOf('winter'), summer: goodsOf('summer') };
  const show = (slots: readonly number[], shown: boolean): void =>
    slots.forEach(slot => store.setHidden(slot, !shown));

  // What is out now; `undefined` before the first look, which is taken under the loading screen.
  let out: FairSeason | null | undefined;
  let next = 0;
  let near = false;
  let people: number[] = [];
  // Who has the walls and the people now: a bake in the editor replaces both.
  let walls: Session['collision'] = null;
  let crowd: Session['pedestrians'] = null;

  const wanted = (): FairSeason | null => {
    const { date: forced, benchmark } = s.params;
    // Measurements and automated browsers must not follow the calendar unless they ask for a day.
    if (benchmark || (navigator.webdriver && !forced)) return null;
    const time = s.dayCycle?.state().time ?? s.params.time;
    return fairAt({ now: new Date(), forced, season: seasonNow.choice, time });
  };

  function setOut(season: FairSeason | null): void {
    out = season;
    show(tables, season !== null);
    show(goods.winter, season === 'winter');
    show(goods.summer, season === 'summer');
    town.refreshSun();
  }

  /** Walls and people of the fair, for a player who is about to come; `false` takes them away. */
  function setNear(come: boolean): void {
    near = come;
    for (const id of people) crowd?.sendAway(id);
    people = [];
    stalls.forEach((_, i) => walls?.removeSolid(FAIR_SOLIDS.from + i));
    walls = come ? s.collision : null;
    crowd = come ? s.pedestrians : null;
    stalls.forEach((stall, i) => {
      const { solid } = models[stall.model]!;
      if (solid) walls?.setSolid(FAIR_SOLIDS.from + i, wallOf(solid, stall));
    });
    const folk = crowd;
    if (!folk) return;
    const quality = s.quality.get();
    const busy: readonly number[] = BUSY.slice(0, BUYER_COUNT[quality]);
    stalls.forEach((stall, i) => {
      const { yaw } = stall;
      const aside = i % 2 ? ASIDE_M : -ASIDE_M;
      const at = placeAt(stall, -SELLER_M, aside / 2);
      const partner = folk.keep({ lane, at, yaw, category: SELLERS[i % SELLERS.length]! });
      people.push(partner);
      if (!busy.includes(i)) return;
      const category = BUYERS[i % BUYERS.length]!;
      const before = placeAt(stall, BUYER_M, aside);
      people.push(folk.keep({ lane, at: before, yaw: yaw + Math.PI, category, partner }));
    });
    STROLLERS.slice(0, STROLLER_COUNT[quality]).forEach((category, i, { length }) => {
      const [x, z] = samplePath(lane, (lane.total * (i + 0.5)) / length);
      people.push(folk.keep({ lane, at: { x, z }, category }));
    });
  }

  function look(): void {
    const camera = s.scene.activeCamera;
    if (!camera || !s.collision) return;
    const eye = camera.globalPosition;
    const [dx, dz] = [middle.x - eye.x, middle.z - eye.z];
    const away = Math.hypot(dx, dz);
    const season = wanted();
    if (season !== out) {
      const { x, z } = camera.getForwardRay().direction;
      if (out === undefined || changesUnseen(away, dx * x + dz * z)) {
        if (near) setNear(false);
        setOut(season);
      }
    }
    // Ids of a replaced crowd mean other people in the new one: they are never sent to it.
    if (near && (crowd !== s.pedestrians || walls !== s.collision)) setNear(false);
    const come = !!out && !!s.pedestrians && away < (near ? LEAVE_M : PEOPLE_M);
    if (come !== near) setNear(come);
  }

  const watch = s.scene.onBeforeRenderObservable.add(() => {
    const now = performance.now() / 1000;
    if (now < next) return;
    next = now + LOOK_S;
    look();
  });
  s.onDispose(() => {
    s.scene.onBeforeRenderObservable.remove(watch);
    if (near) setNear(false);
  });
}
