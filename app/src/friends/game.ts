import type { Driving } from '../app/driving';
import type { Spot } from '../net/protocol';
import type { FriendsCombat } from './combat';
import type { RoomRoadCar } from './road-cars';
import type { AppParams } from '../app/params';
import type { Session } from '../app/session';
import { AT_HOME, TOWN } from '../app/town';
import { setBusClock } from '../bus/network';
import { findSafeLandingSpot } from '../drive/city-places';
import { roomTime } from '../net/room-time';
import { RoomLink } from '../net/room-link';
import { roomPanel } from '../ui/friends/panel';
import { carModelForRoomStart, HERO_CAR_MODEL } from '../traffic/car-catalog';
import { resolveCar, type FriendsCars } from './cars';
import type { FriendsPassenger } from './passenger';
import { world } from './world';

const SPAWN_GAP_M = 6;
const FIND_FRIEND_MS = 500;

export async function enter(params: AppParams) {
  const link = await RoomLink.resume(location.hash.slice('#play='.length));
  const { time, weather, season } = link.room;
  Object.assign(params, { time, timeChoice: time, weather, season: season ?? 'summer' });
  if (link.players.size > 1 && !params.at) {
    await new Promise<void>(done => {
      const timer = setTimeout(done, FIND_FRIEND_MS);
      link.motion = (_, m) => {
        if (
          (m.mode !== 'foot' && m.mode !== 'car') ||
          Math.max(Math.abs(m.x), Math.abs(m.z)) > 20000
        )
          return;
        clearTimeout(timer);
        const gap = m.mode === 'car' ? SPAWN_GAP_M : SPAWN_GAP_M / 2;
        params.at = { x: m.x + gap * Math.sin(m.yaw), z: m.z + gap * Math.cos(m.yaw), yaw: m.yaw };
        params.startInCar = m.mode === 'car';
        done();
      };
    });
    link.motion = () => {};
  }
  const panel = roomPanel(link, TOWN);
  const leave = document.createElement('button');
  leave.className = 'city-button';
  leave.textContent = 'Вийти з кімнати';
  /** Frees the place in the room at once; the page is left right after. */
  const quit = (): void => {
    setBusClock(null);
    link.close();
    sessionStorage.removeItem('city.room');
  };
  leave.onclick = () => {
    quit();
    location.replace('/');
  };
  let racePanel: HTMLElement | null = null;
  panel.append(leave);
  return {
    panel,
    quit,
    breaks: link.breaks,
    clock: roomTime(link),
    cars: null as FriendsCars | null,
    combat: null as FriendsCombat | null,
    following: () => false,
    roadCars: (): readonly RoomRoadCar[] => [],
    custodyCar: (_spot: Spot | null) => {},
    passenger: null as FriendsPassenger | null,
    starterCar(s: Session) {
      const active = link.players.get(link.you)?.car;
      const existing = active && active.model !== HERO_CAR_MODEL && resolveCar(s, active);
      if (existing) return existing;
      const spec = carModelForRoomStart(s.carLibrary?.specs ?? [], link.room.seed, link.you);
      return spec ? { kind: spec.kind, model: spec.id, paint: 0 } : null;
    },
    spawn(s: Session, start: { x: number; z: number; yaw: number }) {
      // When both leave the lobby at once, neither has sent a position yet.
      const gap = params.at ? 0 : SPAWN_GAP_M * link.you;
      return findSafeLandingSpot(
        start.x + gap * Math.sin(start.yaw),
        start.z + gap * Math.cos(start.yaw),
        s.collision,
        params.startInCar ? 2.5 : 0.6,
        start.yaw,
      );
    },
    frame: (_dt: number) => {},
    async start(s: Session, driving: Driving) {
      setBusClock(() => link.roomNow() / 1000);
      s.onDispose(() => setBusClock(null));
      const runtime = await world(s, link, driving);
      this.cars = runtime.cars;
      this.combat = runtime.combat;
      this.following = runtime.following;
      this.roadCars = runtime.roadCars;
      this.custodyCar = runtime.custodyCar;
      this.passenger = runtime.passenger;
      this.frame = runtime.frame;
      racePanel?.remove();
      racePanel = runtime.race.panel;
      // The tracks are streets of Okhtyrka.
      if (AT_HOME) panel.append(racePanel);
    },
    close: () => {
      setBusClock(null);
      link.close(false);
    },
  };
}
