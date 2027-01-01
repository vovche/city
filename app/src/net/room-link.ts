import { RoomBreaks } from './room-breaks';
import { readStreet, type Street } from './street';
import { tiles } from '../../../map.lock.json';
import { decodeMotion, encodeMotion, type Motion } from './motion';
import { createP2pMesh, type P2pMesh } from './p2p';
import { OKHTYRKA, TOWN, type Town } from '../app/town';
import {
  COUNTDOWN_MS,
  MOST_PLAYERS,
  PROTOCOL_VERSION,
  type Denial,
  type FromRoom,
  type GameEvent,
  type Look,
  type MovedCar,
  type Player,
  type Refusal,
  type RoomChoice,
  type RoomInfo,
  type RoomRace,
  type ToRoom,
} from './protocol';

// `VITE_ROOM_SERVER`: the room server (`server/`; `bun run dev:server` for http://localhost:41063).
// Empty: no rooms — nothing is called and the lobby says there is no connection.
// `VITE_STUN_SERVER`: the STUN server that lets players find each other directly. Empty: none, so a
// local room stays on this machine or the LAN and motion goes through the room server.
// Read at use, not at load: Vite inlines the values, Bun (the tests) reads the environment live.
const roomServer = (): string =>
  import.meta.env.VITE_ROOM_SERVER ?? 'https://city-server.vov-che.workers.dev';
const iceServers = (): RTCIceServer[] | undefined => {
  const stun = import.meta.env.VITE_STUN_SERVER;
  return stun === undefined ? undefined : stun ? [{ urls: stun }] : [];
};
const MAP_VERSION = tiles.content.slice(0, 32);
/**
 * The map of a room. The server lets in only the same one, so players in two towns never share a
 * room. Okhtyrka keeps the bare version: a game from before the towns understands it.
 */
export const roomMap = (town: Town): string =>
  town === OKHTYRKA ? MAP_VERSION : `${town.id}-${MAP_VERSION.slice(0, 16)}`;
const WAIT_MS = 5000;
const RETRY_MS = 2000;
const TIME_SYNC_MS = 5_000;
const TIME_MAX_RTT_MS = 5000;
const TIME_DRIFT_MS = 250;
const MOST_CARS = 64;
const unavailable = 'Немає зв’язку з кімнатою. Спробуй ще раз.';
const errors: Record<Refusal, string> = {
  version: 'Онови сторінку гри.',
  map: 'Карта змінилася. Онови сторінку.',
  code: 'Перевір код або попроси нове посилання.',
  full: 'Усі місця зайняті.',
  gone: 'Кімната вже закрита.',
  wait: 'Спробуй за хвилину.',
  hello: 'Перевір прізвисько.',
};
export async function createRoom(
  choice: Omit<RoomChoice, 'mode' | 'map'>,
  town = TOWN,
): Promise<RoomInfo> {
  const server = roomServer();
  if (!server) throw Error(unavailable);
  const response = await fetch(server + '/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ ...choice, mode: 'peace', map: roomMap(town) }),
    signal: AbortSignal.timeout(WAIT_MS),
  });
  if (!response.ok) throw Error(unavailable);
  return response.json();
}

interface Ticket {
  slug: string;
  nick: string;
  look?: Look;
  key?: string;
  code?: string;
  resume?: string;
}
export class RoomLink {
  players = new Map<number, Player>();
  cars = new Map<string, MovedCar>();
  race: RoomRace | null = null;
  wardrobeArt = false;
  connectionGeneration = 0;
  room!: RoomInfo;
  you = -1;
  status = '';
  interval = 100;
  offset = 0;
  change = () => {};
  motion = (_id: number, _motion: Motion) => {};
  denied?: (id: number, why: Denial) => void;
  onEvent?: (by: number, at: number, e: GameEvent, key?: string) => void;
  onStreet?: (from: number, at: number, state: Street) => void;
  street(state: Street): void {
    this.send({ t: 'street', at: Math.round(this.roomNow()), state });
  }
  onCars?: () => void;
  onRace?: () => void;
  private socket?: WebSocket;
  private p2p?: P2pMesh;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private pingTimer?: ReturnType<typeof setInterval>;
  private bestRtt = Infinity;
  private hasTimeSample = false;
  private stopped = false;
  private eventId = 0;
  constructor(
    private ticket: Ticket,
    readonly town = TOWN,
  ) {}
  roomNow(): number {
    return performance.now() + this.offset;
  }
  private remoteIds(): number[] {
    return [...this.players.keys()].filter(id => id !== this.you);
  }
  private remoteMask(): number {
    let mask = 0;
    for (const p of this.players.values())
      if (!p.lost && p.id !== this.you && p.id >= 0 && p.id < MOST_PLAYERS) mask |= 1 << p.id;
    return mask;
  }
  private dropCarBy(id: number) {
    for (const [k, c] of this.cars) if (c.by === id) this.cars.delete(k);
  }
  private clearSeats(driver: number) {
    for (const p of this.players.values()) if (p.seat?.driver === driver) p.seat = null;
  }
  private rememberCar(car: MovedCar) {
    this.cars.delete(car.key);
    this.cars.set(car.key, car);
    if (this.cars.size > MOST_CARS)
      for (const [k, c] of this.cars)
        if (c.spot !== null) {
          this.cars.delete(k);
          break;
        }
  }
  private applyRaceEvent(by: number, at: number, e: GameEvent): boolean {
    if (e.k === 'raceStart') {
      this.race = {
        track: e.track,
        startedBy: by,
        goAt: at + COUNTDOWN_MS,
        checkpoints: e.checkpoints,
        players: [...this.players.values()].map(pl => ({
          id: pl.id,
          nextCp: 0,
          lastCpAt: at,
          finishMs: null,
          dnf: false,
          left: false,
        })),
      };
      return true;
    }
    if (e.k === 'raceCancel') {
      this.race = null;
      return true;
    }
    const entry = this.race?.players.find(pl => pl.id === by);
    if (e.k === 'raceCp') {
      if (entry) {
        entry.nextCp++;
        entry.lastCpAt = at;
      }
      return Boolean(entry);
    }
    if (e.k === 'raceFinish') {
      if (entry && this.race) {
        entry.nextCp = this.race.checkpoints;
        entry.lastCpAt = at;
        entry.finishMs = Math.max(0, at - this.race.goAt);
      }
      return Boolean(entry);
    }
    if (e.k === 'raceDnf') {
      if (entry) entry.dnf = true;
      return Boolean(entry);
    }
    return false;
  }
  static async resume(slug: string) {
    const ticket = JSON.parse(sessionStorage.getItem('city.room') || 'null') as Ticket | null;
    if (!ticket || ticket.slug !== slug) throw Error(unavailable);
    const link = new RoomLink(ticket);
    await link.connect();
    return link;
  }
  readonly breaks = new RoomBreaks(key => this.send({ t: 'break', key }));
  private send(message: ToRoom) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }
  private stopTimers() {
    if (this.retryTimer !== undefined) {
      clearTimeout(this.retryTimer);
      this.retryTimer = undefined;
    }
    if (this.pingTimer !== undefined) {
      clearInterval(this.pingTimer);
      this.pingTimer = undefined;
    }
  }
  private pingTime() {
    this.send({ t: 'time', c: performance.now() });
  }
  seen(x: number, z: number, mode: string, y?: number, speed?: number): void {
    this.send({ t: 'seen', x, z, mode, y, speed });
  }
  motionInterval(): number {
    const mask = this.remoteMask();
    return mask !== 0 && this.p2p && (this.p2p.openMask() & mask) === mask ? 50 : this.interval;
  }
  event(e: GameEvent): number {
    const id = ++this.eventId;
    if (e.k === 'look') {
      this.ticket.look = { ...e.look };
      if (this.room) {
        try {
          sessionStorage.setItem('city.room', JSON.stringify(this.ticket));
        } catch {}
      }
    }
    this.send({ t: 'event', id, e });
    return id;
  }
  move(m: Motion) {
    const targetMask = this.remoteMask();
    if (!targetMask) return;
    const bytes = encodeMotion(m);
    const fallback = this.p2p ? this.p2p.sendMotion(bytes, targetMask) : targetMask;
    if (
      !fallback ||
      this.socket?.readyState !== WebSocket.OPEN ||
      this.socket.bufferedAmount > 1024
    )
      return;
    const frame = new Uint8Array(bytes.length + 1);
    frame[0] = fallback;
    frame.set(bytes, 1);
    this.socket.send(frame);
  }
  close(leave = true) {
    this.stopped = true;
    this.stopTimers();
    this.p2p?.close();
    this.p2p = undefined;
    if (leave) this.send({ t: 'bye' });
    this.socket?.close();
  }
  connect(): Promise<void> {
    this.stopTimers();
    const server = roomServer();
    if (!server) return Promise.reject(Error(unavailable));
    return new Promise((resolve, reject) => {
      const { slug, look, ...credentials } = this.ticket;
      const socket = (this.socket = new WebSocket(server.replace(/^http/, 'ws') + '/ws/' + slug));
      socket.binaryType = 'arraybuffer';
      const timeout = setTimeout(() => {
        socket.close();
        reject(Error(unavailable));
      }, WAIT_MS);
      let joined = false;
      socket.onopen = () =>
        this.send({
          t: 'hello',
          v: PROTOCOL_VERSION,
          map: roomMap(this.town),
          look: look ?? {},
          ...credentials,
        });
      socket.onmessage = ({ data }) => {
        if (this.stopped || socket !== this.socket) return;
        if (data instanceof ArrayBuffer) {
          const bytes = new Uint8Array(data);
          const m = decodeMotion(bytes.subarray(1));
          if (m) this.motion(bytes[0]!, m);
          return;
        }
        let msg: FromRoom;
        try {
          msg = JSON.parse(data);
        } catch {
          return;
        }
        switch (msg.t) {
          case 'welcome':
            clearTimeout(timeout);
            this.you = msg.you;
            this.wardrobeArt = msg.wardrobeArt === true;
            this.connectionGeneration++;
            this.room = msg.room;
            this.breaks.replace(msg.breaks ?? []);
            this.ticket = {
              slug,
              nick: this.ticket.nick,
              look: this.ticket.look ?? {},
              resume: msg.resume,
              key: msg.room.key,
            };
            this.offset = msg.now - performance.now();
            this.bestRtt = Infinity;
            this.hasTimeSample = false;
            this.interval = 1000 / msg.relayHz;
            this.players = new Map(msg.players.map(p => [p.id, p]));
            this.cars = new Map(msg.cars.map(c => [c.key, c]));
            this.race = msg.race ?? null;
            try {
              sessionStorage.setItem('city.room', JSON.stringify(this.ticket));
            } catch {
              this.close();
              reject(Error('Дозволь збереження даних у браузері.'));
              return;
            }
            this.p2p?.close();
            this.p2p = createP2pMesh({
              you: this.you,
              iceServers: iceServers(),
              sendSignal: (to, signal) => this.send({ t: 'signal', to, data: signal }),
              onMotion: (from, bytes) => {
                const m = decodeMotion(bytes);
                if (m) this.motion(from, m);
              },
            });
            this.p2p.sync(this.remoteIds());
            this.onCars?.();
            this.onRace?.();
            this.pingTime();
            if (this.pingTimer !== undefined) clearInterval(this.pingTimer);
            this.pingTimer = setInterval(() => this.pingTime(), TIME_SYNC_MS);
            joined = true;
            this.status = '';
            resolve();
            break;
          case 'time': {
            const now = performance.now();
            const rtt = now - msg.c;
            if (rtt >= 0 && rtt < TIME_MAX_RTT_MS) {
              const sampleOffset = msg.s + rtt / 2 - now;
              const trusted = rtt <= Math.max(this.bestRtt * 2, 500);
              if (
                !this.hasTimeSample ||
                rtt <= this.bestRtt ||
                (trusted && Math.abs(sampleOffset - this.offset) > TIME_DRIFT_MS)
              ) {
                this.offset = sampleOffset;
                this.bestRtt = Math.min(this.bestRtt, rtt);
                this.hasTimeSample = true;
              }
            }
            return;
          }
          case 'break':
            this.breaks.change(msg.key, msg.broken);
            break;
          case 'street': {
            const state = readStreet(msg.state);
            if (state && Number.isSafeInteger(msg.at)) this.onStreet?.(msg.from, msg.at, state);
            return;
          }
          case 'signal':
            void this.p2p?.signal(msg.from, msg.data);
            return;
          case 'refused':
            clearTimeout(timeout);
            this.stopped = true;
            this.status = errors[msg.why];
            socket.close();
            reject(Error(this.status, { cause: msg.why }));
            break;
          case 'denied':
            this.denied?.(msg.id, msg.why);
            return;
          case 'player': {
            const wasLost = this.players.get(msg.player.id)?.lost;
            this.players.set(msg.player.id, msg.player);
            if (wasLost && !msg.player.lost) this.p2p?.remove(msg.player.id);
            this.p2p?.sync(this.remoteIds());
            break;
          }
          case 'left':
            this.dropCarBy(msg.id);
            this.clearSeats(msg.id);
            this.players.delete(msg.id);
            this.p2p?.remove(msg.id);
            if (this.race)
              this.race.players = this.race.players.flatMap(entry =>
                entry.id !== msg.id
                  ? [entry]
                  : entry.finishMs !== null
                    ? [{ ...entry, left: true }]
                    : [],
              );
            this.onCars?.();
            this.onRace?.();
            break;
          case 'code':
            this.room.code = msg.code;
            break;
          case 'event': {
            const p = this.players.get(msg.by);
            if (!p) return;
            const e = msg.e;
            let carsChanged = false;
            let raceChanged = false;
            if (e.k === 'look') p.look = e.look;
            else if (e.k === 'away') p.away = e.on;
            else if (e.k === 'sit') p.seat = { driver: e.driver, place: e.place };
            else if (e.k === 'stand') p.seat = null;
            else if (e.k === 'custodyCar') p.custodyCar = e.spot;
            else if (e.k === 'takeCar') {
              const victim = this.players.get(e.driver);
              const car = victim?.car ?? this.cars.get(e.key)?.car;
              if (!victim || !car) return;
              victim.car = null;
              this.clearSeats(e.driver);
              p.car = car;
              this.rememberCar({ key: e.key, car, spot: null, by: msg.by });
              carsChanged = true;
            } else if (e.k === 'drive') {
              this.dropCarBy(msg.by);
              this.clearSeats(msg.by);
              p.car = e.car;
              if (msg.key) this.rememberCar({ key: msg.key, car: e.car, spot: null, by: msg.by });
              carsChanged = true;
            } else if (e.k === 'park') {
              const car = p.car ?? [...this.cars.values()].find(c => c.by === msg.by)?.car;
              p.car = null;
              this.clearSeats(msg.by);
              if (msg.key && car) {
                this.dropCarBy(msg.by);
                this.rememberCar({ key: msg.key, car, spot: e.spot, by: null });
              }
              carsChanged = true;
            } else if (e.k === 'wreck') {
              this.dropCarBy(msg.by);
              this.clearSeats(msg.by);
              p.car = null;
              carsChanged = true;
            } else raceChanged = this.applyRaceEvent(msg.by, msg.at, e);
            this.onEvent?.(msg.by, msg.at, msg.e, msg.key);
            if (carsChanged) this.onCars?.();
            if (raceChanged) this.onRace?.();
            break;
          }
          default:
            return;
        }
        this.change();
      };
      socket.onclose = ({ code }) => {
        clearTimeout(timeout);
        if (this.pingTimer !== undefined) {
          clearInterval(this.pingTimer);
          this.pingTimer = undefined;
        }
        if (!joined) reject(Error(unavailable));
        if (this.stopped || socket !== this.socket || !this.room) return;
        this.stopped = code >= 4000;
        if (this.stopped) {
          this.p2p?.close();
          this.p2p = undefined;
        }
        this.status = this.stopped ? 'З’єднання закрито.' : 'Відновлюємо зв’язок…';
        this.change();
        if (!this.stopped)
          this.retryTimer = setTimeout(() => {
            this.retryTimer = undefined;
            if (!this.stopped) void this.connect().catch(() => {});
          }, RETRY_MS);
      };
    });
  }
}
