// Takes the pictures of plan.ts: every place with the map before the change and with the map after it.
//   bun tools/street-review/shoot.ts --plan plan.json --before <package> --after <package> --out <dir>
//     [--after-street street.json] [--size 800x500] [--quality low] [--only before|after] [--gpu]
//     [--town sumy=<package>] [--before-town sumy=<package>]  the packages of the other towns
//     [--before-street street.json]  the street things before the change
//     [--dist <build>] [--failures <file>] [--keep-bad] [--requests <file>]
//     [--mesa]  draw with Mesa (llvmpipe without a card): the same picture as SwiftShader, sooner
// Only the scene is on the pictures. Pictures that exist are kept, so an interrupted run goes on.
// Both maps stay open, and a street is finished on both before the next one is started.
// A picture with the eye off its place or with files still loading is not kept: the run ends with
// code 1, and a second run with --keep-bad keeps such pictures and lists them in --failures.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { launchBenchChrome, serveCity } from '../city-bench-host';
import type { PlannedStreet, Shot } from './plan';

const APP = resolve(import.meta.dir, '../..');
const { values } = parseArgs({
  args: process.argv.slice(2),
  options: {
    plan: { type: 'string', default: 'plan.json' },
    before: { type: 'string', default: join(APP, 'public/okhtyrka') },
    after: { type: 'string' },
    'after-street': { type: 'string' },
    'before-street': { type: 'string' },
    'before-town': { type: 'string', multiple: true, default: [] },
    dist: { type: 'string', default: join(APP, 'dist') },
    failures: { type: 'string' },
    'keep-bad': { type: 'boolean', default: false },
    requests: { type: 'string' },
    out: { type: 'string', default: '../.cache/street-review' },
    size: { type: 'string', default: '800x500' },
    quality: { type: 'string', default: 'low' },
    only: { type: 'string' },
    town: { type: 'string', multiple: true, default: [] },
    gpu: { type: 'boolean', default: false },
    mesa: { type: 'boolean', default: false },
  },
});
const [width, height] = values.size.split('x').map(Number) as [number, number];
/** Of two switches of one name Chrome takes the later one: these replace SwiftShader. */
const MESA = ['--enable-gpu', '--use-gl=angle', '--use-angle=gl-egl'];
const READY_MS = 600_000;
const START_ATTEMPTS = 3;
/**
 * A new place is ready when its tiles stay the same for two looks with no file in flight. The limit
 * only ends a stuck wait: without a graphics card one frame can take a minute.
 */
const SETTLE_MS = 600_000;
/** Looks in a row that must find the tiles unchanged. Cars and people never stop changing. */
const CALM_LOOKS = 2;
/** And no file was asked for this long: the layers of a survey tile arrive one after another. */
const QUIET_MS = 3_000;
/** Frames that carry the last sharp surfaces to the renderer, once for every browser. */
const WARM_FRAMES = 30;
/** The picture is taken again until its size repeats this closely, this many times at most. */
const SAME_SHARE = 0.005;
const PICTURES = 5;
/** The page may call this computer only: the game would ask its server on the internet. */
const LOCAL_ONLY = '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1';
/** The eye may differ this much from the planned height, m. */
const LIFT_M = 0.5;
const SURVEY_ROUTES: Record<string, string> = { Суми: 'sumy', Полтава: 'poltava' };
const plan = JSON.parse(readFileSync(values.plan, 'utf8')) as PlannedStreet[];
const out = resolve(values.out);

/** The streets in the order of a walk, so that most tiles of the next one are loaded already. */
function walk(streets: PlannedStreet[]): PlannedStreet[] {
  const rest = streets.filter(s => s.shots.length);
  const order: PlannedStreet[] = [];
  let [x, z] = [0, 0];
  const far = (s: PlannedStreet) => Math.hypot(s.shots[0]!.x - x, s.shots[0]!.z - z);
  while (rest.length) {
    const next = rest.reduce((best, s) => (far(s) < far(best) ? s : best));
    rest.splice(rest.indexOf(next), 1);
    order.push(next);
    ({ x, z } = next.shots.at(-1)!);
  }
  return order;
}

const townsOf = (list: string[]) =>
  Object.fromEntries(list.map(t => t.split('=') as [string, string]));
const towns = { before: townsOf(values['before-town']), after: townsOf(values.town) };
let rejected = 0;

type Side = 'before' | 'after';
interface Surfaces {
  surfaces: { name: string }[];
}
const poseOf = ({ x, y, z, yaw, pitch }: Shot) => ({ x, y, z, yaw, pitch });
const streetOf = (path?: string) => path && resolve(path);

/** One town with one of the two maps in its own browser, started at its first picture. */
async function open(side: Side, town: string, first: Shot) {
  const root = resolve(values[side]!);
  const street = streetOf(values[`${side}-street`]);
  // Served, not intercepted by the page: interception turns the cache of the browser off.
  const files: Record<string, string> = street ? { '/assets/things/street.json': street } : {};
  const server = serveCity(root, resolve(values.dist), 0, true, towns[side], files);
  const switches = values.mesa ? [LOCAL_ONLY, ...MESA] : [LOCAL_ONLY];
  const browser = await launchBenchChrome(false, values.gpu, false, switches);
  const close = async (): Promise<void> => {
    await browser.close();
    server.stop();
  };
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(READY_MS);
  page.on('pageerror', e => console.error(`[${side}] ${e.message}`));
  const requests = values.requests;
  if (requests)
    page.on('response', async r => {
      const body = await r.body().catch(() => null);
      const hash = body ? new Bun.CryptoHasher('sha256').update(body).digest('hex') : '-';
      const path = decodeURIComponent(new URL(r.url()).pathname);
      appendFileSync(requests, `${side}\t${r.status()}\t${hash}\t${path}\n`);
    });
  // Survey tiles are not in the streaming statistics: the requests in flight tell about them.
  const loading = new Set<object>();
  let asked = Date.now();
  page.on('request', r => {
    loading.add(r);
    asked = Date.now();
  });
  const arrived = new Set<string>();
  page.on('requestfinished', r => {
    loading.delete(r);
    arrived.add(new URL(r.url()).pathname);
  });
  page.on('requestfailed', r => loading.delete(r));
  const { x, y, z, yaw, pitch } = poseOf(first);
  // A survey town also needs its package. Always start in the free camera: with a route alone the
  // game starts in a car, and the tiles would keep streaming around that car, not the camera.
  const route = SURVEY_ROUTES[town];
  const query = `frozen=1&time=day&weather=clear&season=summer&city=pages&quality=${values.quality}&freecam=${[x, y, z, yaw, pitch].join(',')}${route ? `&route=${route}` : ''}`;
  // On a busy machine the start of the town may give up on its first tiles: ask again.
  for (let attempt = 1; ; attempt++) {
    try {
      await page.goto(`${server.url}/drive?${query}`);
      await page.waitForFunction(() => window.__bell !== undefined);
      await page.evaluate(() => window.__bell!.ready);
      break;
    } catch (error) {
      if (attempt === START_ATTEMPTS) throw error;
      console.error(`[${side}] start ${attempt} failed: ${String(error).split('\n')[0]}`);
    }
  }
  await page.addStyleTag({ content: 'body > :not(#scene) { visibility: hidden !important; }' });

  const settle = (limit: number) =>
    page.evaluate(
      async ({ limit, looks }) => {
        const bell = window.__bell!;
        const until = Date.now() + limit;
        let calm = 0;
        let was = '';
        while (calm < looks && Date.now() < until) {
          await bell.renderOnce();
          await new Promise(r => setTimeout(r, 120));
          const { tiles } = bell.stats() as { tiles?: { deferred: number } };
          const now = JSON.stringify(tiles ?? null);
          calm = now === was && !tiles?.deferred ? calm + 1 : 0;
          was = now;
        }
      },
      { limit, looks: CALM_LOOKS },
    );
  const render = () => page.evaluate(() => window.__bell!.renderOnce());
  const busy = (): boolean => loading.size > 0 || Date.now() - asked < QUIET_MS;
  const arrive = async (): Promise<void> => {
    const until = Date.now() + SETTLE_MS;
    do {
      if (busy()) await Bun.sleep(300);
      await settle(Math.max(0, until - Date.now()));
    } while (busy() && Date.now() < until);
  };
  // The renderer swaps the blurred surfaces for sharp ones in the background, a little with every
  // frame: a picture taken before the end has a smooth ground.
  let warm = false;
  const warmUp = async (): Promise<void> => {
    const list = join(resolve(values.dist), 'assets/surfaces/surfaces.json');
    const { surfaces } = JSON.parse(readFileSync(list, 'utf8')) as Surfaces;
    const wanted = surfaces.map(({ name }) => `/assets/surfaces/${name}-r.webp`);
    const until = Date.now() + SETTLE_MS;
    while (wanted.some(path => !arrived.has(path))) {
      if (Date.now() > until) throw Error(`[${side}] the sharp surfaces did not arrive`);
      await render();
    }
    for (let n = 0; n < WARM_FRAMES; n++) await render();
    warm = true;
  };

  /** False when the picture is not good enough to keep. */
  async function take(shot: Shot, file: string): Promise<boolean> {
    await page.evaluate(p => window.__bell!.camera.set(p), poseOf(shot));
    await arrive();
    if (!warm) await warmUp();
    // Until the ground of a new place is loaded, the floor of the camera may lift the eye far
    // above the road, and it stays up there: put it back now that the ground is here.
    const lift = () => page.evaluate(y => window.__bell!.camera.get().y - y, shot.y);
    const bad: string[] = [];
    if (Math.abs(await lift()) > LIFT_M) {
      await page.evaluate(p => window.__bell!.camera.set(p), poseOf(shot));
      await arrive();
      const left = await lift();
      if (Math.abs(left) > LIFT_M) bad.push(`eye ${left.toFixed(1)} m off`);
    }
    if (loading.size) bad.push(`still loading ${loading.size}`);
    if (bad.length) {
      console.error(`[${side}] ${bad.join(', ')}: ${file}`);
      if (!values['keep-bad']) return false;
      if (values.failures) appendFileSync(values.failures, `${side}\t${bad.join(', ')}\t${file}\n`);
    }
    // Textures are decoded after their files arrive: a picture that still changes is early.
    const shoot = () => page.screenshot({ type: 'jpeg', quality: 82 });
    let picture = await shoot();
    for (let n = 1; n < PICTURES; n++) {
      await render();
      const next = await shoot();
      const same = Math.abs(next.length - picture.length) <= SAME_SHARE * next.length;
      picture = next;
      if (same) break;
    }
    mkdirSync(join(file, '..'), { recursive: true });
    // A killed run must not leave half a picture that the next one would keep.
    await Bun.write(`${file}.part`, picture);
    renameSync(`${file}.part`, file);
    return true;
  }
  return { take, close };
}

const sides = (['before', 'after'] as const).filter(side => values.only !== (side === 'before' ? 'after' : 'before')); // prettier-ignore
if (sides.includes('after') && !values.after) throw Error('--after is required');
const opened = new Map<Side, Awaited<ReturnType<typeof open>>>();
try {
  for (const street of walk(plan))
    for (const side of sides)
      for (const [i, shot] of street.shots.entries()) {
        const file = join(out, 'shots', street.slug, `${i + 1}-${side}.jpg`);
        if (existsSync(file)) continue;
        const started = Date.now();
        let town = opened.get(side);
        if (!town) opened.set(side, (town = await open(side, street.town, shot)));
        if (await town.take(shot, file))
          console.log('saved', side, Date.now() - started, 'ms', file);
        else rejected++;
      }
} finally {
  await Promise.all([...opened.values()].map(town => town.close()));
}
if (rejected) process.exitCode = 1;
