// Asks the worker for landmark pages. The worker starts with the first model and is a thread of
// its own: a model of 100,000 triangles never keeps a tile waiting.
import type { CityPage } from '../page-format';
import type { HeroReply, HeroRequest } from './hero-worker';

export interface HeroClient {
  load(query: Omit<HeroRequest, 'request'>): Promise<CityPage>;
  dispose(): void;
}

export function createHeroClient(): HeroClient {
  let worker: Worker | null = null;
  let next = 1;
  const waiting = new Map<number, { resolve(page: CityPage): void; reject(error: Error): void }>();

  function fail(text: string): void {
    worker?.terminate();
    worker = null;
    for (const { reject } of waiting.values()) reject(new Error(text));
    waiting.clear();
  }
  function start(): Worker {
    const made = new Worker(new URL('./hero-worker.ts', import.meta.url), { type: 'module' });
    made.onmessage = ({ data }: MessageEvent<HeroReply>) => {
      const entry = waiting.get(data.request);
      waiting.delete(data.request);
      if ('page' in data) entry?.resolve(data.page);
      else entry?.reject(new Error(data.error));
    };
    made.onerror = () => fail('The landmark worker crashed');
    return made;
  }
  return {
    load(query) {
      worker ??= start();
      const request = next++;
      return new Promise((resolve, reject) => {
        waiting.set(request, { resolve, reject });
        worker!.postMessage({ ...query, request } satisfies HeroRequest);
      });
    },
    dispose: () => fail('The landmark client is closed'),
  };
}
