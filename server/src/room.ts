// A room of friends: who is in it, what has happened, and the way for motion that cannot go
// directly. No Cloudflare here. Nothing runs by itself: the owner calls `wake` at the time that
// `nextWake` names. What must survive a sleep is in `Saved` and in the state of each connection.
import {
  CLOSE,
  COUNTDOWN_MS,
  MOST_PLAYERS,
  PROTOCOL_VERSION,
  readToRoom,
  type FromRoom,
  type GameEvent,
  type MovedCar,
  type Player,
  type Refusal,
  type RoomInfo,
  type RoomRace,
  type ToRoom,
} from '../../app/src/net/protocol';
import { MOTION_BYTES } from '../../app/src/net/motion';
import { judge, type Witnessed } from './judge';
import { createLimiter } from './limiter';

/** The place of a player who lost the connection is kept, ms. */
export const KEEP_PLACE_MS = 60_000;
/** An empty room is forgotten, ms. */
export const KEEP_EMPTY_MS = 10 * 60_000;
/** Time to say hello, ms. */
export const HELLO_MS = 10_000;
/** After so many wrong codes the room gets a new one, so guessing never comes far. */
export const WRONG_CODES = 40;
const TRIES_A_MINUTE = 5;
const MOST_CARS = 64;
const RELAY_HZ = 10;
/** Connections that have not said hello yet. */
const MOST_STRANGERS = 16;

/** Kept with a connection through a sleep. */
export interface Link {
  /** Null before the hello. */
  player: Player | null;
  resume: string;
  since: number;
  seen: Witnessed | null;
}

export interface Connection {
  link: Link;
  /** Network address, only to slow down guessing; never stored or logged. */
  address: string;
  /** Writes `link` down. */
  keep(): void;
  send(data: string | Uint8Array<ArrayBuffer>): void;
  close(code: number, why: string): void;
}

interface Lost {
  player: Player;
  resume: string;
  until: number;
}

export interface Saved {
  info: RoomInfo;
  cars: MovedCar[];
  lost: Lost[];
  /** Number of the next car that players have brought. */
  nextCar: number;
  wrongCodes: number;
  emptySince: number | null;
  race?: RoomRace | null;
}

export interface RoomDeps {
  now(): number;
  secret(): string;
  code(): string;
  connections(): Iterable<Connection>;
  /** Costs written rows of the daily limit: only for what a sleep must not lose. */
  save(saved: Saved | null): void;
}

export interface Room {
  info(): RoomInfo;
  open(connection: Connection): void;
  text(connection: Connection, text: string): void;
  motion(connection: Connection, bytes: Uint8Array): void;
  /** The connection is gone, already out of `connections()`. */
  closed(connection: Connection): void;
  wake(): void;
  nextWake(): number | null;
}

export const newRoom = (info: RoomInfo): Saved => ({
  ...{ info, cars: [], lost: [], nextCar: 1, wrongCodes: 0 },
  emptySince: info.since,
  race: null,
});

export function createRoom(saved: Saved, deps: RoomDeps): Room {
  const cars = new Map(saved.cars.map(car => [car.key, car]));
  // In memory only: a sleep forgives them, and a room that sleeps is not under attack.
  const tries = createLimiter<string>(TRIES_A_MINUTE, 60_000);
  const events = createLimiter<Connection>(20, 5_000);
  const chats = createLimiter<Connection>(5, 10_000);
  const signals = createLimiter<Connection>(200, 10_000);
  const frames = createLimiter<Connection>(RELAY_HZ * 3, 2_000);
  const messages = createLimiter<Connection>(400, 10_000);
  let over = false;

  const save = (): void => {
    saved.cars = [...cars.values()];
    deps.save(saved);
  };
  const tell = (connection: Connection, message: FromRoom): void =>
    connection.send(JSON.stringify(message));
  const present = (): Connection[] => [...deps.connections()].filter(c => c.link.player);
  const everybody = (): Player[] => [
    ...present().map(c => c.link.player!),
    ...saved.lost.map(({ player }) => player),
  ];
  const tellAll = (message: FromRoom, except?: Connection): void => {
    const text = JSON.stringify(message);
    for (const connection of present()) if (connection !== except) connection.send(text);
  };
  const connectionOf = (id: number): Connection | undefined =>
    present().find(c => c.link.player!.id === id);

  const refuse = (connection: Connection, why: Refusal): void => {
    tell(connection, { t: 'refused', why });
    connection.close(CLOSE.REFUSED, why);
  };

  /** Leaves the seats beside this driver empty. */
  const emptySeats = (driver: number): void => {
    for (const connection of present()) {
      const player = connection.link.player!;
      if (player.seat?.driver !== driver) continue;
      player.seat = null;
      connection.keep();
      tellAll({ t: 'player', player });
    }
    for (const { player } of saved.lost) if (player.seat?.driver === driver) player.seat = null;
  };

  const remember = (car: MovedCar): void => {
    cars.delete(car.key);
    cars.set(car.key, car);
    // The oldest one that nobody drives goes back to where the map has it.
    if (cars.size > MOST_CARS)
      for (const [key, { spot }] of cars)
        if (spot) {
          cars.delete(key);
          break;
        }
  };
  const drivenKey = (id: number): string | null =>
    [...cars.values()].find(car => car.by === id)?.key ?? null;

  /** The player is gone for good. */
  const leave = (player: Player): void => {
    const key = drivenKey(player.id);
    // Nobody knows where the car stopped: it returns to its place on the map.
    if (key) cars.delete(key);
    emptySeats(player.id);
    if (saved.race)
      saved.race.players = saved.race.players.flatMap(entry =>
        entry.id !== player.id
          ? [entry]
          : entry.finishMs !== null
            ? [{ ...entry, left: true }]
            : [],
      );
    tellAll({ t: 'left', id: player.id });
    if (!present().length && !saved.lost.length) saved.emptySince = deps.now();
    save();
  };

  const wrongCode = (connection: Connection): void => {
    saved.wrongCodes++;
    if (saved.wrongCodes >= WRONG_CODES) {
      saved.wrongCodes = 0;
      saved.info.code = deps.code();
      tellAll({ t: 'code', code: saved.info.code });
    }
    save();
    refuse(connection, 'code');
  };

  const hello = (connection: Connection, message: Extract<ToRoom, { t: 'hello' }>): void => {
    const { info } = saved;
    if (message.v !== PROTOCOL_VERSION) return refuse(connection, 'version');
    const now = deps.now();
    const back = message.resume
      ? saved.lost.find(lost => lost.resume === message.resume && lost.until > now)
      : undefined;
    // The old connection of a phone may still look alive when the new one is here.
    const old = message.resume
      ? present().find(c => c !== connection && c.link.resume === message.resume)
      : undefined;
    if (!back && !old && message.key !== info.key) {
      if (!tries.allow(connection.address, now)) return refuse(connection, 'wait');
      if (!message.code) return refuse(connection, 'code');
      if (message.code !== info.code) return wrongCode(connection);
    }
    if (message.map !== info.map) return refuse(connection, 'map');

    let player = back?.player ?? old?.link.player ?? null;
    if (old) {
      old.link.player = null;
      old.keep();
      old.close(CLOSE.REPLACED, 'replaced');
    }
    if (back) saved.lost = saved.lost.filter(lost => lost !== back);
    if (!player) {
      const taken = new Set(everybody().map(({ id }) => id));
      const id = Array.from({ length: MOST_PLAYERS }, (_, i) => i).find(i => !taken.has(i));
      if (id === undefined) return refuse(connection, 'full');
      player = { ...{ id, away: false, lost: false, car: null, seat: null }, nick: '', look: {} };
    }
    Object.assign(player, { nick: message.nick, look: message.look, away: false, lost: false });
    connection.link.player = player;
    connection.link.resume = deps.secret();
    connection.keep();
    const changed = back || saved.emptySince !== null;
    saved.emptySince = null;
    if (changed) save();
    tell(connection, {
      ...{ t: 'welcome', you: player.id, resume: connection.link.resume, room: info, now },
      ...{
        players: everybody(),
        cars: [...cars.values()],
        relayHz: RELAY_HZ,
        race: saved.race ?? null,
      },
    });
    tellAll({ t: 'player', player }, connection);
  };

  /** What an accepted event changes; returns the key of the car it was about. */
  const apply = (player: Player, event: GameEvent, now: number): string | undefined => {
    switch (event.k) {
      case 'look':
        player.look = event.look;
        return;
      case 'away':
        player.away = event.on;
        return;
      case 'drive': {
        // Straight from one car into another: the first one is where the map had it.
        const before = drivenKey(player.id);
        if (before) cars.delete(before);
        emptySeats(player.id);
        const key = event.key ?? `room:${saved.nextCar++}`;
        player.car = event.car;
        remember({ key, car: event.car, spot: null, by: player.id });
        save();
        return key;
      }
      case 'park': {
        const key = drivenKey(player.id) ?? `room:${saved.nextCar++}`;
        remember({ key, car: player.car!, spot: event.spot, by: null });
        player.car = null;
        emptySeats(player.id);
        save();
        return key;
      }
      case 'wreck': {
        const key = drivenKey(player.id);
        if (key) cars.delete(key);
        player.car = null;
        emptySeats(player.id);
        save();
        return key ?? undefined;
      }
      case 'sit':
        player.seat = { driver: event.driver, place: event.place };
        return;
      case 'stand':
        player.seat = null;
        return;
      case 'raceStart':
        saved.race = {
          track: event.track,
          startedBy: player.id,
          goAt: now + COUNTDOWN_MS,
          checkpoints: event.checkpoints,
          players: everybody().map(p => ({
            id: p.id,
            nextCp: 0,
            lastCpAt: now,
            finishMs: null,
            dnf: false,
            left: false,
          })),
        };
        save();
        return;
      case 'raceCancel':
        saved.race = null;
        save();
        return;
      case 'raceCp': {
        const entry = saved.race?.players.find(p => p.id === player.id);
        if (entry) {
          entry.nextCp++;
          entry.lastCpAt = now;
        }
        return;
      }
      case 'raceFinish': {
        const entry = saved.race?.players.find(p => p.id === player.id);
        if (entry && saved.race) {
          entry.nextCp = saved.race.checkpoints;
          entry.lastCpAt = now;
          entry.finishMs = Math.max(0, now - saved.race.goAt);
          save();
        }
        return;
      }
      case 'raceDnf': {
        const entry = saved.race?.players.find(p => p.id === player.id);
        if (entry) {
          entry.dnf = true;
          save();
        }
        return;
      }
      default:
        return;
    }
  };

  const happen = (connection: Connection, id: number, event: GameEvent): void => {
    const player = connection.link.player!;
    const now = deps.now();
    const often =
      !events.allow(connection, now) || (event.k === 'chat' && !chats.allow(connection, now));
    const seen = new Map(
      present().flatMap(({ link }) => (link.seen ? [[link.player!.id, link.seen] as const] : [])),
    );
    const verdict = judge(event, {
      by: player,
      players: everybody(),
      cars,
      seen,
      now,
      race: saved.race ?? null,
    });
    const why = often ? 'often' : verdict;
    if (why) return tell(connection, { t: 'denied', id, why });
    const key = apply(player, event, now);
    connection.keep();
    tell(connection, { t: 'accepted', id });
    // Also to the one who did it: everybody sees shared things in the same order.
    tellAll({ t: 'event', by: player.id, at: now, e: event, ...(key && { key }) });
  };

  return {
    info: () => saved.info,
    open(connection) {
      const strangers = [...deps.connections()].filter(c => !c.link.player).length;
      if (over || strangers > MOST_STRANGERS) refuse(connection, over ? 'gone' : 'wait');
    },
    text(connection, text) {
      const { link } = connection;
      const now = deps.now();
      if (!messages.allow(connection, now)) return connection.close(CLOSE.FLOOD, 'flood');
      const message = readToRoom(text);
      if (over) return refuse(connection, 'gone');
      if (!link.player) {
        if (message?.t === 'hello') hello(connection, message);
        else refuse(connection, 'hello');
        return;
      }
      // A message of a newer game that this server does not know is not a reason to part.
      switch (message?.t) {
        case 'time':
          return tell(connection, { t: 'time', c: message.c, s: now });
        case 'signal':
          if (signals.allow(connection, now)) {
            const to = connectionOf(message.to);
            if (to) tell(to, { t: 'signal', from: link.player.id, data: message.data });
          }
          return;
        case 'seen': {
          const { x, z, mode } = message;
          link.seen = { x, z, mode, at: now };
          return connection.keep();
        }
        case 'event':
          return happen(connection, message.id, message.e);
        case 'bye': {
          const { player } = link;
          link.player = null;
          connection.keep();
          leave(player);
          return connection.close(1000, 'bye');
        }
      }
    },
    motion(connection, bytes) {
      const { player } = connection.link;
      if (!player || bytes.byteLength !== MOTION_BYTES + 1) return;
      if (!frames.allow(connection, deps.now())) return;
      const places = bytes[0]!;
      const frame = new Uint8Array(bytes);
      frame[0] = player.id;
      for (const to of present())
        if (to !== connection && places & (1 << to.link.player!.id)) to.send(frame);
    },
    closed(connection) {
      const { player, resume } = connection.link;
      if (!player || over) return;
      connection.link.player = null;
      player.lost = true;
      saved.lost.push({ player, resume, until: deps.now() + KEEP_PLACE_MS });
      save();
      tellAll({ t: 'player', player });
    },
    wake() {
      if (over) return;
      const now = deps.now();
      for (const connection of deps.connections())
        if (!connection.link.player && connection.link.since + HELLO_MS <= now)
          refuse(connection, 'hello');
      const gone = saved.lost.filter(lost => lost.until <= now);
      saved.lost = saved.lost.filter(lost => lost.until > now);
      for (const { player } of gone) leave(player);
      if (saved.emptySince !== null && saved.emptySince + KEEP_EMPTY_MS <= now) {
        over = true;
        deps.save(null);
      }
    },
    nextWake() {
      if (over) return null;
      const times = saved.lost.map(lost => lost.until);
      for (const { link } of deps.connections())
        if (!link.player) times.push(link.since + HELLO_MS);
      if (saved.emptySince !== null) times.push(saved.emptySince + KEEP_EMPTY_MS);
      return times.length ? Math.min(...times) : null;
    },
  };
}
