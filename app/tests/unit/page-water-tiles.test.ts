import { expect, test } from 'bun:test';
import { createPageCity, createPageWorld } from '../../src/app/page-city';
import type { Session } from '../../src/app/session';
import type { CityRenderer } from '../../src/render/city/city-renderer';
import type { BuiltPage } from '../../src/render/city/page-build';
import type { TileVariant, WorldSource } from '../../src/render/world';

/** A page goes on screen as soon as the worker answers. */
function town() {
  const session = {
    collision: null,
    quality: { get: () => 'high' },
    surfaceIndex: { removeTile() {}, installPreparedTile() {} },
  } as unknown as Session;
  const renderer: Pick<CityRenderer, 'put' | 'remove' | 'dispose'> = {
    async put(_page, _wanted, onShown) {
      onShown?.();
      return true;
    },
    remove() {},
    dispose() {},
  };
  const city = createPageCity(
    session,
    createPageWorld({} as WorldSource),
    {
      workers: 1,
      async fetch(id, variant) {
        return { page: { id, variant } } as BuiltPage;
      },
      ahead() {},
      dispose() {},
    },
    renderer as CityRenderer,
  );
  const show = (id: string, variant: TileVariant) => city.load(id, variant, () => true);
  function groundReady() {
    session.collision = {} as NonNullable<Session['collision']>;
    city.groundReady();
  }
  return { city, show, groundReady };
}

test('delayed terrain replays only the visible shore tiles and then keeps them live', async () => {
  const { city, show, groundReady } = town();
  const shores: string[] = [];
  const visible: string[] = [];
  city.onTile((id, tile) => shores.push(id + ' ' + tile?.page.variant), 'after-ground');
  city.onTile(id => visible.push(id));

  await show('lake', 'far');
  await show('river', 'near');
  await show('lake', 'near');
  city.unload('river');
  expect(visible).toEqual(['lake', 'river', 'lake', 'river']);
  expect(shores).toEqual([]);

  groundReady();
  expect(shores).toEqual(['lake near']);
  groundReady();
  await show('pond', 'far');
  expect(shores).toEqual(['lake near', 'pond far']);
});

test('terrain arriving after disposal never sends tiles to the stopped shore worker', async () => {
  const { city, show, groundReady } = town();
  const shores: string[] = [];
  city.onTile(id => shores.push(id), 'after-ground');
  await show('lake', 'near');
  city.dispose();
  groundReady();
  expect(shores).toEqual([]);
});
