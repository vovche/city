// Okhtyrka race track definitions and checkpoint sampling along bus route polylines.
// Pure: no Babylon imports.
import { NETWORK } from '../bus/network';
import { createPath, type Path } from '../bus/path';

export interface Checkpoint {
  x: number;
  z: number;
  yaw: number;
  s: number;
}

export interface RaceTrack {
  id: number;
  name: string;
  routeId: string;
  sStart: number;
  sEnd: number;
  checkpoints: number;
  radiusM: number;
}

export const RACE_TRACKS: readonly RaceTrack[] = [
  {
    id: 0,
    name: 'Спринт: Центр → Вокзал',
    routeId: 'r1',
    sStart: 1007.6,
    sEnd: 3212.2,
    checkpoints: 8,
    radiusM: 14,
  },
  {
    id: 1,
    name: 'Міське кільце',
    routeId: 'r1',
    sStart: 0,
    sEnd: 6613.4,
    checkpoints: 12,
    radiusM: 14,
  },
  {
    id: 2,
    name: 'Траса на Чернеччину',
    routeId: 'r102',
    sStart: 26.0,
    sEnd: 7561.8,
    checkpoints: 12,
    radiusM: 16,
  },
  {
    id: 3,
    name: 'Траса на Буймерівку',
    routeId: 'r103',
    sStart: 39.0,
    sEnd: 7251.9,
    checkpoints: 12,
    radiusM: 16,
  },
];

const pathCache = new Map<string, Path>();

function routePath(routeId: string): Path {
  const cached = pathCache.get(routeId);
  if (cached) return cached;
  const route = NETWORK.routes.find(r => r.id === routeId);
  if (!route) throw new Error(`Unknown race route: ${routeId}`);
  const path = createPath(route.points);
  pathCache.set(routeId, path);
  return path;
}

export function defaultTrackIndex(seed: number): number {
  return Math.abs(Math.trunc(seed)) % RACE_TRACKS.length;
}

export function buildTrackCheckpoints(track: RaceTrack): {
  points: Checkpoint[];
  lengthM: number;
} {
  const path = routePath(track.routeId);
  const start = Math.max(0, Math.min(path.length, track.sStart));
  const end = Math.max(start, Math.min(path.length, track.sEnd));
  const lengthM = end - start;
  const count = Math.max(0, Math.trunc(track.checkpoints));
  const points: Checkpoint[] = [];

  for (let i = 0; i < count; i++) {
    const s = count === 1 ? start : start + (lengthM * i) / (count - 1);
    const pose = path.pose(s);
    points.push({ x: pose.x, z: pose.z, yaw: pose.yaw, s });
  }

  return { points, lengthM };
}
