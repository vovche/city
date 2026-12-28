import { expect, test } from 'bun:test';
import { receiveCars } from '../../src/render/cars/car-delivery';
import type { PackedCar } from '../../src/render/cars/car-pack';
import type { CarsReply, CarsRequest } from '../../src/render/cars/car-worker';

const request: CarsRequest = { orders: [], pictureSide: 512, finest: 1, highDetail: false };
function pendingManifest() {
  let resolve!: (value: CarsRequest) => void;
  const promise = new Promise<CarsRequest>(accept => (resolve = accept));
  return { promise, resolve };
}

function fixture(
  fail: 'model' | 'finish' | null = null,
  prepare: () => Promise<CarsRequest> = async () => request,
) {
  const abort = new AbortController();
  const events: string[] = [];
  const image = (name: string) =>
    ({
      close() {
        events.push('close ' + name);
      },
    }) as ImageBitmap;
  let start!: () => void;
  const posted = new Promise<void>(resolve => (start = resolve));
  const worker = {
    postMessage: () => {
      events.push('start');
      start();
    },
    terminate: () => events.push('stop'),
  } as unknown as Worker;
  const send = (data: CarsReply) =>
    worker.onmessage!.call(worker, { data } as MessageEvent<CarsReply>);
  const loading = receiveCars(worker, prepare, abort.signal, {
    car(model) {
      events.push('got ' + model.id);
      if (fail === 'model') throw Error('model upload');
    },
    finish() {
      if (fail === 'finish') throw Error('traffic upload');
      events.push('done');
    },
    onProblem: text => events.push(text),
  });
  const model = () =>
    send({ id: 'jetta', packed: { id: 'jetta' } as PackedCar, picture: image('jetta') });
  const panels = () => send({ plates: image('plates'), panels: image('panels') });
  return { events, send, model, panels, loading, abort, worker, posted };
}
test('only completed batches transfer the pictures to the sheet', async () => {
  const { send, loading, model, events, panels, abort, posted } = fixture();
  await posted;
  model();
  send({ id: 'broken', error: 'missing' });
  panels();
  send({ done: true });
  const images = await loading;
  abort.abort();
  expect(images.map(entry => entry.id)).toEqual(['jetta', 'plates', 'panels']);
  expect(events).toEqual(['start', 'got jetta', 'car broken: missing', 'done', 'stop']);
});
test.each(['abort', 'worker', 'model', 'finish'] as const)(
  'release partial car batches and settle on %s',
  async failure => {
    const { worker, loading, model, events, abort, send, panels, posted } = fixture(
      failure === 'model' || failure === 'finish' ? failure : null,
    );
    await posted;
    model();
    if (failure === 'abort') abort.abort();
    if (failure === 'worker') worker.onmessageerror!.call(worker, {} as MessageEvent);
    if (failure === 'finish') {
      panels();
      send({ done: true });
    }
    await expect(loading).rejects.toBeDefined();
    expect(events).toEqual([
      'start',
      'got jetta',
      'close jetta',
      ...(failure === 'finish' ? ['close plates', 'close panels'] : []),
      'stop',
    ]);
  },
);

test('a reply already being dispatched closes its images even after termination', async () => {
  const { abort, events, loading, model, panels, posted } = fixture();
  await posted;
  abort.abort();
  await expect(loading).rejects.toBeDefined();
  model();
  panels();
  expect(events).toEqual(['start', 'stop', 'close jetta', 'close plates', 'close panels']);
});

test('wait for the car manifest while the worker starts', async () => {
  const manifest = pendingManifest();
  const { events, loading, send, posted } = fixture(null, () => manifest.promise);
  expect(events).toEqual([]);
  manifest.resolve(request);
  await posted;
  expect(events).toEqual(['start']);
  send({ done: true });
  await loading;
  expect(events).toEqual(['start', 'done', 'stop']);
});

test('a rejected car manifest stops the worker without posting orders', async () => {
  const { events, loading } = fixture(null, async () => {
    throw new Error('manifest');
  });
  await expect(loading).rejects.toThrow('manifest');
  expect(events).toEqual(['stop']);
});

test.each(['abort', 'worker'] as const)(
  'a late car manifest cannot post to a stopped worker after %s',
  async failure => {
    const manifest = pendingManifest();
    const { events, loading, worker, abort } = fixture(null, () => manifest.promise);
    if (failure === 'abort') abort.abort();
    else worker.onerror!.call(worker, { message: 'worker unavailable' } as ErrorEvent);
    await expect(loading).rejects.toBeDefined();
    manifest.resolve(request);
    await manifest.promise;
    expect(events).toEqual(['stop']);
  },
);
