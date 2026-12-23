import type { Plugin } from 'vite';
import { after, type Edit } from './city-tile-hooks';

export const clientTiming = after(
  'const reply = event.data;',
  `
      if (reply.cityFallback) Object.defineProperty(reply.glb, '__cityFallback', {value:true});
      if (reply.cityTiming) Object.defineProperty(reply.glb, '__cityTiming', {
        value: {...reply.cityTiming, offset: reply.cityOrigin - performance.timeOrigin}
      });
      if (reply.cityResources) {
        const offset = reply.cityOrigin - performance.timeOrigin;
        if (!Number.isFinite(offset)) return;
        for (const resource of reply.cityResources) bench.workerResources.push({
          ...resource,
          startTime: resource.startTime + offset,
          fetchStart: resource.fetchStart && resource.fetchStart + offset,
          responseStart: resource.responseStart && resource.responseStart + offset,
          responseEnd: resource.responseEnd && resource.responseEnd + offset,
        });
        return;
      }`,
);

// Concurrent fetches share a timeline. Publish all completed tile entries in
// one drain so the lap can see them even while their decoders are still busy.
const workerTiming = `
const cityPending = new Map();
function cityFlush(id) {
  const cityResources = [];
  for (const entry of performance.getEntriesByType('resource')) {
    if (entry.initiatorType !== 'fetch') continue;
    for (const pending of cityPending.values()) {
      if (entry.name !== pending.url) continue;
      const {name,startTime,responseEnd,duration,initiatorType,fetchStart,responseStart,
        responseStatus,transferSize,encodedBodySize,decodedBodySize} = entry;
      cityResources.push({name,startTime,responseEnd,duration,initiatorType,fetchStart,
        responseStart,responseStatus,transferSize,encodedBodySize,decodedBodySize});
      break;
    }
  }
  performance.clearResourceTimings();
  if (cityResources.length) postMessage({id, cityOrigin: performance.timeOrigin, cityResources});
}
function cityReply(reply, transfer = [], surfaceBuffers = []) {
  const pending = cityPending.get(reply.id);
  if (!pending) return reply;
  const end = performance.now();
  cityFlush(reply.id);
  cityPending.delete(reply.id);
  if (!reply.glb) return reply;
  const {start, received, transform, rawBytes, sizeMismatch} = pending;
  return {...reply, cityFallback: pending.fallback, cityOrigin: performance.timeOrigin,
    cityTiming: {start, received, transform, end, rawBytes, sizeMismatch, replyBytes:reply.glb.byteLength,
      preparedBytes: transfer.reduce((sum,buffer) => sum + (buffer === reply.glb ? 0 : buffer.byteLength), 0),
      preparedSurfaceBytes: surfaceBuffers.reduce((sum, buffer) => sum + buffer.byteLength, 0),
      preparedBatches: reply.prepared?.batches.length ?? 0}};
}
`;

const edits: Edit[] = [
  after(
    'const { url, bytes } = request;',
    `
    const cityRequest = {url:new URL(url,self.location.href).href, fallback:false};
    cityPending.set(request.id, cityRequest);
    cityRequest.start = performance.now();`,
  ),
  after(
    'const glb = await response.arrayBuffer();',
    `
    cityRequest.received = performance.now();
    cityRequest.rawBytes = glb.byteLength;
    // A cache miss fetches inside resolveCachedBlob and also returns a Blob.
    cityFlush(request.id);`,
  ),
  after(
    'const binary = request.binary === true && (bytes == null || bytes === glb.byteLength);',
    `cityRequest.sizeMismatch = request.binary === true && !binary;
    cityRequest.transform = performance.now();`,
  ),
  [
    'return decodeMeshoptGlb(glb, MeshoptDecoder, binary).catch(() => glb);',
    `return decodeMeshoptGlb(glb, MeshoptDecoder, binary).catch(() => {
     cityRequest.fallback = true;
     return glb;
   });`,
  ],
  [
    'postMessage(reply, transfer);',
    'postMessage(cityReply(reply, transfer, surfaceBuffers), transfer);',
  ],
  ['postMessage(reply, [glb]);', 'postMessage(cityReply(reply), [glb]);'],
  ['postMessage(reply);', 'postMessage(cityReply(reply));'],
];

export function cityWorkerPlugin(): Plugin {
  let seen = false;
  return {
    name: 'bell-city-worker-trace',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/src/render/tile-worker.ts')) return;
      if (seen) throw Error('Duplicate city tile worker');
      seen = true;
      for (const [marker, replacement] of edits) {
        if (code.split(marker).length !== 2)
          throw Error('Missing or ambiguous tile worker marker: ' + marker);
        code = code.replace(marker, () => replacement);
      }
      return workerTiming + code;
    },
    buildEnd(error) {
      if (!error && !seen) this.error('City trace missed tile-worker.ts');
    },
  };
}
