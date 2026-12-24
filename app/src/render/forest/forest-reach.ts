// How far the forest is drawn with which models, by quality.
import type { Quality } from '../quality-levels';
import type { FarReach } from './far-choice';
import type { TreeReach } from './tree-choice';

export interface ForestLook {
  solid: TreeReach;
  far: FarReach;
  /** Pixels of a tree in its far picture. */
  tile: readonly [number, number];
  /** Triangles in the near sun map before trees far from its middle get the plain model. */
  shadowTriangles: number;
}

export const FOREST_LOOKS: Readonly<Record<Quality, ForestLook>> = {
  low: {
    solid: { near: 0, middle: 42, low: 90, mostNear: 0, mostMiddle: 40, mostLow: 400 },
    far: { thin: 450, end: 1600 },
    tile: [32, 48],
    shadowTriangles: 0,
  },
  medium: {
    solid: { near: 26, middle: 75, low: 150, mostNear: 7, mostMiddle: 60, mostLow: 700 },
    far: { thin: 900, end: 2400 },
    tile: [56, 80],
    shadowTriangles: 260_000,
  },
  high: {
    solid: { near: 42, middle: 120, low: 230, mostNear: 18, mostMiddle: 140, mostLow: 1400 },
    far: { thin: 1500, end: 4200 },
    tile: [56, 80],
    shadowTriangles: 500_000,
  },
};
