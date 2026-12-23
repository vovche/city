import type { Edit, after as afterMarker } from './city-tile-hooks';

function directImport(input: string, damage: string, failure: string): Edit {
  return [
    `return await direct(scene, url, ${input});`,
    `bench.mark(trace, 'importAttempt', {type:'bct1'});
     const directAt = performance.now();
     try {
       const chunk = await direct(scene, url, ${input});
       bench.mark(trace, 'importer', {type:'bct1', boundBatches:chunk.__cityBoundBatches});
       return chunk;
     } catch (error) {
       if (!scene.isDisposed) bench.mark(trace, 'fallbackReason', {
         type: error instanceof InvalidBinaryTileError
           ? '${damage}' : '${failure}'
       });
       throw error;
     } finally { bench.wall(trace, 'bct1Import', directAt); }`,
  ];
}

function recover(statement: string): Edit {
  return [
    statement,
    `const recoveryAt = performance.now();
    try { ${statement} } finally { bench.wall(trace, 'recovery', recoveryAt); }`,
  ];
}

export function cityImportHooks(after: typeof afterMarker): Edit[] {
  return [
    ['  bctBytes?: number,\n', '  bctBytes?: number,\n  trace?: ReturnType<typeof bench.begin>,\n'],
    [
      '  workerSource: boolean,\n  scene?: Scene,',
      '  workerSource: boolean,\n  trace?: ReturnType<typeof bench.begin>,\n  scene?: Scene,',
    ],
    after(
      "import { isBinaryTile, MAX_PACKET_BYTES } from './tile-binary';",
      "import { InvalidBinaryTileError } from './tile-binary';",
    ),
    directImport('packet', 'damagedSidecar', 'sidecarImportFailed'),
    directImport('input.buffer, prepared', 'damagedPacket', 'directImportFailed'),
    directImport('input.buffer', 'damagedPacket', 'directImportFailed'),
    after(
      'packet = await sibling(url, bctBytes);\n    } catch (error) {\n      if (scene.isDisposed) throw error;',
      `bench.mark(trace, 'fallbackReason', {
          type:['Invalid BCT1 size','BCT1 size mismatch'].includes(error?.message)
            ? 'damagedSidecar' : 'sidecarUnavailable'
        });`,
    ),
    after(
      'if (asset.workerPacket && !returnedGlb) {',
      "if (!packet) bench.mark(trace, 'fallbackReason', {type:'damagedPacket'});",
    ),
    recover(
      'input = (await modelSource(url, bytes, () => {}, decode, false, false, scene)).source;',
    ),
    recover('input = asset.original ? new Uint8Array(await asset.original.arrayBuffer()) : url;'),
    after(
      'if (scene?.isDisposed || error instanceof HttpError) throw error;',
      `if (trace?.tile) bench.mark(trace, 'fallbackReason', {
          type:error?.message === 'tile worker crashed' ? 'workerCrash' : 'workerSourceFailure'
        });`,
    ),
    after(
      'if (err instanceof HttpError) throw err;',
      `if (trace?.tile) bench.mark(trace, 'fallbackReason', {
          type:err?.message === 'tile worker crashed' ? 'workerCrash' : 'decodeFailure'
        });`,
    ),
    after('let glb: ArrayBuffer | undefined;', 'const workerDetail = {};'),
    ['glb = binary', 'const sourceAt = performance.now(); try { glb = binary'],
    after(
      ': await decode.loadSource(url, bytes);',
      `} finally {
        const sourceEnd = performance.now();
        bench.mark(trace, 'workerSource', {start:sourceAt, end:sourceEnd, clock:'wall'});
        const timing = glb?.__cityTiming;
        if (!timing) workerDetail.workerTimingError = 'missing';
        else {
          const {offset, rawBytes, replyBytes, preparedBytes, preparedSurfaceBytes, preparedBatches, start, received, transform, end} = timing;
          Object.assign(workerDetail, {rawBytes, replyBytes, preparedBytes, preparedSurfaceBytes, preparedBatches});
          const first = start + offset, last = end + offset;
          const left = first - sourceAt, right = last - sourceEnd;
          const correction = left < 0 ? -left : right > 0 ? -right : 0;
          // Allow two 0.1 ms ticks plus arithmetic roundoff at the page clock's scale.
          const maxCorrectionMs = 0.2 + Number.EPSILON * Math.max(1, Math.abs(sourceAt), Math.abs(sourceEnd));
          if (![offset,start,received,transform,end,left,right].every(Number.isFinite))
            workerDetail.workerTimingError = 'nonfinite';
          else if (start > received || received > transform || transform > end)
            workerDetail.workerTimingError = 'nonmonotone';
          else if (end - start > sourceEnd - sourceAt)
            workerDetail.workerTimingError = 'tooLong';
          else if (Math.abs(correction) > maxCorrectionMs)
            workerDetail.workerTimingError = 'skew';
          if (workerDetail.workerTimingError) {
            if (Number.isFinite(left)) workerDetail.workerStartDeltaMs = left;
            if (Number.isFinite(right)) workerDetail.workerEndDeltaMs = right;
          } else {
            if (correction) workerDetail.workerCorrectionMs = correction;
            // Anchor the corrected edge and keep every worker-local interval intact.
            const pageTime = t => correction > 0 ? sourceAt + (t - start)
              : correction < 0 ? sourceEnd - (end - t) : t + offset;
            bench.mark(trace, 'workerReceive', {start:pageTime(start), end:pageTime(received), clock:'wall', rawBytes});
            bench.mark(trace, 'workerTransform', {start:pageTime(transform), end:pageTime(end), clock:'wall', replyBytes});
          }
        }
      }`,
    ),
    after(
      'if (glb) {',
      `
        bench.mark(trace, glb.__cityFallback ? 'decodeFallback' : 'decoded', workerDetail);
        if (trace?.tile && glb.__cityTiming?.sizeMismatch)
          bench.mark(trace, 'fallbackReason', {type:'sizeMismatch'});
        else if (trace?.tile && glb.__cityFallback)
          bench.mark(trace, 'fallbackReason', {type:'decodeFailure'});
        else if (trace?.tile && binary && isCompleteGlb(glb))
          bench.mark(trace, 'fallbackReason', {type:'unsupportedGlb'});`,
    ),
    [
      'return { source: new Uint8Array(await decode(buffer, binary)), original: cached };',
      `
      const decodeAt = performance.now();
      let decoded;
      try { decoded = await decode(buffer, binary); }
      finally { bench.wall(trace, 'workerDecode', decodeAt); }
      bench.mark(trace, 'decoded');
      if (trace?.tile && binary && isCompleteGlb(decoded))
        bench.mark(trace, 'fallbackReason', {type:'unsupportedGlb'});
      return { source: new Uint8Array(decoded), original: cached };
    `,
    ],
    [
      'const asset = await modelSource(url, bytes, onProgress, decode, convert, workerSource, scene);',
      `
      const assetAt = performance.now();
      let asset;
      try { asset = await modelSource(url, bytes, onProgress, decode, convert, workerSource, trace, scene); }
      finally { bench.wall(trace, 'modelSource', assetAt); }
    `,
    ],
    ['decode, false, false, scene)', 'decode, false, false, trace, scene)'],
    after(
      '  let result;',
      "bench.mark(trace, 'importAttempt', {type:'gltf'}); const loaderAt = performance.now(); bench.mark(trace, 'loaderBegin');",
    ),
    [
      '  } finally {\n    asset.dispose?.();',
      "  } finally {\n    bench.wall(trace, 'glbLoader', loaderAt);\n    asset.dispose?.();",
    ],
    [
      '  const materials = newMaterials(result.meshes, before);',
      `
      bench.mark(trace, 'loaderResolved');
      const chunk = bench.span(trace, 'prepareMaterials', () => {
      const materials = newMaterials(result.meshes, before);
    `,
    ],
    [
      'roots: roots.length ? roots : newRootsOf(scene, beforeNodes),\n  };',
      `roots: roots.length ? roots : newRootsOf(scene, beforeNodes), }; });
         bench.mark(trace, 'importer', {type:'gltf'});
         return chunk;`,
    ],
  ];
}
