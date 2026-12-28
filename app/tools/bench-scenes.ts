// Run the game's own /benchmark and collect the same JSON a player can download.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Browser } from 'playwright-core';
import { COURSE } from '../src/benchmark/course';
import type { Report } from '../src/benchmark/screen';
import { READY_TIMEOUT_MS, ROOT, VIEWPORT } from './city-bench-options';
import {
  launchBenchChrome,
  preparePage,
  readRenderer,
  serveCity,
  withTimeout,
} from './city-bench-host';

const COURSE_TIMEOUT_MS = 300_000;
type Download = Report & { version: number; mode: string };

/** A fallback browser, different course or partial report would invalidate a comparison. */
export function checkCourse(report: Download): void {
  if (
    report.version !== 1 ||
    report.mode !== 'full' ||
    report.results.length !== COURSE.length ||
    report.size !== `${VIEWPORT.width} × ${VIEWPORT.height}` ||
    report.quality !== 'high' ||
    report.backend !== 'WebGL' ||
    !report.pages
  )
    throw new Error('Expected the full High WebGL course on the pages renderer');
  let frames = 0;
  for (const [index, [, name, seconds]] of COURSE.entries()) {
    const row = report.results[index]!;
    if (row.name !== name || !(row.ms >= seconds * 1000 && row.frames > 0))
      throw new Error(`Incomplete scene: ${name}`);
    frames += row.frames;
  }
  if (report.total.frames !== frames || !(report.total.fps > 0 && report.total.low > 0))
    throw new Error('Invalid frame totals');
}

async function run() {
  const { values } = parseArgs({
    args: process.argv.slice(process.argv[2] === '--' ? 3 : 2),
    options: {
      dist: { type: 'string', default: 'dist' },
      package: { type: 'string', default: 'public/okhtyrka' },
      json: { type: 'string' },
      uncapped: { type: 'boolean', default: false },
    },
  });
  const host = serveCity(resolve(ROOT, values.package), resolve(ROOT, values.dist), 0, true);
  let browser: Browser | undefined;
  try {
    browser = await launchBenchChrome(false, true, values.uncapped);
    const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 });
    const renderer = await readRenderer(page);
    if (renderer.software || renderer.renderer === 'no-webgl')
      throw new Error(`Hardware WebGL required: ${renderer.renderer}`);
    const diagnostics = await preparePage(page, true);
    const start = Date.now();
    await page.goto(host.url + '/benchmark?quality=high', {
      waitUntil: 'commit',
      timeout: READY_TIMEOUT_MS,
    });
    await page.waitForFunction(() => !!window.__bell, undefined, { timeout: READY_TIMEOUT_MS });
    await withTimeout(
      page.evaluate(() => window.__bell!.ready),
      READY_TIMEOUT_MS,
      'ready',
    );
    const readyMs = Date.now() - start;
    await page.waitForSelector('#benchmark[data-state=done], #benchmark[data-state=error]', {
      state: 'attached',
      timeout: COURSE_TIMEOUT_MS,
    });
    const result = await page.evaluate(async () => {
      const link = document.querySelector<HTMLAnchorElement>('#benchmark [download]');
      if (!link)
        throw new Error(document.querySelector('#benchmark article')?.textContent ?? 'No report');
      const report = (await (await fetch(link.href)).json()) as Download;
      const game = window.__bell!;
      return {
        version: game.version,
        report,
        stats: game.stats(),
        errors: game.errors,
        shaderErrors: game.shaderErrors(),
      };
    });
    const data = {
      chrome: browser.version(),
      renderer,
      uncapped: values.uncapped,
      readyMs,
      ...result,
      diagnostics,
    };
    const json = JSON.stringify(data, null, 2) + '\n';
    if (values.json) await Bun.write(resolve(ROOT, values.json), json);
    else process.stdout.write(json);
    checkCourse(result.report);
    if (
      result.errors.length ||
      result.shaderErrors.length ||
      Object.values(diagnostics).some(list => list.length)
    )
      throw new Error('Browser errors during benchmark. Check the JSON report.');
  } finally {
    try {
      await browser?.close();
    } finally {
      host.stop();
    }
  }
}

if (import.meta.main) await run();
