// From app/ after map:pull, run bun tools/bench-page-worker.ts.
// For V8: bun build tools/bench-page-worker.ts --target=node --outfile=../.cache/bench.mjs
// then node ../.cache/bench.mjs. Compare the same runner, engine and map across revisions.
// Timings cover GLB decode through packed page and collision data, excluding I/O, hashing and GPU.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { WorldChunkManifest } from '../src/app/world-chunks';
import { buildPage, builtBuffers } from '../src/render/city/page-build';

const root = 'public/okhtyrka/';
const { chunks, world } = JSON.parse(
  readFileSync(root + 'chunks.json', 'utf8'),
) as WorldChunkManifest;
const digest = createHash('sha256');
const times = new Map<string, number[]>();
await MeshoptDecoder.ready;
for (const { id, glb, bounds, far } of chunks) {
  if (!bounds) throw Error(`Missing bounds for ${id}`);
  for (const variant of ['near', 'far'] as const) {
    const file = variant === 'near' ? glb : (far?.glb ?? glb);
    if (!/^[a-z0-9_-]+\.glb$/i.test(file)) throw Error(`Invalid tile filename ${file}`);
    const bytes = new Uint8Array(readFileSync(root + file)).buffer;
    const start = performance.now();
    const built = await buildPage(bytes, MeshoptDecoder, { id, variant, trim: true, bounds });
    const ms = performance.now() - start;
    const group = `${glb.startsWith('region-') ? 'region' : 'town'}-${variant}`;
    const list = times.get(group) ?? [];
    list.push(ms);
    times.set(group, list);

    digest.update(`${id} ${variant}\n`);
    for (const buffer of builtBuffers(built)) {
      digest.update(`${buffer.byteLength}:`);
      digest.update(new Uint8Array(buffer));
    }
  }
}

console.log(JSON.stringify({ world, buffersSha256: digest.digest('hex') }));
for (const [group, list] of times) {
  list.sort((a, b) => a - b);
  const p = (fraction: number) => list[Math.ceil(fraction * list.length) - 1]!;
  const totalMs = list.reduce((sum, ms) => sum + ms, 0);
  console.log(
    JSON.stringify({ group, pages: list.length, p50Ms: p(0.5), p95Ms: p(0.95), totalMs }),
  );
}
