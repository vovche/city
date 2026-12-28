import { expect, test } from 'bun:test';
import { carDownloads } from '../../src/render/cars/car-downloads';
import type { CarOrder } from '../../src/render/cars/car-worker';

const size = { length: 4, width: 2, height: 1.5 };
const hero: CarOrder = { id: 'hero/sedan', hero: 'sedan', size };
const cars: CarOrder[] = ['a', 'b', 'c', 'd'].map(id => ({ id, url: id + '.glb', size }));

test('downloads overlap the procedural car but the decoder gets each file in order', async () => {
  const started: string[] = [];
  let release!: (response: Response) => void;
  const first = new Promise<Response>(resolve => (release = resolve));
  const models = carDownloads({ orders: [hero, ...cars], finest: 0 }, async url => {
    started.push(url);
    return url === 'a.glb' ? first : new Response(url);
  });

  expect((await models.next()).value).toEqual({ order: hero, bytes: null });
  expect(started).toEqual(['a.glb', 'b.glb', 'c.glb']);
  release(new Response('slow a'));
  const delivered: string[] = [];
  for await (const item of models) {
    if ('error' in item) throw item.error;
    delivered.push(item.order.id + '=' + new TextDecoder().decode(item.bytes!));
  }
  expect(delivered).toEqual(['a=slow a', 'b=b.glb', 'c=c.glb', 'd=d.glb']);
  expect(started).toEqual(['a.glb', 'b.glb', 'c.glb', 'd.glb']);
});

test('lean loading limits requests and reports failures with the right car', async () => {
  const started: string[] = [];
  const offline = new Error('offline');
  const models = carDownloads({ orders: [hero, ...cars], finest: 1 }, async url => {
    started.push(url);
    if (url === 'b.glb') throw offline;
    if (url === 'c.glb') return new Response(null, { status: 404 });
    return new Response(url);
  });
  await models.next();
  expect(started).toEqual(['a.glb', 'b.glb']);
  const delivered: string[] = [];
  for await (const item of models) {
    const status = 'error' in item ? String(item.error) : 'ok';
    delivered.push(item.order.id + '=' + status);
  }
  expect(delivered).toEqual(['a=ok', 'b=Error: offline', 'c=Error: HTTP 404', 'd=ok']);
});
