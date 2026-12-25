// `bun build.ts` in this folder: bundles the Worker and lays it out the way `cf deploy --prebuilt`
// reads it, so the project needs neither Wrangler nor another package. Uploads nothing.
//   cf deploy --prebuilt --dry-run   checks the result
// The layout is «Build Output Specification» v0 of cf 1.0.0-beta.12: a draft, it may change with cf.
// The secret STATS_KEY (16 characters or more) opens the report; it is set in Cloudflare, not here.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const NAME = 'city-server';
const ORIGINS = ['https://city.lyshenko.com'];
const COMPATIBILITY_DATE = '2026-09-30';

const OUT = join(import.meta.dir, '.cloudflare/output/v0');
const WORKER = join(OUT, 'workers/default');

await rm(OUT, { recursive: true, force: true });
await mkdir(join(WORKER, 'bundle'), { recursive: true });
const built = await Bun.build({
  entrypoints: [join(import.meta.dir, 'src/index.ts')],
  outdir: join(WORKER, 'bundle'),
  naming: 'worker.js',
  target: 'browser',
  format: 'esm',
  external: ['cloudflare:workers'],
  minify: true,
});
const text = (value: string) => ({ type: 'text', value });
const config = {
  name: NAME,
  compatibilityDate: COMPATIBILITY_DATE,
  exports: {
    Stats: { type: 'durable-object', storage: 'sqlite' },
    Room: { type: 'durable-object', storage: 'sqlite' },
  },
  env: {
    STATS: { type: 'durable-object', worker: NAME, exportName: 'Stats' },
    ROOMS: { type: 'durable-object', worker: NAME, exportName: 'Room' },
    ORIGINS: text(ORIGINS.join(',')),
  },
  manifest: {
    type: 'complete',
    mainModule: 'worker.js',
    modules: { 'worker.js': { type: 'esm' } },
  },
};
await writeFile(join(WORKER, 'worker.config.json'), JSON.stringify(config));
await writeFile(
  join(OUT, 'config.json'),
  JSON.stringify({ buildContext: { mode: 'production', isPreview: false } }),
);
console.log(`${NAME}: ${built.outputs[0]!.size} bytes in ${WORKER}`);
