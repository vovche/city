import { afterEach, expect, test } from 'bun:test';
import { topsOfTreesFile, type TreeTops } from '../../src/render/city/water/tree-tops';
import { loadForest } from '../../src/render/forest/forest-client';
import type { ForestData } from '../../src/render/forest/forest-data';
import type { ForestReply, ForestRequest } from '../../src/render/forest/forest-worker';

const original = globalThis.Worker;
afterEach(() => {
  globalThis.Worker = original;
});

const request: ForestRequest = {
  root: '/town',
  world: 'summer',
  frame: { x0: 0, z0: 0, width: 100 },
  sun: [0, 1, 0],
  conifers: true,
};

function observe() {
  const worker = {
    onmessage: null as null | ((event: { data: ForestReply }) => void),
    postMessage: (sent: ForestRequest) => expect(sent).toBe(request),
    stopped: false,
    terminate() {
      this.stopped = true;
    },
  };
  globalThis.Worker = class {
    constructor() {
      return worker;
    }
  } as unknown as typeof Worker;
  return worker;
}

test('the forest sends water its original crowns and continues building the town trees', async () => {
  const worker = observe();
  const crowns: TreeTops[] = [];
  const originalTrees = topsOfTreesFile({ species: ['oak'], trees: [[10, 7, 23, 1, 0, 0]] });
  const result = loadForest(request, new AbortController().signal, tops => crowns.push(tops));
  worker.onmessage!({ data: { tops: originalTrees } });
  const data = {} as ForestData;
  worker.onmessage!({ data: { data } });
  expect(await result).toBe(data);
  expect(crowns).toEqual([originalTrees]);
  expect(worker.stopped).toBe(true);
});

test('early crowns do not swallow a later forest error', async () => {
  const worker = observe();
  const crowns: TreeTops[] = [];
  const result = loadForest(request, new AbortController().signal, tops => crowns.push(tops));
  worker.onmessage!({ data: { tops: new Float32Array(0) } });
  worker.onmessage!({ data: { error: 'map failed' } });
  await expect(result).rejects.toThrow('map failed');
  expect(crowns).toHaveLength(1);
  expect(worker.stopped).toBe(true);
});

test('closing a session before the crowns arrive stops the worker', async () => {
  const worker = observe();
  const controller = new AbortController();
  const crowns: TreeTops[] = [];
  const result = loadForest(request, controller.signal, tops => crowns.push(tops));
  controller.abort();
  await expect(result).rejects.toThrow('The forest was closed');
  expect(crowns).toHaveLength(0);
  expect(worker.stopped).toBe(true);
});
