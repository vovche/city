import type { Motion } from '../net/motion';

const DELAY_MS = 200;
const COAST_MS = 250;
const TELEPORT_M = 25;
export const STALE_MS = 10000;
export interface Sample {
  at: number;
  m: Motion;
}

export function sample(queue: Sample[], now: number): Motion {
  const target = now - DELAY_MS;
  while (queue.length > 1 && queue[1]!.at <= target) queue.shift();
  const { at, m } = queue[0]!;
  const next = queue[1];
  if (!next) {
    const dt = Math.max(0, Math.min(COAST_MS, target - at)) / 1000;
    return { ...m, x: m.x + dt * m.vx, y: m.y + dt * m.vy, z: m.z + dt * m.vz };
  }
  const b = next.m;
  if (m.mode !== b.mode || Math.hypot(m.x - b.x, m.z - b.z) > TELEPORT_M) return m;
  const t = target <= at ? 0 : (target - at) / (next.at - at);
  const turn = b.yaw - m.yaw;
  return {
    ...m,
    x: m.x + t * (b.x - m.x),
    y: m.y + t * (b.y - m.y),
    z: m.z + t * (b.z - m.z),
    yaw: m.yaw + t * Math.atan2(Math.sin(turn), Math.cos(turn)),
  };
}
