// Full landmark models near the player: loads them as pages of their own and exchanges each with
// its light version in the map tile. Main thread; the arithmetic is in hero-plan.ts.
import type { HeroState } from '../../hero-lod';
import type { CityLayer, SunView } from '../city-layer';
import type { CityRenderer } from '../city-renderer';
import { isBoxSeen } from '../page-cull';
import type { PageThing } from '../page-format';
import type { PageView } from '../page-view';
import type { HeroGround, HeroPlace } from './hero-build';
import type { HeroClient } from './hero-client';
import type { HeroFade } from './hero-fade';
import { heroPage, heroThing } from './hero-names';
import {
  boxDistance,
  guessBytes,
  heroReach,
  joinBoxes,
  makeRoom,
  urgency,
  wantsFull,
  type HeroCandidate,
  type HeroReach,
} from './hero-plan';

export interface HeroModel {
  id: string;
  /** Thing in the map tiles that the full model stands in for. */
  light: string;
  url: string;
  bytes?: number | null | undefined;
  triangles?: number | undefined;
  place: HeroPlace;
}

export interface HeroesOptions {
  renderer: Pick<CityRenderer, 'put' | 'remove' | 'setHidden' | 'pages'>;
  client: HeroClient;
  fade: HeroFade;
  /** Height of the ground, m. */
  heightAt(x: number, z: number): number;
  /** GPU memory for all full models together, bytes. */
  limitBytes: number;
  /** Factor of the distances of hero-plan.ts. */
  reachScale: number;
  onProblem(message: string): void;
  now?(): number;
}

export interface Heroes {
  readonly layer: CityLayer;
  add(models: readonly HeroModel[]): void;
  /** What a tile holds, or null when it is gone. */
  setTile(id: string, things: readonly PageThing[] | null): void;
  states(): HeroState[];
  /** Bytes of the loaded models on the GPU. */
  bytes(): number;
  dispose(): void;
}

const FADE_MS = 350;
/** Farther ones than this are gone at once when the player is carried away, share of `hide`. */
const JUMP_FACTOR = 1.5;
const PLAN_EVERY_MS = 200;
const TRIES = 3;
const RETRY_MS = 15_000;
/** Heavier models stay light: 159 materials and 65 pictures of one school do not fit a page. */
const MOST_TRIANGLES = 150_000;
/** Half the side and the height of a building nobody has measured yet, m. */
const USUAL_HALF_M = 20;
const USUAL_HEIGHT_M = 12;
/** Points per side of the ground grid under a model. */
const GROUND_SIDE = 25;
const GROUND_MARGIN_M = 6;

interface Hero extends HeroCandidate {
  model: HeroModel;
  box: number[];
  reach: HeroReach;
  loading: boolean;
  tries: number;
  notBefore: number;
  /** Where it is going. */
  full: boolean;
  /** 0 = light, 1 = full, between them while it fades. */
  share: number;
}

const usualBox = ({ place: { x, y, z } }: HeroModel): number[] => [
  x - USUAL_HALF_M,
  y,
  z - USUAL_HALF_M,
  x + USUAL_HALF_M,
  y + USUAL_HEIGHT_M,
  z + USUAL_HALF_M,
];

export function groundUnder(
  [x0, , z0, x1, , z1]: readonly number[],
  heightAt: (x: number, z: number) => number,
): HeroGround {
  const size = Math.max(x1! - x0!, z1! - z0!) + 2 * GROUND_MARGIN_M;
  const step = size / (GROUND_SIDE - 1);
  const left = (x0! + x1! - size) / 2;
  const top = (z0! + z1! - size) / 2;
  const heights = new Float32Array(GROUND_SIDE * GROUND_SIDE);
  for (let iz = 0; iz < GROUND_SIDE; iz++)
    for (let ix = 0; ix < GROUND_SIDE; ix++)
      heights[iz * GROUND_SIDE + ix] = heightAt(left + ix * step, top + iz * step);
  return { x0: left, z0: top, step, side: GROUND_SIDE, heights };
}

export function createHeroes(options: HeroesOptions): Heroes {
  const { renderer, client, fade, limitBytes, reachScale, onProblem } = options;
  const now = options.now ?? (() => performance.now());
  const heroes = new Map<string, Hero>();
  /** Boxes of the things in every loaded tile. */
  const tiles = new Map<string, readonly PageThing[]>();
  let nextPlan = 0;
  let lastFrame = 0;
  let disposed = false;

  function measure(hero: Hero): void {
    const boxes: (readonly number[])[] = [];
    for (const things of tiles.values())
      for (const { id, box } of things) if (id === hero.model.light) boxes.push(box);
    if (!boxes.length) return;
    hero.box = joinBoxes(boxes);
    hero.reach = heroReach(hero.box, reachScale);
  }

  async function load(hero: Hero): Promise<void> {
    const { model } = hero;
    hero.loading = true;
    try {
      const page = await client.load({
        id: model.id,
        url: model.url,
        bytes: model.bytes,
        place: model.place,
        ground: groundUnder(hero.box, options.heightAt),
      });
      if (disposed || !heroes.has(model.id)) return;
      renderer.setHidden([heroThing(model.id)], true);
      const shown = await renderer.put(page, () => !disposed && heroes.has(model.id));
      if (!shown) return;
      hero.bytes = page.vertices.byteLength + page.indices.byteLength;
      hero.loaded = true;
    } catch (error) {
      hero.tries++;
      hero.notBefore = now() + RETRY_MS;
      if (!disposed) onProblem(`Пам’ятка «${model.id}»: ${String(error)}`);
    } finally {
      hero.loading = false;
    }
  }

  function unload(hero: Hero): void {
    show(hero, 0);
    renderer.remove(heroPage(hero.model.id));
    hero.loaded = false;
  }

  /** Settles what the pages draw: at 0 and 1 one of the two, between them neither. */
  function show(hero: Hero, share: number): void {
    const { model } = hero;
    hero.share = share;
    hero.shown = share > 0;
    renderer.setHidden([heroThing(model.id)], share < 1);
    renderer.setHidden([model.light], share > 0);
  }

  /** Loads the largest model on the screen that is due and throws away what is far behind. */
  function plan(time: number): void {
    const all = [...heroes.values()];
    for (const hero of all)
      if (hero.loaded && !hero.shown && hero.distance > hero.reach.drop) unload(hero);
    if (all.some(hero => hero.loading)) return;
    const next = all
      .filter(
        hero =>
          !hero.loaded &&
          hero.tries < TRIES &&
          time >= hero.notBefore &&
          hero.distance < hero.reach.load &&
          (hero.model.triangles ?? 0) <= MOST_TRIANGLES,
      )
      .sort((a, b) => urgency(b.box, b.distance) - urgency(a.box, a.distance))[0];
    if (!next) return;
    const out = makeRoom(all, next, limitBytes);
    if (!out) return;
    out.forEach(unload);
    void load(next);
  }

  function step(hero: Hero, view: PageView, elapsed: number): void {
    const { eye } = view;
    hero.distance = boxDistance(hero.box, eye[0]!, eye[1]!, eye[2]!);
    hero.full = hero.loaded && wantsFull(hero.distance, hero.full, hero.reach);
    const goal = hero.full ? 1 : 0;
    if (hero.share === goal) return;
    const unseen =
      hero.distance > hero.reach.hide * JUMP_FACTOR ||
      !isBoxSeen(hero.box as unknown as Float32Array, 0, view.planes) ||
      !fade.ready();
    const way = unseen ? 1 : elapsed / FADE_MS;
    const share = goal > hero.share ? Math.min(1, hero.share + way) : Math.max(0, hero.share - way);
    if (hero.share === 0 || hero.share === 1 || share === goal) show(hero, share);
    else hero.share = share;
  }

  const fades = (hero: Hero): boolean => hero.share > 0 && hero.share < 1;

  const layer: CityLayer = {
    ready() {
      fade.ready();
      return true;
    },
    prepare(view) {
      const time = now();
      const elapsed = Math.min(time - lastFrame, FADE_MS / 4);
      lastFrame = time;
      for (const hero of heroes.values()) step(hero, view, elapsed);
      if (time < nextPlan) return;
      nextPlan = time + PLAN_EVERY_MS;
      plan(time);
    },
    draw({ eye }) {
      for (const hero of heroes.values()) {
        if (!fades(hero)) continue;
        const { id, light } = hero.model;
        const page = renderer.pages.get(heroPage(id));
        if (page) fade.draw(page, heroThing(id), hero.share, eye);
        for (const tile of renderer.pages.values())
          if (tile.things.has(light)) fade.draw(tile, light, hero.share - 1, eye);
      }
    },
    drawDepth({ eye }: SunView) {
      for (const hero of heroes.values()) {
        if (!fades(hero)) continue;
        const page = renderer.pages.get(heroPage(hero.model.id));
        if (page && fade.ready()) fade.drawDepth(page, heroThing(hero.model.id), eye);
      }
    },
    dispose() {
      disposed = true;
      client.dispose();
      heroes.clear();
    },
  };

  return {
    layer,
    add(models) {
      for (const model of models) {
        if (heroes.has(model.id)) continue;
        const hero: Hero = {
          model,
          box: usualBox(model),
          reach: heroReach(usualBox(model), reachScale),
          bytes: guessBytes(model.triangles),
          distance: Infinity,
          loaded: false,
          loading: false,
          shown: false,
          full: false,
          share: 0,
          tries: 0,
          notBefore: 0,
        };
        heroes.set(model.id, hero);
        measure(hero);
      }
    },
    setTile(id, things) {
      if (things) tiles.set(id, things);
      else tiles.delete(id);
      if (things) for (const hero of heroes.values()) measure(hero);
    },
    states: () =>
      [...heroes.values()].map(({ model, share, loading, loaded, distance }) => ({
        id: model.id,
        mode: share === 1 ? 'full' : 'lod',
        loading,
        loaded,
        distanceM: Number.isFinite(distance) ? distance : null,
      })),
    bytes: () => [...heroes.values()].reduce((sum, h) => sum + (h.loaded ? h.bytes : 0), 0),
    dispose: () => {
      for (const hero of heroes.values()) if (hero.loaded) unload(hero);
      layer.dispose();
    },
  };
}
