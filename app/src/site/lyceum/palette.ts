// The colours of the walls: calm pastels, a darker band below.
import type { Rgb } from '../indoor/builder';
import { ROOMS, type Theme } from './plan';
import type { Zone } from './light';

export const WHITE_PAINT = { color: [1, 0.99, 0.96] as const };
export const TRIM = { color: [0.93, 0.86, 0.66] as const };

const THEMES: Record<Theme, Rgb> = {
  math: [0.82, 0.9, 1],
  ukrainian: [1, 0.93, 0.74],
  literature: [0.98, 0.86, 0.82],
  history: [0.95, 0.87, 0.73],
  music: [0.92, 0.84, 0.98],
  geography: [0.8, 0.94, 0.93],
  english: [1, 0.86, 0.86],
  biology: [0.84, 0.95, 0.77],
  physics: [0.84, 0.87, 0.97],
  chemistry: [0.93, 0.95, 0.84],
  informatics: [0.8, 0.93, 0.98],
  art: [1, 0.9, 0.82],
  primary: [1, 0.95, 0.68],
  other: [0.97, 0.94, 0.85],
};

const BY_ZONE = new Map(ROOMS.map(room => [`r${room.id}`, THEMES[room.theme]]));

export const wallColor = (zone: Zone): Rgb => BY_ZONE.get(zone) ?? [0.98, 0.95, 0.84];
export const DADO = (c: Rgb): Rgb => [c[0] * 0.66, c[1] * 0.8, c[2] * 0.72];
