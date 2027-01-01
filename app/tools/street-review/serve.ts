// The page where the owner accepts or rejects every changed street:
//   bun tools/street-review/serve.ts [--dir ../.cache/street-review] [--port 41080] [--host 127.0.0.1]
//     [--before <package> --after <package> [--town sumy=<package after the change>]
//      [--after-street street.json]]
// With two packages every picture also opens as a live town, drawn by the graphics card of the viewer.
// Reads <dir>/plan.json and <dir>/shots; keeps the answers in <dir>/decisions.json.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, normalize, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { serveCity } from '../city-bench-host';
import type { PlannedStreet } from './plan';

const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    dir: { type: 'string', default: '../.cache/street-review' },
    port: { type: 'string', default: '41080' },
    host: { type: 'string', default: '127.0.0.1' },
    before: { type: 'string' },
    after: { type: 'string' },
    'after-street': { type: 'string' },
    'before-street': { type: 'string' },
    'before-town': { type: 'string', multiple: true, default: [] },
    dist: { type: 'string', default: resolve(import.meta.dir, '../../dist') },
    town: { type: 'string', multiple: true, default: [] },
  },
});
const dir = resolve(values.dir);
const answersFile = join(dir, 'decisions.json');
const VERDICTS = ['ok', 'no', 'none'] as const;

interface Answer {
  verdict: (typeof VERDICTS)[number];
  note: string;
  at: string;
}
const DIST = resolve(values.dist);
/** Ports of the two live towns: the ones after the page. */
const live = (['before', 'after'] as const).flatMap((side, i) => {
  const root = values[side];
  if (!root) return [];
  const port = Number(values.port) + 1 + i;
  const list = side === 'after' ? values.town : values['before-town'];
  const towns = Object.fromEntries(list.map(t => t.split('=') as [string, string]));
  const street = values[`${side}-street`];
  const files: Record<string, string> = street
    ? { '/assets/things/street.json': resolve(street) }
    : {};
  serveCity(resolve(root), DIST, port, true, towns, files);
  return [[side, port] as const];
});

const readAnswers = (): Record<string, Answer> =>
  existsSync(answersFile) ? JSON.parse(readFileSync(answersFile, 'utf8')) : {};

const server = Bun.serve({
  port: Number(values.port),
  hostname: values.host,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === '/') return new Response(Bun.file(join(import.meta.dir, 'page.html')));
    if (pathname === '/plan.json') {
      // Streets with their pictures ready come first while the others are still being taken.
      const plan = JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8')) as PlannedStreet[];
      const ready = (s: PlannedStreet): boolean =>
        s.shots.length > 0 &&
        s.shots.every((_, i) => ['before', 'after'].every(side => existsSync(join(dir, 'shots', s.slug, `${i + 1}-${side}.jpg`)))); // prettier-ignore
      const rows = plan.map(s => ({ ...s, ready: ready(s) }));
      return Response.json(rows.sort((a, b) => Number(b.ready) - Number(a.ready)), { headers: { 'cache-control': 'no-store' } }); // prettier-ignore
    }
    if (pathname === '/live.json') return Response.json(Object.fromEntries(live));
    if (pathname === '/decisions.json' && request.method === 'GET')
      return Response.json(readAnswers(), { headers: { 'cache-control': 'no-store' } });
    if (pathname === '/decisions.json' && request.method === 'POST') {
      // A page of another site cannot send this type without asking first.
      if (!request.headers.get('content-type')?.startsWith('application/json'))
        return new Response('json only', { status: 415 });
      const { slug, verdict, note } = (await request.json()) as Record<string, unknown>;
      const known = JSON.parse(readFileSync(join(dir, 'plan.json'), 'utf8')) as { slug: string }[];
      if (!known.some(s => s.slug === slug) || !VERDICTS.includes(verdict as Answer['verdict']))
        return new Response('unknown street or verdict', { status: 400 });
      const answers = readAnswers();
      answers[slug as string] = {
        verdict: verdict as Answer['verdict'],
        note: String(note ?? '').slice(0, 2000),
        at: new Date().toISOString(),
      };
      writeFileSync(`${answersFile}.new`, JSON.stringify(answers, null, 1));
      renameSync(`${answersFile}.new`, answersFile);
      return Response.json(answers[slug as string]);
    }
    const file = normalize(join(dir, pathname));
    if (
      pathname.startsWith('/shots/') &&
      file.startsWith(join(dir, 'shots') + '/') &&
      existsSync(file)
    )
      return new Response(Bun.file(file), { headers: { 'cache-control': 'no-cache' } });
    return new Response('not found', { status: 404 });
  },
});
console.log(`http://${values.host}:${server.port}/`);
