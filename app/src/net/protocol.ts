// What the game and a room say to each other. JSON for what must arrive; binary frames are motion:
// one byte (to the room: the bits of the places it is for; from the room: the place it is from),
// then the bytes of motion.ts. Everything that comes in is checked here, on both sides.

export const PROTOCOL_VERSION = 1;
/** Places in a room; the number of a place is the id of its player. */
export const MOST_PLAYERS = 8;
/** Longest text message, characters: an offer of WebRTC is the biggest. */
export const MESSAGE_MAX = 12_000;
export const SIGNAL_MAX = 10_000;
export const CHAT_MAX = 200;
export const NICK_MAX = 16;
export const MOST_SEATS = 3;
export const COUNTDOWN_MS = 5000;

export const ROOM_MODES = ['peace', 'fight'] as const;
export type RoomMode = (typeof ROOM_MODES)[number];
export const ROOM_TIMES = ['day', 'dusk', 'night'] as const;
export const ROOM_WEATHER = ['clear', 'rain', 'fog', 'random'] as const;

/** What the maker of a room chooses. */
export interface RoomChoice {
  mode: RoomMode;
  season?: 'summer' | 'winter';
  time: (typeof ROOM_TIMES)[number];
  weather: (typeof ROOM_WEATHER)[number];
  /** Version of the map; everybody must have the same. */
  map: string;
}

export interface RoomInfo extends RoomChoice {
  name: string;
  slug: string;
  code: string;
  /** For the link; opens the room without the code. */
  key: string;
  /** Seed of everything that is random and shared, such as the changes of weather. */
  seed: number;
  /** Time of the room at which it was made, ms. */
  since: number;
}

export type Look = Record<string, string | number>;
export interface Car {
  kind: string;
  paint: number;
  model: string;
}
export interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
}
export interface Seat {
  driver: number;
  /** 1 … MOST_SEATS; 0 is the driver. */
  place: number;
}

export interface Player {
  id: number;
  nick: string;
  look: Look;
  /** Hidden tab or a replay: stands still. */
  away: boolean;
  /** Lost the connection; the place is kept for a while. */
  lost: boolean;
  car: Car | null;
  seat: Seat | null;
}

/** A car that no longer stands where the map puts it. */
export interface MovedCar {
  key: string;
  car: Car;
  /** Null while somebody drives it: the player `by`. */
  spot: Spot | null;
  by: number | null;
}

export interface RoomRacePlayer {
  id: number;
  nextCp: number;
  lastCpAt: number;
  finishMs: number | null;
  dnf: boolean;
  left: boolean;
}
export interface RoomRace {
  track: number;
  startedBy: number;
  goAt: number;
  checkpoints: number;
  players: RoomRacePlayer[];
}

export type GameEvent =
  | { k: 'chat'; text: string }
  | { k: 'phrase'; n: number }
  | { k: 'emote'; name: string }
  | { k: 'look'; look: Look }
  | { k: 'away'; on: boolean }
  /** Took a car; `key` names one that others may see too. */
  | { k: 'drive'; car: Car; key: string | null }
  /** Left the car here; passengers get out. */
  | { k: 'park'; spot: Spot }
  | { k: 'wreck' }
  | { k: 'sit'; driver: number; place: number }
  | { k: 'stand' }
  | { k: 'raceStart'; track: number; checkpoints: number }
  | { k: 'raceCancel' }
  | { k: 'raceCp'; cp: number }
  | { k: 'raceFinish' }
  | { k: 'raceDnf' };

export type ToRoom =
  | {
      t: 'hello';
      v: number;
      nick: string;
      look: Look;
      map: string;
      /** One of these opens the room; `resume` also gives the old place back. */
      key?: string;
      code?: string;
      resume?: string;
    }
  | { t: 'time'; c: number }
  | { t: 'signal'; to: number; data: string }
  /** The room as a witness: where the player is, every two seconds. */
  | { t: 'seen'; x: number; z: number; mode: string }
  | { t: 'event'; id: number; e: GameEvent }
  | { t: 'bye' };

export type Refusal = 'version' | 'map' | 'code' | 'full' | 'gone' | 'wait' | 'hello';
export type Denial = 'busy' | 'often' | 'wrong';

export type FromRoom =
  | {
      t: 'welcome';
      you: number;
      resume: string;
      room: RoomInfo;
      /** Time of the room, ms. */
      now: number;
      players: Player[];
      cars: MovedCar[];
      /** Motion packets a second that the room passes on for a player without a direct way. */
      relayHz: number;
      race?: RoomRace | null;
    }
  | { t: 'refused'; why: Refusal }
  | { t: 'player'; player: Player }
  | { t: 'left'; id: number }
  | { t: 'code'; code: string }
  | { t: 'time'; c: number; s: number }
  | { t: 'signal'; from: number; data: string }
  | { t: 'event'; by: number; at: number; e: GameEvent; key?: string }
  | { t: 'accepted'; id: number }
  | { t: 'denied'; id: number; why: Denial };

/** Close codes: after these the game must not try again by itself. */
export const CLOSE = { REFUSED: 4001, REPLACED: 4002, FLOOD: 4003 } as const;

const NAME = /^[a-z][a-z0-9-]{0,23}$/i;
const LABEL = /^[\w.+-]{0,40}$/;
const KEY = /^[\w:.,+-]{1,48}$/;
const SECRET = /^[\w-]{16,64}$/;
const NICK = /^[\p{L}\p{N}][\p{L}\p{N} _'’.-]*$/u;
/** Half of the map and some air around it, m. */
const FAR_M = 20_000;

type Fields = Record<string, unknown>;
const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const matches = (value: unknown, pattern: RegExp): value is string =>
  typeof value === 'string' && pattern.test(value);
const isWhole = (value: unknown, min: number, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const isNear = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Math.abs(value) <= limit;
const oneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  values.includes(value as T);
const isPlace = (value: unknown): value is number => isWhole(value, 0, MOST_PLAYERS - 1);

/** A nick as others will see it, or null when nothing readable is left. */
export function cleanNick(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const nick = [...text.normalize('NFC').replace(/\s+/g, ' ').trim()].slice(0, NICK_MAX).join('');
  return NICK.test(nick) ? nick.trim() : null;
}

/** One line without control characters and marks that turn the direction of the text. */
export function cleanChat(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const line = text
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ')
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    // Piles of accents that climb over other lines.
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .trim();
  return line ? [...line].slice(0, CHAT_MAX).join('') : null;
}

function readLook(value: unknown): Look | null {
  if (!isObject(value)) return null;
  const entries = Object.entries(value);
  const valid = entries.every(
    ([key, v]) => NAME.test(key) && (matches(v, /^[\w-]{0,24}$/) || isWhole(v, 0, 999)),
  );
  return valid && entries.length <= 24 ? (Object.fromEntries(entries) as Look) : null;
}

function readCar(value: unknown): Car | null {
  if (!isObject(value)) return null;
  const { kind, paint, model } = value;
  return matches(kind, NAME) && isWhole(paint, 0, 999) && matches(model, LABEL)
    ? { kind, paint, model }
    : null;
}

function readSpot(value: unknown): Spot | null {
  if (!isObject(value)) return null;
  const { x, y, z, yaw } = value;
  return isNear(x, FAR_M) && isNear(y, FAR_M) && isNear(z, FAR_M) && isNear(yaw, 100)
    ? { x, y, z, yaw }
    : null;
}

function readEvent(value: unknown): GameEvent | null {
  if (!isObject(value)) return null;
  switch (value.k) {
    case 'chat': {
      const text = cleanChat(value.text);
      return text ? { k: 'chat', text } : null;
    }
    case 'phrase':
      return isWhole(value.n, 0, 99) ? { k: 'phrase', n: value.n } : null;
    case 'emote':
      return matches(value.name, NAME) ? { k: 'emote', name: value.name } : null;
    case 'look': {
      const look = readLook(value.look);
      return look && { k: 'look', look };
    }
    case 'away':
      return typeof value.on === 'boolean' ? { k: 'away', on: value.on } : null;
    case 'drive': {
      const car = readCar(value.car);
      const { key } = value;
      return car && (key === null || matches(key, KEY)) ? { k: 'drive', car, key } : null;
    }
    case 'park': {
      const spot = readSpot(value.spot);
      return spot && { k: 'park', spot };
    }
    case 'wreck':
      return { k: 'wreck' };
    case 'sit': {
      const { driver, place } = value;
      return isPlace(driver) && isWhole(place, 1, MOST_SEATS) ? { k: 'sit', driver, place } : null;
    }
    case 'stand':
      return { k: 'stand' };
    case 'raceStart':
      return isWhole(value.track, 0, 19) && isWhole(value.checkpoints, 2, 50)
        ? { k: 'raceStart', track: value.track, checkpoints: value.checkpoints }
        : null;
    case 'raceCancel':
      return { k: 'raceCancel' };
    case 'raceCp':
      return isWhole(value.cp, 0, 49) ? { k: 'raceCp', cp: value.cp } : null;
    case 'raceFinish':
      return { k: 'raceFinish' };
    case 'raceDnf':
      return { k: 'raceDnf' };
    default:
      return null;
  }
}

function readHello(value: Fields): ToRoom | null {
  const { v, map, key, code, resume } = value;
  const nick = cleanNick(value.nick);
  const look = readLook(value.look);
  if (!isWhole(v, 0, 9999) || !nick || !look || !matches(map, LABEL)) return null;
  const secret = (text: unknown): boolean => text === undefined || matches(text, SECRET);
  if (!secret(key) || !secret(resume)) return null;
  if (code !== undefined && !matches(code, /^\d{4}$/)) return null;
  return {
    ...{ t: 'hello', v, nick, look, map },
    ...{ key: key as string, code: code as string, resume: resume as string },
  };
}

/** A message to the room made only of known and valid fields, or null. */
export function readToRoom(text: string): ToRoom | null {
  if (text.length > MESSAGE_MAX) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(value)) return null;
  switch (value.t) {
    case 'hello':
      return readHello(value);
    case 'time':
      return isNear(value.c, Number.MAX_SAFE_INTEGER) ? { t: 'time', c: value.c } : null;
    case 'signal': {
      const { to, data } = value;
      return isPlace(to) && typeof data === 'string' && data.length <= SIGNAL_MAX
        ? { t: 'signal', to, data }
        : null;
    }
    case 'seen': {
      const { x, z, mode } = value;
      return isNear(x, FAR_M) && isNear(z, FAR_M) && matches(mode, NAME)
        ? { t: 'seen', x, z, mode }
        : null;
    }
    case 'event': {
      const e = readEvent(value.e);
      return e && isWhole(value.id, 0, Number.MAX_SAFE_INTEGER)
        ? { t: 'event', id: value.id, e }
        : null;
    }
    case 'bye':
      return { t: 'bye' };
    default:
      return null;
  }
}

export function readChoice(value: unknown): RoomChoice | null {
  if (!isObject(value)) return null;
  const { mode, time, weather, map, season } = value;
  if (season !== undefined && season !== 'summer' && season !== 'winter') return null;
  return oneOf(ROOM_MODES, mode) &&
    oneOf(ROOM_TIMES, time) &&
    oneOf(ROOM_WEATHER, weather) &&
    matches(map, LABEL)
    ? { mode, time, weather, map, ...(season && { season }) }
    : null;
}
