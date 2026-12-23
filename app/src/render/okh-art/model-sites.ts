import { SITE_PREFIX } from './names';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Quality } from '../quality-levels';

export type ModelKind = 'house' | 'station';

const MARKER = new RegExp(
  String.raw`^(${SITE_PREFIX}(house|station)/(-?\d+)/(-?\d+)/(-?\d+)/(-?\d+))(?:\.\d+)?$`,
);
export function parseSite(name: string) {
  const match = MARKER.exec(name);
  if (!match) return null;
  const position = new Vector3(
    Number(match[3]) / 100,
    Number(match[4]) / 100,
    Number(match[5]) / 100,
  );
  const matrix = Matrix.RotationY(Number(match[6]) / 10000).setTranslation(position);
  return { key: match[1]!, kind: match[2] as ModelKind, position, matrix };
}

const RANGES_M = {
  low: [18, 42, 90],
  medium: [32, 72, 140],
  high: [50, 110, 220],
  film: [125, 260, 500],
} as const;
const EXIT_FACTOR = 1.1;

export function selectLod(
  kind: ModelKind,
  quality: Quality,
  distanceM: number,
  previous: number | null = null,
) {
  const scale = kind === 'station' ? 2 : 1;
  const index = RANGES_M[quality].findIndex(
    (limit, i) =>
      distanceM <= limit * scale * (previous !== null && previous <= i ? EXIT_FACTOR : 1),
  );
  return index < 0 ? null : index;
}
