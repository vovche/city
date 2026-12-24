// Which landmarks stand near the player as full models, and how they take turns with the light ones.
import { describe, expect, test } from 'bun:test';
import { createHeroes, groundUnder, type HeroModel } from '../../src/render/city/heroes/heroes';
import {
  boxDistance,
  heroReach,
  joinBoxes,
  makeRoom,
  urgency,
  wantsFull,
} from '../../src/render/city/heroes/hero-plan';
import type { CityPage } from '../../src/render/city/page-format';
import type { PageView } from '../../src/render/city/page-view';

const BOX = [0, 0, 0, 20, 30, 20];
const model = (id: string, extra: Partial<HeroModel> = {}): HeroModel => ({
  id,
  light: `hero_lod_${id}`,
  url: `heroes/${id}.glb`,
  triangles: 1000,
  place: { x: 10, y: 0, z: 10, yaw: 0 },
  ...extra,
});

function stage(limitBytes = 1e9, seen = true) {
  const hidden = new Set<string>();
  const pages = new Map<string, unknown>();
  const asked: string[] = [];
  const drawn: [string, number][] = [];
  let time = 0;
  let fail = false;
  const heroes = createHeroes({
    renderer: {
      pages: pages as never,
      put: page => (pages.set(page.id, { things: new Map() }), Promise.resolve(true)),
      remove: id => void pages.delete(id),
      setHidden: (ids, on) => {
        for (const id of ids)
          if (on) hidden.add(id);
          else hidden.delete(id);
      },
    },
    client: {
      load: ({ id }) => {
        asked.push(id);
        return fail
          ? Promise.reject(new Error('no'))
          : Promise.resolve({
              id: `hero/${id}`,
              vertices: new ArrayBuffer(600),
              indices: new ArrayBuffer(400),
            } as CityPage);
      },
      dispose: () => {},
    },
    fade: {
      ready: () => true,
      draw: (_page, id, share) => void drawn.push([id, share]),
      drawDepth: () => {},
    },
    heightAt: () => 0,
    limitBytes,
    reachScale: 1,
    onProblem: () => {},
    now: () => time,
  });
  const planes = new Float32Array(24);
  // All planes let everything through, or the first one nothing.
  for (let i = 0; i < 6; i++) planes[i * 4 + 3] = seen || i ? 1e9 : -1e9;
  const view = (x: number): PageView => ({ eye: [x, 2, 10], planes }) as unknown as PageView;
  async function run(x: number, ms: number): Promise<void> {
    for (let left = ms; left > 0; left -= 50) {
      time += 50;
      heroes.layer.prepare!(view(x));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    }
  }
  return {
    heroes,
    hidden,
    pages,
    asked,
    drawn,
    run,
    view,
    failing: (on: boolean) => void (fail = on),
    modes: () => heroes.states().map(({ mode }) => mode),
  };
}

describe('distances', () => {
  const reach = heroReach(BOX);
  test('towers show their full model from farther away', () => {
    expect(heroReach([0, 0, 0, 20, 60, 20]).show).toBeGreaterThan(reach.show);
    expect(heroReach(BOX, 1.4).show).toBeCloseTo(reach.show * 1.4);
  });
  test('statues show theirs only from nearby and wait for the cathedral behind them', () => {
    const statue = [0, 0, 0, 1, 2, 1];
    expect(heroReach(statue).show).toBeLessThan(reach.show / 2);
    expect(urgency(BOX, 200)).toBeGreaterThan(urgency(statue, 40));
    expect(urgency(BOX, 50)).toBeGreaterThan(urgency(BOX, 60));
  });
  test('loading comes before showing, hiding after it, dropping last', () => {
    expect(reach.load).toBeGreaterThan(reach.hide);
    expect(reach.hide).toBeGreaterThan(reach.show);
    expect(reach.drop).toBeGreaterThan(reach.load);
    const between = (reach.show + reach.hide) / 2;
    expect([wantsFull(between, false, reach), wantsFull(between, true, reach)]).toEqual([
      false,
      true,
    ]);
  });
  test('are measured to the walls', () => {
    expect(boxDistance(BOX, 10, 5, 10)).toBe(0);
    expect(boxDistance(BOX, 23, 5, 24)).toBe(5);
    expect(joinBoxes([BOX, [-5, 1, 1, 2, 40, 2]])).toEqual([-5, 0, 0, 20, 40, 20]);
  });
});

test('room is made with the farthest models that nobody sees', () => {
  const one = (distance: number, loaded = true, shown = false) => ({
    distance,
    loaded,
    shown,
    bytes: 40,
  });
  const [far, near, shown] = [one(300), one(200), one(250, true, true)];
  const next = one(100, false);
  expect(makeRoom([far, near, shown, next], next, 1000)).toEqual([]);
  expect(makeRoom([near, far, shown, next], next, 130)).toEqual([far]);
  expect(makeRoom([shown, next], next, 50)).toBeNull();
});

test('the ground is read around the whole building', () => {
  const { x0, z0, side, step, heights } = groundUnder([0, 0, 0, 40, 9, 20], x => x);
  expect(x0).toBeLessThan(0);
  expect(z0 + (side - 1) * step).toBeGreaterThan(20);
  expect(heights[side - 1]).toBeCloseTo(x0 + (side - 1) * step);
});

describe('the exchange', () => {
  const things = [{ kind: 'hero' as const, id: 'hero_lod_church', box: BOX }] as never;

  test('one of the two always stands there: light, both by halves, full, and back', async () => {
    const { heroes, hidden, pages, run, drawn, view, modes } = stage();
    heroes.add([model('church')]);
    heroes.setTile('5_5', things);
    await run(-1000, 400);
    expect([pages.size, hidden.size]).toEqual([0, 0]);
    await run(-250, 600);
    expect(pages.has('hero/church')).toBe(true);
    // Loaded, not due yet: the page is there and hides itself.
    expect([...hidden]).toEqual(['hero_full_church']);
    await run(-100, 150);
    expect([...hidden].sort()).toEqual(['hero_full_church', 'hero_lod_church']);
    heroes.layer.draw!(view(-100));
    const [[id, share]] = drawn as [[string, number]];
    expect(id).toBe('hero_full_church');
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(1);
    await run(-100, 500);
    expect([...hidden]).toEqual(['hero_lod_church']);
    expect(modes()).toEqual(['full']);
    await run(-200, 800);
    expect([...hidden]).toEqual(['hero_full_church']);
    await run(-2000, 600);
    expect(pages.size).toBe(0);
    expect(heroes.bytes()).toBe(0);
    expect(hidden.has('hero_lod_church')).toBe(false);
  });

  test('out of sight there is nothing to fade', async () => {
    const { heroes, hidden, run } = stage(1e9, false);
    heroes.add([model('church')]);
    heroes.setTile('5_5', things);
    await run(-100, 250);
    expect([...hidden]).toEqual(['hero_lod_church']);
  });

  test('a model that does not come is asked for three times, not for ever', async () => {
    const { heroes, asked, hidden, run, failing } = stage();
    failing(true);
    heroes.add([model('church')]);
    await run(-100, 90_000);
    expect(asked).toHaveLength(3);
    expect(hidden.size).toBe(0);
  });

  test('heavy models stay light, and what has no room waits', async () => {
    const heavy = stage();
    heavy.heroes.add([model('school', { triangles: 212_000 })]);
    await heavy.run(0, 500);
    expect(heavy.asked).toEqual([]);
    const small = stage(70_500);
    small.heroes.add([model('a'), model('b', { place: { x: -60, y: 0, z: 10, yaw: 0 } })]);
    await small.run(10, 1000);
    expect(small.asked).toEqual(['a']);
  });
});
