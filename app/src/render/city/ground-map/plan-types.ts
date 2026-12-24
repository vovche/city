// What the planner finds: plots of private houses, and patches of ground to paint.
import type { Channel } from './cover-kinds';

/** Corners x, z of the four, foot and top of the walls: a row of `buildings` in drive.json. */
export type HouseRow = readonly number[];
/** Kind and axis of a road: a row of `roads` in drive.json. */
export type RoadRow = readonly [kind: string, axis: readonly (readonly [number, number])[]];

/** A box with round corners on the ground, or a polygon. */
export interface Patch {
  x: number;
  z: number;
  /** Unit vector of the first side; the second one points to (-uz, ux). */
  ux: number;
  uz: number;
  /** Half sizes along both sides, m; of the surrounding box when it has `points`. */
  halfU: number;
  halfV: number;
  /** Radius of the corners, m. */
  round: number;
  /** World x, z, x, z ... of a polygon, relative to nothing. */
  points?: readonly number[];
  channel: Channel;
  /** 1 = nothing else grows here, 0.5 = worn in patches. */
  weight: number;
  /** Kind inside its channel, see cover-kinds.ts. */
  kind: number;
  /** Beds: the rows run along the second side instead of the first. */
  turned: boolean;
  /** 0-255, the same number for things that belong together. */
  seed: number;
}

/** A place where the yard has something to stand; the lane that draws things decides what. */
export type SpotKind =
  | 'shed'
  | 'greenhouse'
  | 'woodpile'
  | 'well'
  | 'kennel'
  | 'table'
  | 'compost'
  | 'fruit_tree'
  | 'swing'
  | 'slide'
  | 'sandbox'
  | 'climbing_arch'
  | 'bench'
  | 'carpet_frame'
  | 'drying_rack';
export interface Spot {
  kind: SpotKind;
  x: number;
  z: number;
  /** Turn around the vertical axis: its front looks to (-sin yaw, -cos yaw). */
  yaw: number;
  seed: number;
}

/**
 * The yard of one private house, in a frame of its own: s along the street, b away from it, both
 * counted from the middle of the house.
 */
export interface Plot {
  /** Row in `buildings`, or rows of the town + row in `regionBuildings`. */
  house: number;
  x: number;
  z: number;
  ux: number;
  uz: number;
  vx: number;
  vz: number;
  /** Borders: left and right along the street, front (fence) and back (end of the garden). */
  left: number;
  right: number;
  front: number;
  back: number;
  /** Half size of the house along s and b. */
  halfS: number;
  halfB: number;
  /** Edge of the asphalt, along b. */
  road: number;
  /** A neighbour stands beyond this border. */
  sharedLeft: boolean;
  sharedRight: boolean;
  /** Middle of the gate in the fence, along s. */
  gate: number;
  /** Middle of the drive beside the house, along s; null where no car fits. */
  drive: number | null;
  /** 0 earth, 1 gravel, 2 slabs, 3 concrete. */
  driveKind: number;
  seed: number;
}

/** What one cell of the plan holds. */
export interface YardPlan {
  plots: Plot[];
  /** Schools, markets, ...: painted before all patches. Neighbour cells share the same objects. */
  areas: Patch[];
  patches: Patch[];
  spots: Spot[];
}

/** An area of the map with a use: `grounds.json`. */
export interface Ground {
  kind: string;
  points: readonly number[];
}
