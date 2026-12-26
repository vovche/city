import type { AppParams } from '../app/params';
import type { Session } from '../app/session';
import { findSafeLandingSpot } from '../drive/city-places';
import { RoomLink } from '../net/room-link';
import { roomPanel } from '../ui/friends/panel';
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
  const panel = roomPanel(link);
  const leave = document.createElement('button');
  leave.className = 'city-button';
  leave.textContent = 'Вийти з кімнати';
  leave.onclick = () => {
    link.close();
    sessionStorage.removeItem('city.room');
    location.replace('/');
  };
  panel.append(leave);
  return {
    panel,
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
    async start(s: Session) {
      this.frame = await world(s, link);
    },
    close: () => link.close(false),
  };
}
