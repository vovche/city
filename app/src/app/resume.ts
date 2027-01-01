// Starts the page again at the same place: after the browser took the GPU away (normal for a phone
// in the background), after a choice only a new start can apply, and when the new renderer gives up.
import type { CameraPose } from '../camera/pose';
import type { ChaseState } from '../drive/chase-camera';
import { MAX_HEAT } from '../police/wanted';
import { CAR_PAINTS } from '../traffic/car-model';
import type { DrivenCar } from './session';
import { AT_HOME, TOWN } from './town';
import { isQuality, type Quality } from '../render/quality-levels';

export type PageStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;

export interface ResumeCar {
  model: string;
  paint: number;
  key: string;
  source: DrivenCar['source'];
  camera: ChaseState;
  /** The folding roof is open; absent when closed. */
  roof?: 1;
}

export interface Resume {
  car?: ResumeCar;
  heat?: number;
  at: number;
  /** Why, for the console and the diagnostics. */
  reason: string;
  kind: 'car' | 'foot' | 'air';
  x: number;
  z: number;
  yaw: number;
  /** The flying camera. */
  pose: CameraPose | null;
  /** Level that was chosen a moment ago; the address may still name the old one. */
  quality: Quality | null;
  /** Kept when the page went to the background: counts only if the browser threw the tab away. */
  asleep?: boolean;
}

/** A place in one town means nothing in another. */
const RESUME_KEY = AT_HOME ? 'bell.resume' : `bell.resume.${TOWN.id}`;
const STARTS_KEY = 'bell.restarts';
/** A place older than this is forgotten: the player has come for a new game, ms. */
const FRESH_MS = 30 * 60_000;
/** More starts than this in the time mean that starting again does not help. */
const MOST_STARTS = 3;
const STARTS_MS = 3 * 60_000;

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Once in town the current mode overrides the original drive URL. */
export function startsDriving(resume: Resume | null, startInCar: boolean): boolean {
  return resume ? resume.kind === 'car' : startInCar;
}

function parseCar(raw: unknown): ResumeCar | null {
  if (!raw || typeof raw !== 'object') return null;
  const { model, paint, key, source, camera, roof } = raw as Record<string, unknown>;
  if (typeof model !== 'string' || typeof key !== 'string' || !model || !key) return null;
  if (!isNumber(paint) || !Number.isInteger(paint) || paint < 0 || paint >= CAR_PAINTS.length)
    return null;
  if (source !== 'parked' && source !== 'traffic' && source !== 'runtime' && source !== 'free')
    return null;
  if (!camera || typeof camera !== 'object') return null;
  const { view, orbit, height } = camera as Record<string, unknown>;
  if (view !== 'close' && view !== 'orbit' && view !== 'wide' && view !== 'cockpit') return null;
  if (!isNumber(orbit) || !isNumber(height)) return null;
  return {
    model,
    paint,
    key,
    source,
    camera: { view, orbit, height },
    ...(roof === 1 && { roof }),
  };
}

function parsePose(raw: unknown): CameraPose | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { x, y, z, yaw, pitch } = raw as Record<string, unknown>;
  return isNumber(x) && isNumber(y) && isNumber(z) && isNumber(yaw) && isNumber(pitch)
    ? { x, y, z, yaw, pitch }
    : null;
}

export function parseResume(text: string | null, now: number, discarded = false): Resume | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const { at, reason, kind, x, z, yaw, pose, quality, asleep, car, heat } = raw as Record<
    string,
    unknown
  >;
  if (asleep === true && !discarded) return null;
  if (!isNumber(at) || at > now || now - at > FRESH_MS) return null;
  if (!isNumber(x) || !isNumber(z) || !isNumber(yaw)) return null;
  if (kind !== 'car' && kind !== 'foot' && kind !== 'air') return null;
  const vehicle = kind === 'car' && parseCar(car);
  return {
    ...(vehicle && { car: vehicle }),
    ...(isNumber(heat) && heat > 0 && heat <= MAX_HEAT && { heat }),
    at,
    reason: typeof reason === 'string' ? reason : '',
    kind,
    x,
    z,
    yaw,
    pose: parsePose(pose),
    quality: typeof quality === 'string' && isQuality(quality) ? quality : null,
  };
}

/** The place to start at, once. */
export function takeResume(
  storage: PageStorage,
  now = Date.now(),
  discarded = false,
): Resume | null {
  try {
    const resume = parseResume(storage?.getItem(RESUME_KEY) ?? null, now, discarded);
    storage?.removeItem(RESUME_KEY);
    return resume;
  } catch {
    return null;
  }
}

export function keepResume(storage: PageStorage, resume: Resume): boolean {
  try {
    storage?.setItem(RESUME_KEY, JSON.stringify(resume));
    return storage !== null;
  } catch {
    return false;
  }
}

/** Counts a start; false when there were too many in a short time. */
export function mayRestart(storage: PageStorage, now = Date.now()): boolean {
  try {
    const known: unknown = JSON.parse(storage?.getItem(STARTS_KEY) ?? '[]');
    const recent = (Array.isArray(known) ? known : []).filter(
      at => isNumber(at) && at <= now && now - at < STARTS_MS,
    );
    if (recent.length >= MOST_STARTS) return false;
    storage?.setItem(STARTS_KEY, JSON.stringify([...recent, now]));
    // Without a memory nobody could stop a loop.
    return storage !== null;
  } catch {
    return false;
  }
}
