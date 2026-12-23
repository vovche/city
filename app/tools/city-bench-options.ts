import { existsSync, mkdtempSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..');
const DEFAULT_PORT = 41063;
export const READY_TIMEOUT_MS = 90_000;
export const WORLD_COMPLETE_TIMEOUT_MS = 120_000;
export const DRIVE_READY_TIMEOUT_MS = 60_000;
export const RUN_TIMEOUT_MS = 30_000;
export const SAMPLE_EVERY_MS = 250;
export const CHROME_PATH = process.env.BELL_CHROME_PATH ?? '/usr/bin/google-chrome';
const DEFAULT_PACKAGE = resolve(ROOT, 'public/okhtyrka');
const FALLBACK_PACKAGE = resolve(homedir(), '.cache/okhtyrka/citykit-package');
const DEFAULT_REPORT = resolve(homedir(), '.cache/okhtyrka/bench/report.json');
export const VIEWPORT = { width: 1280, height: 720 };

export interface Settings {
  packageDir: string;
  distDir: string;
  sumska: boolean;
  tiles: 'binary' | 'worker-binary' | null;
  buildDir: string | null;
  port: number;
  seconds: number;
  /** quiet time after a teleport before measuring, s (the brief's default is 1) */
  settleSeconds: number;
  headed: boolean;
  /** headless with the real GPU (`--enable-gpu --use-angle=gl`) instead of SwiftShader */
  headlessGpu: boolean;
  /** optional `?radius=near,far,unloadNear,unloadFar` override for steady-state runs */
  radius: string | null;
  reportPath: string;
  screenshotDir: string;
}

function expandHome(path: string): string {
  if (path === '~') return homedir();
  if (path.startsWith('~/')) return resolve(homedir(), path.slice(2));
  return path;
}

/** Relative CLI paths are relative to the repo root, not to the caller's cwd. */
function fromRoot(path: string): string {
  const expanded = expandHome(path);
  return isAbsolute(expanded) ? expanded : resolve(ROOT, expanded);
}

function argValue(argv: string[], name: string): string | null {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? (argv[i + 1] ?? null) : null;
}

export function parseSettings(argv: string[]): Settings {
  const flags = new Set(['headed', 'headless-gpu', 'sumska']);
  const values = new Set([
    'package',
    'dist',
    'port',
    'seconds',
    'settle',
    'json',
    'out',
    'radius',
    'tiles',
    'build-dist',
  ]);
  let tiles: Settings['tiles'] = null;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (!token.startsWith('--')) throw new Error(`unexpected argument: ${token}`);
    const name = token.slice(2);
    if (flags.has(name)) continue;
    if (!values.has(name)) throw new Error(`unknown argument: ${token}`);
    const next = argv[++i];
    if (next === undefined || next.startsWith('--')) throw new Error(`${token} needs a value`);
    if (name === 'tiles') {
      if (tiles !== null) throw new Error('duplicate --tiles');
      if (next !== 'binary' && next !== 'worker-binary')
        throw new Error('--tiles must be binary or worker-binary');
      tiles = next;
    }
  }

  const headedFlag = argv.includes('--headed');
  const headlessGpu = argv.includes('--headless-gpu');
  if (headedFlag && headlessGpu)
    throw new Error('--headed and --headless-gpu are mutually exclusive');
  const headedEnv = process.env.BELL_BENCH_HEADED === '1';
  if (headedFlag && !process.env.DISPLAY) {
    throw new Error(
      '--headed потребує графічну сесію: змінна $DISPLAY порожня. ' +
        'Запустіть з DISPLAY=:0 або без --headed (тоді Chrome піде через SwiftShader).',
    );
  }
  if (headedEnv && !process.env.DISPLAY) {
    console.warn('BELL_BENCH_HEADED=1 без $DISPLAY — запускаю headless/SwiftShader');
  }

  const packageArg = argValue(argv, 'package');
  const packageDir = packageArg
    ? fromRoot(packageArg)
    : existsSync(DEFAULT_PACKAGE)
      ? DEFAULT_PACKAGE
      : FALLBACK_PACKAGE;
  const port = Number(argValue(argv, 'port') ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('--port must be an integer in 1..65535');
  }
  const seconds = Number(argValue(argv, 'seconds') ?? 8);
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 60) {
    throw new Error('--seconds must be a number in 1..60');
  }
  const settleSeconds = Number(argValue(argv, 'settle') ?? 1);
  if (!Number.isFinite(settleSeconds) || settleSeconds < 0 || settleSeconds > 60) {
    throw new Error('--settle must be a number in 0..60');
  }
  const radiusArg = argValue(argv, 'radius');
  if (radiusArg !== null && !/^\d+(\.\d+)?(,\d+(\.\d+)?){3,4}$/.test(radiusArg)) {
    throw new Error('--radius wants near,far,unloadNear,unloadFar[,ahead] in metres');
  }
  const reportPath = fromRoot(argValue(argv, 'json') ?? DEFAULT_REPORT);
  const outArg = argValue(argv, 'out');
  const sumska = argv.includes('--sumska');
  const reuse = argValue(argv, 'dist');
  const build = argValue(argv, 'build-dist');
  if (build && (!sumska || reuse))
    throw new Error('--build-dist requires --sumska and cannot be combined with --dist');
  if (sumska && (radiusArg || argv.includes('--seconds') || outArg))
    throw new Error('--sumska uses the standard radii, fixed route duration and no screenshots');
  const buildDir =
    sumska && !reuse
      ? build
        ? fromRoot(build)
        : mkdtempSync(resolve(tmpdir(), 'bell-city-trace-'))
      : null;
  return {
    packageDir,
    distDir: buildDir ?? fromRoot(reuse ?? 'dist'),
    buildDir,
    sumska,
    tiles,
    port,
    seconds,
    settleSeconds,
    headed: !headlessGpu && (headedFlag || headedEnv) && Boolean(process.env.DISPLAY),
    headlessGpu,
    radius: radiusArg,
    reportPath,
    screenshotDir: outArg ? fromRoot(outArg) : dirname(reportPath),
  };
}

export function benchmarkUrl(host: string, settings: Settings): string {
  const radius = settings.radius ? `&radius=${settings.radius}` : '';
  const tiles = settings.tiles ? `&tiles=${settings.tiles}` : '';
  return `${host}/drive?quality=high${radius}${tiles}`;
}
