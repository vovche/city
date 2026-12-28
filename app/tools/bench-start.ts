// Measure a fresh /drive navigation through the first seated frame on the local server.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Browser } from 'playwright-core';
import { READY_TIMEOUT_MS, ROOT, VIEWPORT } from './city-bench-options';
import {
  launchBenchChrome,
  preparePage,
  readRenderer,
  serveCity,
  withTimeout,
} from './city-bench-host';

const PHONE_VIEWPORT = { width: 414, height: 715 };
const PHONE_DPR = 2;

/** Chrome touch layout with browser bars taking some height. The GPU is still the host's. */
export function startProfile(phone: boolean, latencyMs: number) {
  if (!Number.isFinite(latencyMs) || latencyMs < 0)
    throw new Error('Pass a nonnegative --latency-ms');
  const quality = phone ? 'low' : 'high';
  return {
    route: `/drive?quality=${quality}&date=06-15&weather=clear&time=day&touch=${phone ? 1 : 0}&webgpu=0`,
    viewport: phone ? PHONE_VIEWPORT : VIEWPORT,
    deviceScaleFactor: phone ? PHONE_DPR : 1,
    isMobile: phone,
    hasTouch: phone,
    latencyMs,
  };
}

const MAX_ROUNDS = 50;
type Build = 'baseline' | 'current';

/** Alternate first place to avoid giving one build every coldest run. */
export function starts(rounds: number, paired: boolean): Build[] {
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > MAX_ROUNDS)
    throw new Error(`Pass --rounds from 1 to ${MAX_ROUNDS}`);
  const order: Build[] = [];
  for (let i = 0; i < rounds; i++) {
    if (paired && i % 2 === 0) order.push('baseline');
    order.push('current');
    if (paired && i % 2 === 1) order.push('baseline');
  }
  return order;
}

export function median(samples: number[]): number {
  if (samples.length === 0 || !samples.every(value => Number.isFinite(value) && value >= 0))
    throw new Error('Missing or invalid timing');
  const times = samples.toSorted((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  return times.length % 2 ? times[mid]! : (times[mid - 1]! + times[mid]!) / 2;
}

interface StartTimes {
  readyMs: number;
  drivingMs: number;
  worstFrameMs: number;
  firstPaintMs: number | null;
}

type Probe = Window & { startTimes?: Promise<StartTimes> };

/** Runs in the page before any game code. All times are relative to navigation start. */
function watchStart() {
  localStorage.setItem('bell-city-radio-v1', JSON.stringify({ power: false }));
  (window as Probe).startTimes = new Promise((resolve, reject) => {
    let readyMs = 0;
    let watching = false;
    let previous = 0;
    let seated = false;
    let worstFrameMs = 0;
    function frame() {
      const now = performance.now();
      if (previous) worstFrameMs = Math.max(worstFrameMs, now - previous);
      previous = now;
      const game = window.__bell;
      if (game && !watching) {
        watching = true;
        game.ready.then(() => (readyMs = performance.now()), reject);
      }
      const driving =
        readyMs > 0 &&
        game?.city?.()?.mode === 'driving' &&
        !document.getElementById('bell-loading');
      // Observe a second frame so the browser had a chance to paint the seated player.
      if (seated && driving) {
        const firstPaintMs =
          performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null;
        resolve({ readyMs, drivingMs: now, worstFrameMs, firstPaintMs });
        return;
      }
      seated = driving;
      if (document.getElementById('bell-load-retry')) reject(new Error('Loading failed'));
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

async function sample(
  build: Build,
  dist: string,
  packageDir: string,
  profile: ReturnType<typeof startProfile>,
) {
  const host = serveCity(packageDir, dist, 0, true);
  let browser: Browser | undefined;
  try {
    browser = await launchBenchChrome(false, true);
    const { route, latencyMs, ...layout } = profile;
    const page = await browser.newPage(layout);
    if (latencyMs) {
      const session = await page.context().newCDPSession(page);
      await session.send('Network.enable');
      await session.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: latencyMs,
        downloadThroughput: -1,
        uploadThroughput: -1,
      });
    }
    const diagnostics = await preparePage(page, true);
    await page.addInitScript(watchStart);
    let navigations = 0;
    page.on('framenavigated', frame => {
      if (frame === page.mainFrame()) navigations++;
    });
    await page.goto(host.url + route, { waitUntil: 'commit', timeout: READY_TIMEOUT_MS });
    const times = await withTimeout(
      page.evaluate(() => (window as Probe).startTimes!),
      READY_TIMEOUT_MS,
      'First drive',
    );
    const result = await page.evaluate(() => {
      const game = window.__bell!;
      return {
        version: game.version,
        tiles: game.stats().tiles,
        mode: game.city?.()?.mode,
        errors: game.errors,
        shaders: game.shaderErrors(),
      };
    });
    const renderer = await readRenderer(page);
    if (renderer.software || renderer.renderer === 'no-webgl')
      throw new Error(`Hardware WebGL required: ${renderer.renderer}`);
    if (
      navigations !== 1 ||
      !times ||
      times.drivingMs <= times.readyMs ||
      result.mode !== 'driving'
    )
      throw new Error('The game reloaded or did not reach driving');
    if (
      result.errors.length ||
      result.shaders.length ||
      Object.values(diagnostics).some(a => a.length)
    )
      throw new Error(JSON.stringify({ diagnostics, result }));
    // Closing the browser can cancel speculative requests after the measurement.
    return {
      build,
      ...times,
      chrome: browser.version(),
      renderer,
      ...result,
      diagnostics: structuredClone(diagnostics),
    };
  } finally {
    try {
      await browser?.close();
    } finally {
      host.stop();
    }
  }
}

async function run() {
  const { values } = parseArgs({
    args: process.argv.slice(process.argv[2] === '--' ? 3 : 2),
    options: {
      dist: { type: 'string', default: 'dist' },
      baseline: { type: 'string' },
      phone: { type: 'boolean', default: false },
      'latency-ms': { type: 'string', default: '0' },
      package: { type: 'string', default: 'public/okhtyrka' },
      rounds: { type: 'string', default: '3' },
      json: { type: 'string' },
    },
  });
  const profile = startProfile(values.phone, Number(values['latency-ms']));
  const order = starts(Number(values.rounds), !!values.baseline);
  const data: Awaited<ReturnType<typeof sample>>[] = [];
  for (const build of order) {
    const dir = build === 'baseline' ? values.baseline! : values.dist;
    const row = await sample(build, resolve(ROOT, dir), resolve(ROOT, values.package), profile);
    data.push(row);
    console.error(
      `${build} ${row.version.game} ready ${Math.round(row.readyMs)} ms, driving ${Math.round(row.drivingMs)} ms`,
    );
  }
  const medians = [...new Set(order)].map(build => {
    const runs = data.filter(row => row.build === build);
    const paints = runs.map(row => row.firstPaintMs).filter(time => time !== null);
    return {
      build,
      firstPaintMs: paints.length === runs.length ? median(paints) : null,
      readyMs: median(runs.map(row => row.readyMs)),
      drivingMs: median(runs.map(row => row.drivingMs)),
      worstFrameMs: median(runs.map(row => row.worstFrameMs)),
    };
  });
  const json = JSON.stringify({ ...profile, medians, data }, null, 2) + '\n';
  if (values.json) await Bun.write(resolve(ROOT, values.json), json);
  else process.stdout.write(json);
}

if (import.meta.main) await run();
