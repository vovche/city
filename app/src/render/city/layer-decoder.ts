// The worker that decodes pictures for the texture arrays, as a function that answers with layers.
import type { DecodedLayer, DecodeReply, DecodeRequest } from './surface-worker';

interface Answer {
  resolve(layers: DecodedLayer[]): void;
  reject(problem: Error): void;
}
type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;

export interface LayerDecoder {
  decode(request: WithoutId<DecodeRequest>): Promise<DecodedLayer[]>;
  dispose(): void;
}

export function createLayerDecoder(): LayerDecoder {
  const worker = new Worker(new URL('./surface-worker.ts', import.meta.url), { type: 'module' });
  const open = new Map<number, Answer>();
  let count = 0;
  worker.onmessage = ({ data }: MessageEvent<DecodeReply>) => {
    const answer = open.get(data.id);
    open.delete(data.id);
    if ('error' in data) answer?.reject(new Error(data.error));
    else answer?.resolve(data.layers);
  };
  worker.onerror = event => {
    for (const answer of open.values()) answer.reject(new Error(event.message));
    open.clear();
  };
  return {
    decode(request) {
      const id = count++;
      return new Promise((resolve, reject) => {
        open.set(id, { resolve, reject });
        worker.postMessage({ ...request, id } satisfies DecodeRequest);
      });
    },
    dispose: () => worker.terminate(),
  };
}
