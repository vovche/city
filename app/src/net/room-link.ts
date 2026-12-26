import { tiles } from '../../../map.lock.json';
import { decodeMotion, encodeMotion, type Motion } from './motion';
import {
  PROTOCOL_VERSION,
  type FromRoom,
  type GameEvent,
  type Player,
  type Refusal,
  type RoomChoice,
  type RoomInfo,
  type ToRoom,
} from './protocol';

const server = import.meta.env.VITE_ROOM_SERVER || 'https://city-server.vov-che.workers.dev';
const map = tiles.content.slice(0, 32);
const WAIT_MS = 5000;
const RETRY_MS = 2000;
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
export async function createRoom(choice: Omit<RoomChoice, 'mode' | 'map'>): Promise<RoomInfo> {
  const response = await fetch(server + '/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ ...choice, mode: 'peace', map }),
    signal: AbortSignal.timeout(WAIT_MS),
  });
  if (!response.ok) throw Error(unavailable);
  return response.json();
}

interface Ticket {
  slug: string;
  nick: string;
  key?: string;
  code?: string;
  resume?: string;
}
export class RoomLink {
  players = new Map<number, Player>();
  room!: RoomInfo;
  you = -1;
  status = '';
  interval = 100;
  offset = 0;
  change = () => {};
  motion = (_id: number, _motion: Motion) => {};
  private socket?: WebSocket;
  private stopped = false;
  private eventId = 0;
  constructor(private ticket: Ticket) {}
  static async resume(slug: string) {
    const ticket = JSON.parse(sessionStorage.getItem('city.room') || 'null') as Ticket | null;
    if (!ticket || ticket.slug !== slug) throw Error(unavailable);
    const link = new RoomLink(ticket);
    await link.connect();
    return link;
  }
  private send(message: ToRoom) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }
  event(e: GameEvent) {
    this.send({ t: 'event', id: ++this.eventId, e });
  }
  move(m: Motion) {
    if (this.socket?.readyState !== WebSocket.OPEN || this.socket.bufferedAmount > 1024) return;
    const bytes = encodeMotion(m);
    const frame = new Uint8Array(bytes.length + 1);
    frame[0] = 255;
    frame.set(bytes, 1);
    this.socket.send(frame);
  }
  close(leave = true) {
    this.stopped = true;
    if (leave) this.send({ t: 'bye' });
    this.socket?.close();
  }
  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const { slug, ...credentials } = this.ticket;
      const socket = (this.socket = new WebSocket(server.replace(/^http/, 'ws') + '/ws/' + slug));
      socket.binaryType = 'arraybuffer';
      const timeout = setTimeout(() => {
        socket.close();
        reject(Error(unavailable));
      }, WAIT_MS);
      let joined = false;
      socket.onopen = () =>
        this.send({ t: 'hello', v: PROTOCOL_VERSION, map, look: {}, ...credentials });
      socket.onmessage = ({ data }) => {
        if (this.stopped || socket !== this.socket) return;
        if (data instanceof ArrayBuffer) {
          const bytes = new Uint8Array(data);
          const m = decodeMotion(bytes.subarray(1));
          if (m) this.motion(bytes[0]!, m);
          return;
        }
        const msg: FromRoom = JSON.parse(data);
        switch (msg.t) {
          case 'welcome':
            clearTimeout(timeout);
            this.you = msg.you;
            this.room = msg.room;
            this.ticket = { slug, nick: this.ticket.nick, resume: msg.resume, key: msg.room.key };
            this.offset = msg.now - performance.now();
            this.interval = 1000 / msg.relayHz;
            this.players = new Map(msg.players.map(p => [p.id, p]));
            try {
              sessionStorage.setItem('city.room', JSON.stringify(this.ticket));
            } catch {
              this.close();
              reject(Error('Дозволь збереження даних у браузері.'));
              return;
            }
            joined = true;
            this.status = '';
            resolve();
            break;
          case 'refused':
            this.stopped = true;
            this.status = errors[msg.why];
            reject(Error(this.status));
            break;
          case 'player':
            this.players.set(msg.player.id, msg.player);
            break;
          case 'left':
            this.players.delete(msg.id);
            break;
          case 'code':
            this.room.code = msg.code;
            break;
          case 'event': {
            const p = this.players.get(msg.by);
            if (!p) return;
            const e = msg.e;
            if (e.k === 'look') p.look = e.look;
            if (e.k === 'away') p.away = e.on;
            if (e.k === 'drive') p.car = e.car;
            if (e.k === 'park') p.car = null;
            break;
          }
          default:
            return;
        }
        this.change();
      };
      socket.onclose = ({ code }) => {
        clearTimeout(timeout);
        if (!joined) reject(Error(unavailable));
        if (this.stopped || socket !== this.socket || !this.room) return;
        this.stopped = code >= 4000;
        this.status = this.stopped ? 'З’єднання закрито.' : 'Відновлюємо зв’язок…';
        this.change();
        if (!this.stopped)
          setTimeout(() => {
            if (!this.stopped) void this.connect().catch(() => {});
          }, RETRY_MS);
      };
    });
  }
}
