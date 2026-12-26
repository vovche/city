// The URL is the whole start configuration: the path picks the mode, the query tunes it.
import { parseSeason, type SeasonChoice } from '../season/state';
import { parseMonthDay } from '../calendar/calendar';
import type { CameraPose } from '../camera/pose';
import type { TimeChoice } from './day-clock';
import type { CityTime } from '../render/okh-art/city-time';
import { type Quality, parseQuality } from '../render/quality-levels';
import { parseWeather, type WeatherChoice } from '../weather/state';
import { DEFAULT_TUNING, parseRadiusOverride, type StreamTuning } from './stream-policy';

/** The new town is what the game modes start with; `?city=classic` still shows the one before it. */
export const PAGES_BY_DEFAULT = true;

export const wantsPages = (choice: string | null, byDefault = PAGES_BY_DEFAULT): boolean =>
  choice === 'pages' || (byDefault && choice !== 'classic');

export type CityMode = 'drive' | 'fly' | 'build';

/** Mode pages, all served by index.html; `/` is the start screen. */
export const MODE_ROUTE_PATHS = ['/drive', '/fly', '/build'] as const;

/** The start screen lives at the bare address only. */
export function isStartPage(pathname: string): boolean {
  return pathname === '/' || pathname === '/index.html';
}

/** Mode of a page path such as `/fly` or `/build/`; everything unknown drives. */
export function parseModePath(pathname: string): CityMode {
  switch (pathname.replace(/\/+$/, '').toLowerCase()) {
    case '/fly':
      return 'fly';
    case '/build':
      return 'build';
    default:
      return 'drive';
  }
}

export interface AppParams {
  mode: CityMode;
  /** `?drive=0` on the drive page: start on foot (G still enters a car) */
  startInCar: boolean;
  /** `?freecam=x,y,z,yaw,pitch`: start with the free camera at this pose */
  freecam: CameraPose | null;
  /** `?at=x,z,yaw`: the player starts here instead of at the map's spawn */
  at: { x: number; z: number; yaw: number } | null;
  quality: Quality | null;
  /** `?frozen=1`: no render loop, frames come from `__bell.renderOnce()` */
  frozen: boolean;
  /** touch controls: auto by coarse pointer, or forced on/off */
  touch: 'auto' | 'on' | 'off';
  /** initial player camera mode, null = first person */
  camera: 'first' | 'third' | 'orbit' | null;
  /** The hour on screen; the day cycle changes it while the game runs. */
  time: CityTime;
  /** `?time=day|dusk|night|auto` */
  timeChoice: TimeChoice;
  /** `?weather=clear|rain|fog|random` */
  weather: WeatherChoice;
  /** Opt in to flat static city packets. Other models always go through glTF. */
  binaryTiles: boolean;
  /** Request binary packets from the URL-loading worker outside the city editor. */
  workerBinaryTiles: boolean;
  /** minimal HUD: null = auto (phone/coarse default true, desktop default false) */
  minimal: boolean | null;
  /** streaming radii from `?radius=near,far,unloadNear,unloadFar[,ahead]` */
  radius: StreamTuning;
  customRadius: boolean;
  /** debug overlays from `?debug=colliders[,...]`; empty when absent */
  debug: ReadonlySet<string>;
  /** The town as pages (render/city) instead of meshes, see `PAGES_BY_DEFAULT`. */
  pages: boolean;
  /** `?city=pages`: also where the processor has to draw. */
  pagesAsked: boolean;
  /** `?gov=1|0`: the governor of the frame rate; null = on, but not in automated browsers. */
  governor: boolean | null;
  /** `?zp=0`: disable the ZP rendering upgrade (post-process, probe, ground, trees). */
  zp: boolean;
  /** `?season=auto|summer|winter` */
  season: SeasonChoice;
  /** `?date=MM-DD`: the calendar takes this day instead of the device's. */
  date: string | null;
}

/** `x,y,z,yaw,pitch` (metres, radians) or null when malformed. */
export function parseCam(text: string | null): CameraPose | null {
  if (!text) return null;
  const parts = text.split(',').map(p => Number(p.trim()));
  if (parts.length !== 5 || parts.some(n => !Number.isFinite(n))) return null;
  const [x, y, z, yaw, pitch] = parts as [number, number, number, number, number];
  return { x, y, z, yaw, pitch };
}

/** `x,z,yaw` (metres, radians) or null when malformed. */
export function parseSpot(text: string | null): AppParams['at'] {
  const parts = (text ?? '').split(',').map(p => Number(p.trim() || NaN));
  if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return null;
  const [x, z, yaw] = parts as [number, number, number];
  return { x, z, yaw };
}

/** Choices saved in the settings; the address wins over them. */
export type SavedParams = Partial<Pick<AppParams, 'quality' | 'camera' | 'weather' | 'season'>> & {
  time?: TimeChoice;
};

export function parseParams(search: string, pathname = '/', saved: SavedParams = {}): AppParams {
  const q = new URLSearchParams(search);
  const mode = parseModePath(pathname);
  const freecam = parseCam(q.get('freecam'));
  const quality = q.get('quality');
  const radius = parseRadiusOverride(q.get('radius'));
  const time = q.get('time');
  const timeChoice =
    time === 'day' || time === 'dusk' || time === 'night' || time === 'auto'
      ? time
      : (saved.time ?? 'day');
  const camera = q.get('camera');
  return {
    mode,
    startInCar: mode === 'drive' && freecam === null && q.get('drive') !== '0',
    freecam,
    at: parseSpot(q.get('at')),
    quality: parseQuality(quality) ?? saved.quality ?? null,
    frozen: q.get('frozen') === '1',
    touch: q.get('touch') === '1' ? 'on' : q.get('touch') === '0' ? 'off' : 'auto',
    camera:
      camera === 'first' || camera === 'third' || camera === 'orbit'
        ? camera
        : (saved.camera ?? null),
    // «Авто» starts its day in the morning.
    time: timeChoice === 'auto' ? 'day' : timeChoice,
    timeChoice,
    weather: parseWeather(q.get('weather')) ?? saved.weather ?? 'clear',
    binaryTiles: q.get('tiles') === 'binary',
    workerBinaryTiles: mode !== 'build' && q.get('tiles') === 'worker-binary',
    minimal: q.get('minimal') === '1' ? true : q.get('minimal') === '0' ? false : null,
    radius: radius ?? { ...DEFAULT_TUNING },
    customRadius: radius !== null,
    debug: new Set(
      (q.get('debug') ?? '')
        .split(',')
        .map(flag => flag.trim())
        .filter(Boolean),
    ),
    pages: mode !== 'build' && wantsPages(q.get('city')),
    pagesAsked: q.get('city') === 'pages',
    governor: q.get('gov') === '1' ? true : q.get('gov') === '0' ? false : null,
    zp: q.get('zp') !== '0',
    season: parseSeason(q.get('season')) ?? saved.season ?? 'auto',
    date: parseMonthDay(q.get('date')),
  };
}
