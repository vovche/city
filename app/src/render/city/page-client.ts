// Asks the page workers for tiles. A worker that dies is replaced once per request.
import { HttpError } from '../../app/world-cache';
import type { BuiltPage } from './page-build';
import type { PageReply, PageRequest } from './page-worker';

export type PageQuery = Omit<PageRequest, 'request'>;

export interface PageClient {
  load(query: PageQuery): Promise<BuiltPage>;
  dispose(): void;
}

interface Waiting {
  query: PageQuery;
  url: string;
  retried: boolean;
  resolve(built: BuiltPage): void;
  reject(error: Error): void;
}

/** The part of `Worker` the client uses, so that tests can answer without one. */
export type PageWorkerLike = Pick<Worker, 'postMessage' | 'terminate'> & {
  onmessage: ((event: MessageEvent<PageReply>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
};

const spawnWorker = (): PageWorkerLike =>
  new Worker(new URL('./page-worker.ts', import.meta.url), { type: 'module' });

/** `onDead`: a worker crashed twice on the same tile; somebody else must draw the town. */
export function createPageClient(
  workers = 1,
  onDead: () => void = () => {},
  spawn = spawnWorker,
): PageClient {
  const lanes = Array.from({ length: workers }, () => ({
    worker: null as PageWorkerLike | null,
    waiting: new Map<number, Waiting>(),
  }));
  type Lane = (typeof lanes)[number];
  let nextRequest = 1;
  let disposed = false;

  const post = (lane: Lane, request: number, { query }: Waiting): void =>
    start(lane).postMessage({ ...query, request } satisfies PageRequest);

  function start(lane: Lane): PageWorkerLike {
    if (lane.worker) return lane.worker;
    const worker = spawn();
    lane.worker = worker;
    worker.onmessage = ({ data }) => {
      const entry = lane.waiting.get(data.request);
      if (!entry) return;
      lane.waiting.delete(data.request);
      if ('built' in data) entry.resolve(data.built);
      else if (data.status) entry.reject(new HttpError(data.status, entry.url));
      else entry.reject(new Error(data.error));
    };
    worker.onerror = () => {
      if (lane.worker !== worker) return;
      worker.terminate();
      lane.worker = null;
      let dead = false;
      for (const [request, entry] of lane.waiting) {
        if (entry.retried) {
          dead = true;
          lane.waiting.delete(request);
          entry.reject(new Error('The page worker crashed'));
        } else {
          entry.retried = true;
          post(lane, request, entry);
        }
      }
      if (dead && !disposed) onDead();
    };
    return worker;
  }

  return {
    load(query) {
      if (disposed) return Promise.reject(new Error('The page client is closed'));
      const lane = lanes.reduce((a, b) => (b.waiting.size < a.waiting.size ? b : a));
      const request = nextRequest++;
      return new Promise((resolve, reject) => {
        const entry: Waiting = { query, url: query.url, retried: false, resolve, reject };
        lane.waiting.set(request, entry);
        post(lane, request, entry);
      });
    },
    dispose() {
      disposed = true;
      for (const lane of lanes) {
        lane.worker?.terminate();
        lane.worker = null;
        for (const entry of lane.waiting.values())
          entry.reject(new Error('The page client is closed'));
        lane.waiting.clear();
      }
    },
  };
}
