import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from 'playwright-core';
import type { BellStats } from '../src/debug/bell-debug';
import { RUN_TIMEOUT_MS, SAMPLE_EVERY_MS, type Settings } from './city-bench-options';
import { withTimeout } from './city-bench-host';

const NEAR_TILE_TIMEOUT_MS = 20_000;
const AFTER_TELEPORT_MS = 1200;
const READBACK_SAMPLES = 20;

/**
 * Five road points: x, z and yaw in world metres/radians, snapped to the nearest street centreline
 * (at most 4.4 m, 19.6 m for `edge`) and turned along it. The brief's station/panel/cathedral/edge
 * yaws leave the asphalt within 25–70 m; the deterministic drive probe covers ~98 m at full throttle
 * from each of these instead.
 */
const RUNS: readonly RunPoint[] = [
  { id: 'center', x: 490.7, z: 399.8, yaw: -0.646 },
  { id: 'station', x: 2098.4, z: -560.3, yaw: -2.936 },
  { id: 'panel', x: -655.9, z: 254, yaw: -2.021 },
  { id: 'cathedral', x: 271.1, z: 1217.2, yaw: 2.01 },
  { id: 'edge', x: 1074.9, z: -58, yaw: 0.534 },
];

interface RunPoint {
  id: string;
  x: number;
  z: number;
  yaw: number;
}

interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
}

interface FrameSample {
  deltas: number[];
  stats: BellStats[];
  path: { x: number; z: number }[];
}

interface RunReport {
  id: string;
  start: { x: number; z: number; yaw: number };
  before: Pose;
  after: Pose;
  seconds: number;
  frames: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  mean: number;
  fps: number;
  /** horizontal path length from the sampled poses, m */
  distanceM: number;
  /** straight-line start→finish displacement, m */
  displacementM: number;
  /** mean forward speed over the sampled path, km/h */
  speedKmh: number;
  /** last stats() sample of the run */
  stats: BellStats;
  /** worst-case values seen during the run */
  peaks: { drawCalls: number; meshes: number; triangles: number; textures: number };
  tiles: BellStats['tiles'] | null;
  /** forced-readback frame cost, ms: CPU+GPU, independent of the display refresh */
  costMs: { p50: number; p95: number };
  errors: string[];
  screenshot: string;
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index);
  const high = Math.ceil(index);
  const a = sorted[low]!;
  const b = sorted[high]!;
  return a + (b - a) * (index - low);
}

export const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/** Records frame deltas plus periodic stats()/pose() samples until `seconds` have elapsed. */
function recordRun(page: Page, seconds: number): Promise<FrameSample> {
  return page.evaluate(
    ({ ms, sampleEveryMs }) =>
      new Promise<FrameSample>(done => {
        const deltas: number[] = [];
        const stats: BellStats[] = [];
        const path: { x: number; z: number }[] = [];
        const start = performance.now();
        let last = start;
        let nextSample = start;
        // Hold W with a marked synthetic keydown: a `blur` can drop the key, a repeat restores it.
        const hold = (): void => {
          const event = new KeyboardEvent('keydown', {
            code: 'KeyW',
            key: 'w',
            bubbles: true,
            cancelable: true,
          });
          Object.defineProperty(event, '__bench', { value: true });
          window.dispatchEvent(event);
        };
        hold();
        const tick = (now: number): void => {
          const delta = now - last;
          if (delta > 0) deltas.push(delta);
          last = now;
          if (now >= nextSample) {
            hold();
            const bell = window.__bell;
            if (bell?.drive) {
              stats.push(bell.stats());
              const pose = bell.drive.pose();
              path.push({ x: pose.x, z: pose.z });
            }
            nextSample = now + sampleEveryMs;
          }
          if (now - start < ms) requestAnimationFrame(tick);
          else done({ deltas, stats, path });
        };
        requestAnimationFrame(tick);
      }),
    { ms: seconds * 1000, sampleEveryMs: SAMPLE_EVERY_MS },
  );
}

/** Marks a keyboard event as produced by the bench; the page guard drops every other key event. */
async function pressThrottle(page: Page, down: boolean): Promise<void> {
  await page.evaluate(down => {
    const event = new KeyboardEvent(down ? 'keydown' : 'keyup', {
      code: 'KeyW',
      key: 'w',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(event, '__bench', { value: true });
    window.dispatchEvent(event);
  }, down);
}

async function benchRun(
  page: Page,
  point: RunPoint,
  seconds: number,
  settleSeconds: number,
  screenshotDir: string,
): Promise<RunReport> {
  const errorsBefore = await page.evaluate(() => window.__bell!.errors.length);
  await page.evaluate(({ x, z, yaw }) => window.__bell!.drive!.place(x, z, yaw), {
    x: point.x,
    z: point.z,
    yaw: point.yaw,
  });
  // Wait for the radius streamer to finish the near tiles; otherwise its GLB imports own the
  // frame and the percentiles measure streaming, not rendering.
  await page.waitForFunction(
    () => {
      const tiles = window.__bell?.stats().tiles;
      return !tiles || tiles.deferred === 0;
    },
    null,
    { timeout: NEAR_TILE_TIMEOUT_MS },
  );
  await page.waitForTimeout(AFTER_TELEPORT_MS);
  if (settleSeconds > 0) await page.waitForTimeout(settleSeconds * 1000);
  const before = await page.evaluate(() => window.__bell!.drive!.pose());

  await pressThrottle(page, true);
  let sample: FrameSample;
  try {
    sample = await withTimeout(recordRun(page, seconds), RUN_TIMEOUT_MS, `проїзд ${point.id}`);
  } finally {
    await pressThrottle(page, false).catch(() => undefined);
  }

  const after = await page.evaluate(() => window.__bell!.drive!.pose());
  const errors = await page.evaluate(from => window.__bell!.errors.slice(from), errorsBefore);
  const fallback = await page.evaluate(() => window.__bell!.stats());

  const deltas = sample.deltas.slice();
  const sorted = [...deltas].sort((a, b) => a - b);
  const total = deltas.reduce((sum, value) => sum + value, 0);
  const mean = deltas.length > 0 ? total / deltas.length : 0;

  let distance = 0;
  for (let i = 1; i < sample.path.length; i++) {
    const a = sample.path[i - 1]!;
    const b = sample.path[i]!;
    distance += Math.hypot(b.x - a.x, b.z - a.z);
  }

  const statsSamples = sample.stats;
  const lastStats = statsSamples.at(-1) ?? fallback;
  const peak = (pick: (stats: BellStats) => number): number =>
    statsSamples.reduce((max, stats) => Math.max(max, pick(stats)), pick(lastStats));
  const tiles =
    [...statsSamples].reverse().find(stats => stats.tiles !== undefined)?.tiles ?? fallback.tiles;

  // Forced-readback frame cost: comparable between builds even when the compositor caps rAF at 60 Hz.
  const cost = await withTimeout(
    page.evaluate(count => window.__bell!.measureFrames(count), READBACK_SAMPLES),
    RUN_TIMEOUT_MS,
    `measureFrames ${point.id}`,
  );
  const costSorted = [...cost].sort((a, b) => a - b);
  const screenshot = resolve(screenshotDir, `${point.id}.png`);
  await page.screenshot({ path: screenshot });

  return {
    id: point.id,
    start: { x: point.x, z: point.z, yaw: point.yaw },
    before,
    after,
    seconds,
    frames: deltas.length,
    p50: round(percentile(sorted, 0.5)),
    p95: round(percentile(sorted, 0.95)),
    p99: round(percentile(sorted, 0.99)),
    max: round(sorted.at(-1) ?? 0),
    mean: round(mean),
    fps: round(mean > 0 ? 1000 / mean : 0, 1),
    distanceM: round(distance, 1),
    displacementM: round(Math.hypot(after.x - before.x, after.z - before.z), 1),
    speedKmh: round(total > 0 ? (distance / (total / 1000)) * 3.6 : 0, 1),
    stats: lastStats,
    peaks: {
      drawCalls: peak(stats => stats.drawCalls),
      meshes: peak(stats => stats.meshes),
      triangles: peak(stats => stats.triangles),
      textures: peak(stats => stats.textures),
    },
    tiles: tiles ?? null,
    costMs: {
      p50: round(percentile(costSorted, 0.5)),
      p95: round(percentile(costSorted, 0.95)),
    },
    errors,
    screenshot,
  };
}

export function printTable(runs: readonly RunReport[]): void {
  const header = [
    'id',
    'frames',
    'p50',
    'p95',
    'p99',
    'max',
    'calls',
    'triangles',
    'tiles',
    'deferred',
    'km',
    'err',
  ];
  const rows = runs.map(run => [
    run.id,
    String(run.frames),
    run.p50.toFixed(1),
    run.p95.toFixed(1),
    run.p99.toFixed(1),
    run.max.toFixed(1),
    String(run.peaks.drawCalls),
    run.peaks.triangles.toLocaleString('en-US'),
    String(run.tiles?.loaded ?? 0),
    String(run.tiles?.deferred ?? 0),
    (run.distanceM / 1000).toFixed(2),
    String(run.errors.length),
  ]);
  const widths = header.map((title, i) =>
    Math.max(title.length, ...rows.map(row => row[i]!.length)),
  );
  const line = (cells: readonly string[]): string =>
    cells.map((cell, i) => cell.padEnd(widths[i]!)).join('  ');
  console.log(line(header));
  for (const row of rows) console.log(line(row));
}

export async function runRoutes(page: Page, settings: Settings): Promise<RunReport[]> {
  const runs: RunReport[] = [];
  mkdirSync(settings.screenshotDir, { recursive: true });
  for (const point of RUNS) {
    process.stdout.write(`run ${point.id}… `);
    const run = await benchRun(
      page,
      point,
      settings.seconds,
      settings.settleSeconds,
      settings.screenshotDir,
    );
    runs.push(run);
    console.log(
      `p95 ${run.p95} ms, ${run.peaks.drawCalls} calls, ${run.distanceM} m, ` +
        `${run.errors.length} errors`,
    );
  }

  return runs;
}
