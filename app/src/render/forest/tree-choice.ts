// Chooses which trees around the eye are drawn, and with which of their models. Pure.
import { sameCoordinates } from '../city/page-cull';
import { forRunsInBox, SHADE_STEP_M, turnOf, WIDTHS, LOOK_DRY, LOOK_WIDTH } from './plants';
import type { Plants } from './plants';
import { modelOf, type TreeLibrary } from './tree-library';

export const LEVELS = 3;
/** Most trees in one list: trees beyond are left out, farthest first. */
export const MOST_INSTANCES = 1536;
/** Numbers per tree: three texels. */
export const INSTANCE_FLOATS = 12;
/** The list of candidates is made anew after this way, m. */
const STALE_M = 4;
const MOST_CANDIDATES = 12288;
export const MOST_PICTURES = 2048;
/** Number of the level after the models: the picture of the far trees. */
export const PICTURE = LEVELS;
/**
 * Pictures up to this share of the last reach come from the list, where they can fade against the
 * models; the static forest begins here with the same pictures, so nobody sees the change.
 */
export const PICTURES_TO = 1.3;
/** One model gives way to the next within this time, s. */
const CHANGE_S = 0.4;
/** A tree keeps its model until it is this share beyond the border. */
const SLACK = 0.05;
/** After a jump over this distance every tree takes its model at once, m. */
const JUMP_M = 40;
const UNKNOWN = 255;
const DONE = 255;
/** A tree this tall changes its level at the reach as written; a bush sooner, a giant later. */
export const NORMAL_HEIGHT_M = 12;

/** Ends of the levels for a tree of normal height, m, and the most trees the first one takes. */
export interface TreeReach {
  near: number;
  middle: number;
  low: number;
  mostNear: number;
  mostMiddle: number;
  /** Solid trees around the eye at most; in a dense wood the pictures begin sooner. */
  mostLow: number;
}

/** What a list of trees looks like to the GPU. */
export interface TreeList {
  /** Bumped on every rewrite, including shadow and falling-tree lists. */
  revision: number;
  /** Instances sorted by group. */
  readonly instances: Float32Array;
  count: number;
  /** Groups in use: number of the level (model * LEVELS + level), first instance, instances. */
  readonly groups: Int32Array;
  groupCount: number;
  /** Plants that are drawn as pictures: plant, fade. */
  readonly pictures: Float32Array;
  pictureCount: number;
}

export interface TreeEye {
  readonly eye: ArrayLike<number>;
  readonly planes: ArrayLike<number>;
}

export interface TreeChoice {
  readonly list: TreeList;
  /** Reaches after the limits on the number of trees. */
  readonly ends: Float32Array;
  /** `seconds` since the last call. */
  choose(view: TreeEye, seconds: number): void;
  /** All trees in the box of a shadow map, with one level each. */
  chooseAll(view: TreeEye, x: number, z: number, reach: number, limit: number): void;
  /** One plant with its best model, sunk into the ground by a share of its height. */
  chooseOne(eye: ArrayLike<number>, plant: number, sunk: number): void;
  /** Takes a plant out of all lists or puts it back. */
  setHidden(plant: number, on: boolean): void;
}

/** Heights between which the size of a tree moves its borders, m. */
export const HEIGHT_RANGE_M = [3, 20] as const;
/** Distances count as if every tree were of normal height. */
export const heightFactor = (height: number): number =>
  Math.sqrt(NORMAL_HEIGHT_M / Math.min(Math.max(height, HEIGHT_RANGE_M[0]), HEIGHT_RANGE_M[1]));

const BINS = 64;

export function createTreeChoice(
  plants: Plants,
  library: TreeLibrary,
  reach: TreeReach,
): TreeChoice {
  const groups = library.models.length * LEVELS;
  const list: TreeList = {
    revision: 0,
    instances: new Float32Array(MOST_INSTANCES * INSTANCE_FLOATS),
    count: 0,
    groups: new Int32Array(groups * 3),
    groupCount: 0,
    pictures: new Float32Array(MOST_PICTURES * 2),
    pictureCount: 0,
  };
  const levelOf = new Uint8Array(plants.count).fill(UNKNOWN);
  const before = new Uint8Array(plants.count);
  const progress = new Uint8Array(plants.count);
  const ends = Float32Array.of(reach.near, reach.middle, reach.low);
  const order = new Float64Array(MOST_CANDIDATES);
  const candidates = new Uint32Array(MOST_CANDIDATES);
  const far = new Float32Array(MOST_CANDIDATES);
  const bins = new Int32Array(BINS);
  const chosen = new Uint32Array(MOST_INSTANCES);
  const chosenGroup = new Uint16Array(MOST_INSTANCES);
  const chosenFade = new Float32Array(MOST_INSTANCES);
  const starts = new Int32Array(groups + 1);
  const hidden = new Set<number>();
  let candidateCount = 0;
  let madeAtX = Infinity;
  let madeAtZ = Infinity;
  let madeReach = 0;
  let oldEye = new Float64Array(3);
  let oldPlanes = new Float64Array(16);
  const oldReach = { ...reach };
  let settled = false;

  function collect(x: number, z: number, radius: number): void {
    let count = 0;
    forRunsInBox(plants, x - radius, z - radius, x + radius, z + radius, (from, to) => {
      for (let i = from; i < to && count < MOST_CANDIDATES; i++) {
        const dx = plants.x[i]! - x;
        const dz = plants.z[i]! - z;
        const d2 = dx * dx + dz * dz;
        // The distance in centimetres and the plant in one number, which sorts without a function.
        if (d2 < radius * radius && !hidden.has(i))
          order[count++] = Math.round(Math.sqrt(d2) * 100) * 2 ** 24 + i;
      }
    });
    order.subarray(0, count).sort();
    for (let c = 0; c < count; c++) candidates[c] = order[c]! % 2 ** 24;
    candidateCount = count;
  }

  /** Reach within which at most `most` trees stand; it moves smoothly with the eye. */
  function reachFor(most: number, wanted: number): number {
    bins.fill(0);
    for (let c = 0; c < candidateCount; c++) {
      const bin = (far[c]! / wanted) * BINS;
      if (bin < BINS) bins[bin | 0]!++;
    }
    let sum = 0;
    for (let b = 0; b < BINS; b++) {
      const next = sum + bins[b]!;
      if (next > most) return (wanted * (b + (most - sum) / bins[b]!)) / BINS;
      sum = next;
    }
    return wanted;
  }

  function isSeen(planes: ArrayLike<number>, i: number, half: number, wide: number): boolean {
    const x = plants.x[i]!;
    const y = plants.y[i]! + half;
    const z = plants.z[i]!;
    const r = Math.max(half, wide) * 1.25;
    for (let p = 0; p < 16; p += 4) {
      const a = planes[p]!,
        b = planes[p + 1]!,
        c = planes[p + 2]!;
      const away = a * x + b * y + c * z + planes[p + 3]!;
      if (away < 0 && away * away > r * r * (a * a + b * b + c * c)) return false;
    }
    return true;
  }

  function add(i: number, model: number, level: number, fade: number): void {
    if (level === PICTURE) {
      if (list.pictureCount === MOST_PICTURES) return;
      list.pictures[list.pictureCount * 2] = i;
      list.pictures[list.pictureCount++ * 2 + 1] = fade;
      return;
    }
    if (list.count === MOST_INSTANCES) return;
    chosen[list.count] = i;
    chosenGroup[list.count] = model * LEVELS + level;
    chosenFade[list.count++] = fade;
  }

  /** Sorts the chosen trees by group, nearest first inside each, and writes their numbers. */
  function write(eye: ArrayLike<number>): void {
    list.revision++;
    starts.fill(0);
    for (let c = 0; c < list.count; c++) starts[chosenGroup[c]! + 1]!++;
    list.groupCount = 0;
    for (let g = 0; g < groups; g++) {
      const count = starts[g + 1]!;
      starts[g + 1]! += starts[g]!;
      if (!count) continue;
      list.groups[list.groupCount * 3] = g;
      list.groups[list.groupCount * 3 + 1] = starts[g]!;
      list.groups[list.groupCount++ * 3 + 2] = count;
    }
    const { instances } = list;
    for (let c = 0; c < list.count; c++) {
      const i = chosen[c]!;
      const group = chosenGroup[c]!;
      const at = starts[group]!++ * INSTANCE_FLOATS;
      const model = library.models[(group / LEVELS) | 0]!;
      const tall = plants.height[i]! / model.height;
      const look = plants.look[i]!;
      instances[at] = plants.x[i]! - eye[0]!;
      instances[at + 1] = plants.y[i]! - eye[1]!;
      instances[at + 2] = plants.z[i]! - eye[2]!;
      instances[at + 3] = tall;
      instances[at + 4] = turnOf(plants, i);
      instances[at + 5] = tall * (model.pruned ? 1 : WIDTHS[look & LOOK_WIDTH]!);
      instances[at + 6] = chosenFade[c]!;
      instances[at + 7] = plants.seed[i]! / 255;
      instances[at + 8] = plants.shade[i]! * SHADE_STEP_M;
      instances[at + 9] = plants.open[i]! / 255;
      instances[at + 10] = look & LOOK_DRY ? 1 : 0;
    }
  }

  /** Level of a tree at a distance; `known` holds on a little beyond its borders. */
  function levelAt(away: number, known: number): number {
    let level = 0;
    while (level < LEVELS && away >= ends[level]!) level++;
    if (known === UNKNOWN || level === known || Math.abs(level - known) > 1) return level;
    const border = ends[Math.min(level, known)]!;
    return Math.abs(away - border) < border * SLACK ? known : level;
  }

  return {
    list,
    ends,
    choose({ eye, planes }, seconds) {
      if (
        settled &&
        sameCoordinates(oldEye, eye) &&
        sameCoordinates(oldPlanes, planes) &&
        oldReach.near === reach.near &&
        oldReach.middle === reach.middle &&
        oldReach.low === reach.low &&
        oldReach.mostNear === reach.mostNear &&
        oldReach.mostMiddle === reach.mostMiddle &&
        oldReach.mostLow === reach.mostLow
      )
        return;
      settled = true;
      const ex = eye[0]!,
        ey = eye[1]!,
        ez = eye[2]!;
      const radius = (reach.low * PICTURES_TO) / heightFactor(HEIGHT_RANGE_M[1]);
      const moved = Math.hypot(ex - madeAtX, ez - madeAtZ);
      if (moved > STALE_M || madeReach !== radius) {
        if (moved > JUMP_M && moved < Infinity) levelOf.fill(UNKNOWN);
        madeAtX = ex;
        madeAtZ = ez;
        madeReach = radius;
        collect(ex, ez, radius + STALE_M);
      }
      for (let c = 0; c < candidateCount; c++) {
        const i = candidates[c]!;
        const height = plants.height[i]!;
        const dx = plants.x[i]! - ex;
        const dy = plants.y[i]! + height * 0.5 - ey;
        const dz = plants.z[i]! - ez;
        far[c] = Math.sqrt(dx * dx + dy * dy + dz * dz) * heightFactor(height);
      }
      ends[2] = reachFor(reach.mostLow, reach.low);
      ends[1] = Math.min(reachFor(reach.mostMiddle, reach.middle), ends[2]!);
      ends[0] = Math.min(reachFor(reach.mostNear, reach.near), ends[1]! * 0.8);
      list.count = list.pictureCount = 0;
      const step = Math.min(Math.ceil((seconds / CHANGE_S) * DONE), DONE);
      for (let c = 0; c < candidateCount; c++) {
        const i = candidates[c]!;
        const away = far[c]!;
        if (away >= ends[LEVELS - 1]! * PICTURES_TO) continue;
        const known = levelOf[i]!;
        const level = levelAt(away, known);
        if (known === UNKNOWN) progress[i] = DONE;
        else if (progress[i]! < DONE) {
          progress[i] = Math.min(progress[i]! + step, DONE);
          // A second change can be pending even on the last frame of a fade.
          if (progress[i] !== DONE || level !== known) settled = false;
        } else if (level !== known) {
          before[i] = known;
          progress[i] = 0;
          settled = false;
        }
        // A change that runs is finished before the next one begins.
        if (known === UNKNOWN || (level !== known && progress[i] === 0)) levelOf[i] = level;
        const model = modelOf(library, plants.species[i]!, plants.seed[i]!, plants.look[i]!);
        const { reach: wide, height: tall } = library.models[model]!;
        const height = plants.height[i]!;
        if (!isSeen(planes, i, height / 2, (wide * height * 1.25) / tall)) continue;
        const share = Math.max(progress[i]! / DONE, 0.01);
        add(i, model, levelOf[i]!, share);
        if (share < 1) add(i, model, before[i]!, -share);
      }
      write(eye);
      if (settled) {
        if (oldEye.length !== eye.length) oldEye = new Float64Array(eye.length);
        if (oldPlanes.length !== planes.length) oldPlanes = new Float64Array(planes.length);
        oldEye.set(eye);
        oldPlanes.set(planes);
        Object.assign(oldReach, reach);
      }
    },
    chooseAll({ eye, planes }, x, z, radius, limit) {
      settled = false;
      collect(x, z, radius);
      list.count = list.pictureCount = 0;
      let triangles = 0;
      for (let c = 0; c < candidateCount; c++) {
        const i = candidates[c]!;
        const model = modelOf(library, plants.species[i]!, plants.seed[i]!, plants.look[i]!);
        const { reach: wide, height: tall, levels } = library.models[model]!;
        const height = plants.height[i]!;
        if (!isSeen(planes, i, height / 2, (wide * height * 1.25) / tall)) continue;
        triangles += levels[1]!.count / 3;
        add(i, model, triangles < limit ? 1 : 2, 1);
      }
      write(eye);
      madeAtX = Infinity;
    },
    chooseOne(eye, plant, sunk) {
      settled = false;
      const model = modelOf(
        library,
        plants.species[plant]!,
        plants.seed[plant]!,
        plants.look[plant]!,
      );
      list.count = list.pictureCount = 0;
      add(plant, model, 0, 1);
      write(eye);
      list.instances[1]! -= sunk * plants.height[plant]! * 0.35;
    },
    setHidden(plant, on) {
      settled = false;
      if (on) hidden.add(plant);
      else hidden.delete(plant);
      madeAtX = Infinity;
    },
  };
}
