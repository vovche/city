// City bench: five straight full-throttle runs through Okhtyrka, measured on real frames.
//   bun tools/city-bench.ts [--package dir] [--dist dist] [--port 41063] [--seconds 8]
//     [--settle 1] [--headed] [--json report.json] [--out screenshot-dir]
// `--settle` is the quiet time after each teleport (the brief's 1 s); raise it to separate tile
// imports from steady-state rendering. Serves the built client plus /okhtyrka/* from the package,
// drives Chrome through window.__bell and reports frame percentiles, renderer stats, distance,
// errors and one screenshot per district.
import { mkdirSync, writeFileSync } from 'node:fs';
import { arch, cpus, loadavg, platform, release, totalmem } from 'node:os';
import { dirname } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import {
  benchmarkUrl,
  parseSettings,
  type Settings,
  READY_TIMEOUT_MS,
  WORLD_COMPLETE_TIMEOUT_MS,
  DRIVE_READY_TIMEOUT_MS,
  VIEWPORT,
} from './city-bench-options';
import {
  launchBenchChrome,
  preparePage,
  readRenderer,
  serveCity,
  traceBuild,
  withTimeout,
} from './city-bench-host';
import { printTable, round, runRoutes } from './city-bench-routes';
import { sumskaLap } from './city-sumska';
import { SUMSKA } from './city-sumska-setup';

const READY_POLL_MS = 100;

async function loadCity(page: Page, url: string, settings: Settings) {
  const loadStart = loadavg().map(value => round(value, 2));
  const started = Date.now();
  const readyDeadline = started + READY_TIMEOUT_MS;
  const readyLeft = (): number => Math.max(1, readyDeadline - Date.now());
  await page.goto(url, { waitUntil: 'commit', timeout: READY_TIMEOUT_MS });
  await page.waitForFunction(() => window.__bell !== undefined, undefined, {
    timeout: readyLeft(),
    polling: READY_POLL_MS,
  });
  await withTimeout(
    page.evaluate(() => window.__bell!.ready),
    readyLeft(),
    'ready',
  );
  const readyMs = Date.now() - started;
  let worldCompleteMs: number | null = null;
  if (!settings.sumska) {
    await withTimeout(
      page.evaluate(() => window.__bell!.worldComplete),
      WORLD_COMPLETE_TIMEOUT_MS,
      'worldComplete',
    );
    worldCompleteMs = Date.now() - started;
  }
  await page.waitForFunction(
    sumska =>
      Boolean(window.__bell?.drive) && (!sumska || window.__bell?.city?.().mode === 'driving'),
    settings.sumska,
    {
      timeout: DRIVE_READY_TIMEOUT_MS,
      polling: READY_POLL_MS,
    },
  );
  const renderer = await readRenderer(page);
  await page.addStyleTag({ content: '#bell-quality,#bell-fps{display:none}' });
  await page.bringToFront();
  console.log(`ready: ${readyMs} ms, world: ${worldCompleteMs} ms`);
  console.log(
    `renderer: ${renderer.renderer} (${renderer.software ? 'software' : 'GPU'})` +
      `${settings.headed ? '' : ' [headless]'}`,
  );

  return { loadStart, readyMs, worldCompleteMs, renderer };
}

type Diagnostics = Awaited<ReturnType<typeof preparePage>>;

async function runSumska(page: Page, settings: Settings, diagnostics: Diagnostics) {
  const { pageErrors, consoleErrors, requestFailures, webGLWarnings } = diagnostics;
  const sumskaRuns = [];
  const failedLaps: { lap: string; error: string }[] = [];
  for (const lap of ['normal', 'held'] as const) {
    const offsets =
      lap === 'normal'
        ? ([0, 0, 0, 0] as const)
        : ([
            pageErrors.length,
            consoleErrors.length,
            requestFailures.length,
            webGLWarnings.length,
          ] as const);
    try {
      const result = await sumskaLap(page, lap, settings.settleSeconds, VIEWPORT);
      if (
        lap === 'held' &&
        JSON.stringify(sumskaRuns[0]?.endTiles) !== JSON.stringify(result.initialTiles)
      )
        result.invalid.push('Normal final tile IDs or variants differ from held initial tiles');
      if (
        pageErrors.length > offsets[0] ||
        consoleErrors.length > offsets[1] ||
        requestFailures.length > offsets[2] ||
        webGLWarnings.length > offsets[3]
      )
        result.invalid.push('Page, console, WebGL warning or request errors');
      sumskaRuns.push({
        ...result,
        webGLWarnings: webGLWarnings.slice(offsets[3]),
        pageErrors: pageErrors.slice(offsets[0]),
        consoleErrors: consoleErrors.slice(offsets[1]),
        requestFailures: requestFailures.slice(offsets[2]),
      });
    } catch (error) {
      failedLaps.push({ lap, error: error instanceof Error ? error.message : String(error) });
      break;
    }
  }
  return { sumskaRuns, failedLaps };
}

async function main(): Promise<void> {
  const settings = parseSettings(process.argv.slice(2));
  const buildInfo = settings.sumska ? await traceBuild(settings) : undefined;
  console.log(`package: ${settings.packageDir}`);
  console.log(`dist:    ${settings.distDir}`);
  console.log(
    `seconds: ${settings.seconds}, settle: ${settings.settleSeconds}s, ` +
      `headed: ${settings.headed ? 'yes' : 'no'}`,
  );
  const host = serveCity(settings.packageDir, settings.distDir, settings.port, settings.sumska);
  let browser: Browser | null = null;
  try {
    browser = await launchBenchChrome(settings.headed, settings.headlessGpu);
    const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 });
    const diagnostics = await preparePage(page, settings.sumska);
    const { pageErrors, consoleErrors, requestFailures, webGLWarnings } = diagnostics;
    const url = benchmarkUrl(host.url, settings);
    const { loadStart, readyMs, worldCompleteMs, renderer } = await loadCity(page, url, settings);
    if (
      settings.sumska &&
      settings.headlessGpu &&
      (renderer.software || renderer.renderer === 'no-webgl')
    )
      throw new Error('--headless-gpu did not get a hardware WebGL renderer');
    const { sumskaRuns, failedLaps } = settings.sumska
      ? await runSumska(page, settings, diagnostics)
      : { sumskaRuns: [], failedLaps: [] };
    const runs = settings.sumska ? [] : await runRoutes(page, settings);

    const report = {
      generatedAt: new Date().toISOString(),
      url,
      package: settings.packageDir,
      dist: settings.distDir,
      chrome: {
        headed: settings.headed,
        version: browser.version(),
        renderer: renderer.renderer,
        vendor: renderer.vendor,
        software: renderer.software,
      },
      host: {
        platform: platform(),
        release: release(),
        arch: arch(),
        cpu: cpus()[0]?.model ?? 'unknown',
        cores: cpus().length,
        memoryGiB: round(totalmem() / 1024 ** 3, 1),
      },
      loadAverage: { start: loadStart, end: loadavg().map(value => round(value, 2)) },
      load: { readyMs, worldCompleteMs },
      seconds: settings.seconds,
      settleSeconds: settings.settleSeconds,
      ...(settings.sumska
        ? {
            schema: 2,
            buildInfo,
            route: SUMSKA,
            laps: sumskaRuns,
            failedLaps,
            requestFailures,
            webGLWarnings,
          }
        : { runs }),
      pageErrors,
      consoleErrors,
    };
    mkdirSync(dirname(settings.reportPath), { recursive: true });
    writeFileSync(settings.reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log('');
    if (!settings.sumska) printTable(runs);
    console.log('');
    console.log(`report: ${settings.reportPath}`);
    if (!settings.sumska) console.log(`shots:  ${settings.screenshotDir}`);
    const invalid = sumskaRuns.flatMap(lap => lap.invalid.map(reason => `${lap.lap}: ${reason}`));
    invalid.push(...failedLaps.map(lap => `${lap.lap}: ${lap.error}`));
    if (invalid.length) throw new Error(invalid.join('\n'));
  } finally {
    await browser?.close().catch(() => undefined);
    host.stop();
  }
}

if (import.meta.main) {
  main().then(
    () => process.exit(0),
    error => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    },
  );
}
