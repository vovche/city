// Headless screenshots of the game:
//   bun run shots -- [--mode drive|fly|build] [--freecam x,y,z,yaw,pitch] [--query "time=dusk"]
//     [--quality low|medium|high] [--size 1280x720] [--out name.png] [--no-build] [--gpu]
// Builds the client, serves it with `vite preview` on 41061 and drives Chrome through
// window.__bell. The browser tests reuse the helpers below.
import { chromium, type Browser, type Page } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { type CityMode, MODE_ROUTE_PATHS, parseCam } from '../src/app/params';

const ROOT = resolve(import.meta.dirname, '..');
const PREVIEW_PORT = 41061;
export const PREVIEW_URL = `http://localhost:${PREVIEW_PORT}`;
export const OUTPUT_DIR = resolve(ROOT, 'tests/output');
const CHROME_PATH = process.env.BELL_CHROME_PATH ?? '/usr/bin/google-chrome';
/** The city compiles its shaders on the CPU in software rendering. */
const READY_TIMEOUT_MS = 180_000;

export async function buildClient(): Promise<void> {
  const proc = Bun.spawn(['bunx', 'vite', 'build', '--logLevel', 'warn'], {
    cwd: ROOT,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if ((await proc.exited) !== 0) throw new Error('vite build failed');
}

/** Starts `vite preview` on the fixed port; fails if the port is taken. Returns a stop function. */
export async function startPreview(): Promise<() => void> {
  const taken = await fetch(PREVIEW_URL).then(
    () => true,
    () => false,
  );
  if (taken) throw new Error(`Порт ${PREVIEW_PORT} зайнятий: зупиніть інший vite preview`);
  const proc = Bun.spawn(
    ['bunx', 'vite', 'preview', '--port', String(PREVIEW_PORT), '--strictPort'],
    {
      cwd: ROOT,
      stdout: 'ignore',
      stderr: 'inherit',
    },
  );
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(PREVIEW_URL).then(
        r => r.ok,
        () => false,
      )
    )
      return () => proc.kill();
    await Bun.sleep(100);
  }
  proc.kill();
  throw new Error('vite preview не запустився');
}

/** `gpu` (or BELL_GPU=1) uses the real graphics card instead of software rendering. */
export async function launchChrome(gpu = process.env.BELL_GPU === '1'): Promise<Browser> {
  return chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      ...(gpu
        ? ['--enable-gpu', process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=gl']
        : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
      '--ignore-gpu-blocklist',
      '--hide-scrollbars',
    ],
  });
}

export interface OpenOptions {
  mode?: CityMode;
  query?: string;
  width?: number;
  height?: number;
  touch?: boolean;
}

/** Opens a mode page and waits for the first playable frame. */
export async function openClient(
  browser: Pick<Browser, 'newPage'>,
  options: OpenOptions = {},
): Promise<Page> {
  const { mode = 'drive', query = '', width = 1280, height = 720, touch = false } = options;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
  page.setDefaultTimeout(READY_TIMEOUT_MS);
  page.on('console', m => {
    if (m.type() === 'error') console.error(`[page] ${m.text()}`);
  });
  page.on('response', r => {
    if (r.status() >= 400) console.error(`[page] ${r.status()} ${r.url()}`);
  });
  await page.goto(`${PREVIEW_URL}/${mode}${query ? `?${query}` : ''}`);
  await page.waitForFunction(() => window.__bell !== undefined);
  await page.evaluate(() => window.__bell!.ready);
  return page;
}

function argValue(args: string[], name: string): string | null {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? null) : null;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const mode = argValue(args, 'mode') ?? 'drive';
  if (!(MODE_ROUTE_PATHS as readonly string[]).includes(`/${mode}`))
    throw new Error(`Невідомий режим: ${mode}`);
  const freecam = argValue(args, 'freecam');
  if (freecam !== null && !parseCam(freecam)) throw new Error('--freecam x,y,z,yaw,pitch');
  const query = new URLSearchParams(argValue(args, 'query') ?? '');
  query.set('frozen', '1');
  if (freecam) query.set('freecam', freecam);
  const quality = argValue(args, 'quality');
  if (quality) query.set('quality', quality);
  const [width, height] = (argValue(args, 'size') ?? '1280x720').split('x').map(Number);
  const out = resolve(OUTPUT_DIR, argValue(args, 'out') ?? `${mode}.png`);
  mkdirSync(OUTPUT_DIR, { recursive: true });

  if (!args.includes('--no-build')) await buildClient();
  const stop = await startPreview();
  const browser = await launchChrome(args.includes('--gpu') || undefined);
  try {
    const started = Date.now();
    const page = await openClient(browser, {
      mode: mode as CityMode,
      query: query.toString(),
      width,
      height,
    });
    const readyMs = Date.now() - started;
    await page.evaluate(() => window.__bell!.worldComplete);
    await page.evaluate(() => window.__bell!.renderOnce());
    await page.screenshot({ path: out });
    const stats = await page.evaluate(() => ({
      ...window.__bell!.stats(),
      errors: window.__bell!.errors,
    }));
    console.log(JSON.stringify({ out, readyMs, ...stats }));
  } finally {
    await browser.close();
    stop();
  }
}

if (import.meta.main) {
  main().then(
    () => process.exit(0),
    e => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    },
  );
}
