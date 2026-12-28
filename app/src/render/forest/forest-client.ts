// Asks the workers of the forest once each; a worker ends with its answer.
import type { TreeTops } from '../city/water/tree-tops';
import type { ForestData } from './forest-data';
import type { ForestRequest } from './forest-worker';
import type { TreeLibrary } from './tree-library';
import type { TreesRequest } from './tree-worker';

function ask<T>(
  worker: Worker,
  request: unknown,
  signal: AbortSignal,
  onTops?: (tops: TreeTops) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('The forest was closed')));
    worker.onmessage = ({
      data,
    }: MessageEvent<{ data: T } | { tops: TreeTops } | { error: string }>) => {
      if ('tops' in data) onTops?.(data.tops);
      else if ('data' in data) resolve(data.data);
      else reject(new Error(data.error));
    };
    worker.onerror = event => reject(new Error(event.message));
    worker.onmessageerror = () => reject(new Error('Could not read the forest worker reply'));
    worker.postMessage(request);
  }).finally(() => worker.terminate());
}

export const loadForest = (
  request: ForestRequest,
  signal: AbortSignal,
  onTops: (tops: TreeTops) => void,
): Promise<ForestData> =>
  ask(
    new Worker(new URL('./forest-worker.ts', import.meta.url), { type: 'module' }),
    request,
    signal,
    onTops,
  );

/** Null when the build has no library. */
export const loadTrees = (
  request: TreesRequest,
  signal: AbortSignal,
): Promise<TreeLibrary | null> =>
  ask(
    new Worker(new URL('./tree-worker.ts', import.meta.url), { type: 'module' }),
    request,
    signal,
  );
