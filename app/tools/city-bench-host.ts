import { MODE_ROUTE_PATHS } from '../src/app/params';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { chromium, type Browser, type Page } from 'playwright-core';
import { cityTracePlugin } from './city-frame-trace';
import { ROOT, type Settings } from './city-bench-options';
import { CHROME_PATH, headlessGraphics } from './city-chrome';

/** A busy machine takes longer to start Chrome: BELL_CHROME_LAUNCH_MS raises the limit. */
const CHROME_LAUNCH_TIMEOUT_MS = Number(process.env.BELL_CHROME_LAUNCH_MS) || 30_000;
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.bin': 'application/octet-stream',
};

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** Map a URL path onto a file under `root`, refusing traversal and anything outside it. */
function resolveInside(root: string, relative: string): string | null {
  const full = resolve(root, relative);
  if (full !== root && !full.startsWith(root + sep)) return null;
  return full;
}

function fileResponse(path: string, cache: string): Response {
  const type = MIME[extname(path).toLowerCase()] ?? 'application/octet-stream';
  return new Response(Bun.file(path), {
    headers: { 'content-type': type, 'cache-control': cache },
  });
}

function notFound(): Response {
  return new Response('not found\n', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/** Static host for `dist` + `/okhtyrka/*` from the package; unknown paths stay 404 (solo client). */
export function serveCity(
  packageDir: string,
  distDir: string,
  port: number,
  usePublic = false,
  /** Packages of other towns to serve instead of those of `public`: folder name in the address, path. */
  towns: Readonly<Record<string, string>> = {},
  /** Single files to serve instead: the path in the address, the file. */
  files: Readonly<Record<string, string>> = {},
): { url: string; stop(): void } {
  if (!existsSync(packageDir)) throw new Error(`пакет не знайдено: ${packageDir}`);
  if (!isFile(resolve(distDir, 'index.html'))) {
    throw new Error(`немає ${resolve(distDir, 'index.html')}: спершу виконайте bun run build`);
  }
  let server: ReturnType<typeof Bun.serve>;
  try {
    server = Bun.serve({
      port,
      hostname: '127.0.0.1',
      // A page that is busy drawing reads slowly: 10 s, the default, cuts its files off.
      idleTimeout: 255,
      fetch(request) {
        const url = new URL(request.url);
        let pathname: string;
        try {
          pathname = decodeURIComponent(url.pathname);
        } catch {
          return notFound();
        }
        if (pathname.includes('\0')) return notFound();

        if (Object.hasOwn(files, pathname)) return fileResponse(files[pathname]!, 'no-store');
        if (usePublic && pathname === '/favicon.ico') return new Response(null, { status: 204 });
        if (pathname === '/' || (MODE_ROUTE_PATHS as readonly string[]).includes(pathname))
          return fileResponse(resolve(distDir, 'index.html'), 'no-cache');
        if (pathname.startsWith('/okhtyrka/')) {
          const file = resolveInside(packageDir, pathname.slice('/okhtyrka/'.length));
          return file && isFile(file) ? fileResponse(file, 'no-store') : notFound();
        }
        const town = pathname.split('/')[1]!;
        if (Object.hasOwn(towns, town)) {
          const file = resolveInside(resolve(towns[town]!), pathname.slice(town.length + 2));
          return file && isFile(file) ? fileResponse(file, 'no-store') : notFound();
        }
        const cache = pathname.startsWith('/assets/')
          ? 'public, max-age=31536000, immutable'
          : 'no-cache';
        const file = resolveInside(distDir, `.${pathname}`);
        if (file && isFile(file)) return fileResponse(file, cache);
        const publicFile = usePublic && resolveInside(resolve(ROOT, 'public'), `.${pathname}`);
        return publicFile && isFile(publicFile) ? fileResponse(publicFile, 'no-cache') : notFound();
      },
    });
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    if (/EADDRINUSE|address already in use/i.test(text)) {
      throw new Error(`порт ${port} зайнятий: зупиніть інший сервер або передайте --port`);
    }
    throw error;
  }
  return {
    url: `http://127.0.0.1:${server.port}`,
    stop: () => void server.stop(true),
  };
}

export async function launchBenchChrome(
  headed: boolean,
  headlessGpu: boolean,
  uncapped = false,
  /** Further switches; of two of the same name Chrome takes the later one. */
  extra: readonly string[] = [],
): Promise<Browser> {
  if (!existsSync(CHROME_PATH)) throw new Error(`Chrome не знайдено: ${CHROME_PATH}`);
  const args = [
    '--no-sandbox',
    '--ignore-gpu-blocklist',
    '--hide-scrollbars',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-features=CalculateNativeWinOcclusion',
    '--window-size=1280,800',
  ];
  if (!headed) args.push(...headlessGraphics(headlessGpu));
  if (uncapped) args.push('--disable-frame-rate-limit', '--disable-gpu-vsync');
  args.push(...extra);
  return chromium.launch({
    executablePath: CHROME_PATH,
    headless: !headed,
    args,
    timeout: CHROME_LAUNCH_TIMEOUT_MS,
  });
}

interface RendererInfo {
  renderer: string;
  vendor: string;
  software: boolean;
}

export async function readRenderer(page: Page): Promise<RendererInfo> {
  const info = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return { renderer: 'no-webgl', vendor: '' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(
      ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    );
    const vendor = String(
      ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return { renderer, vendor };
  });
  return {
    ...info,
    software: /swiftshader|llvmpipe|software/i.test(info.renderer),
  };
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolvePromise, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}: таймаут ${ms} мс`)), ms);
    promise.then(
      value => {
        clearTimeout(timer);
        resolvePromise(value);
      },
      error => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function traceBuild(settings: Settings) {
  const manifest = resolve(settings.distDir, 'city-trace.json');
  if (settings.buildDir) {
    if (existsSync(resolve(settings.buildDir, 'index.html')) || existsSync(manifest))
      throw new Error('--build-dist requires a fresh output directory');
    const commit = () =>
      execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
    const head = commit();
    const { build } = await import('vite');
    await build({
      root: ROOT,
      configFile: resolve(ROOT, 'vite.config.ts'),
      publicDir: false,
      plugins: [cityTracePlugin()],
      build: { outDir: settings.buildDir, emptyOutDir: false, sourcemap: false },
    });
    if (commit() !== head) throw new Error('Client HEAD changed during the trace build');
    writeFileSync(
      manifest,
      JSON.stringify({ schema: 2, commit: head, builtAt: new Date().toISOString() }),
    );
  }
  if (!isFile(manifest)) throw new Error(`Instrumented dist required: missing ${manifest}`);
  const info = JSON.parse(readFileSync(manifest, 'utf8'));
  if (info.schema !== 2) throw new Error('Unsupported instrumented dist schema');
  return info;
}

export async function preparePage(page: Page, sumska: boolean) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const webGLWarnings: string[] = [];
  await page.bringToFront();
  page.on('pageerror', error => pageErrors.push(`pageerror: ${error.message}`));
  page.on('console', message => {
    const text = message.text();
    if (message.type() === 'error') consoleErrors.push(text);
    if (
      message.type() === 'warning' &&
      /GL_INVALID|GL_OUT_OF_MEMORY|WebGL.*(?:error|invalid|lost|failed|out of memory)|shader.*(?:error|failed)/i.test(
        text,
      )
    )
      webGLWarnings.push(text);
    if (sumska && text.startsWith('CITY_BENCH ')) console.log(text);
  });
  await page.addInitScript(() => {
    const RESOURCE_TIMING_BUFFER_ENTRIES = 4096;
    performance.setResourceTimingBufferSize(RESOURCE_TIMING_BUFFER_ENTRIES);
    try {
      localStorage.setItem('bell-help-seen', '1');
    } catch {
      // storage unavailable: the help overlay is harmless in shots
    }
    // The desktop can be shared with other agents typing into the focused window. Only key
    // events the bench marks for itself may reach the game, so W stays held and nothing steers.
    const guard = (event: Event): void => {
      if (!(event as KeyboardEvent & { __bench?: boolean }).__bench) {
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', guard, true);
    window.addEventListener('keyup', guard, true);
  });

  const requestFailures: { url: string; error: string }[] = [];
  if (sumska) {
    page.on('requestfailed', request =>
      requestFailures.push({
        url: request.url(),
        error: request.failure()?.errorText ?? 'failed',
      }),
    );
    page.on('response', response => {
      if (response.status() >= 400)
        requestFailures.push({
          url: response.url(),
          error: `HTTP ${response.status()}`,
        });
    });
  }

  return { pageErrors, consoleErrors, webGLWarnings, requestFailures };
}
