// Chooses which things a view shows and how close a model of each it needs. Runs every frame: no
// allocations. Pure.
import { isBoxSeen, sameCoordinates, type CullView } from '../page-cull';
import { LEVEL_COUNT, type ThingModel } from './library-types';
import { halfSize, type ThingStore } from './thing-store';

/** One multi-draw: a run of `list` per model and level that is in view. */
export interface ThingRuns {
  /** Slots, the ones of a run next to each other. */
  readonly list: Uint32Array;
  /** Per run: number of indices, where they start in bytes, number of things, first in `list`. */
  readonly counts: Int32Array;
  readonly offsets: Int32Array;
  readonly instances: Int32Array;
  readonly firsts: Uint32Array;
  runs: number;
  things: number;
  triangles: number;
}

export interface SelectLimits {
  /** Distance over size at which the close model gives way to the far one. */
  near: number;
  /** Distance over size at which a thing is no longer drawn. */
  reach: number;
  /** Nothing is drawn beyond, m. */
  farthest: number;
}

const INDEX_BYTES = 2;

export function createThingRuns(models: readonly ThingModel[], capacity: number): ThingRuns {
  const runs = models.length * LEVEL_COUNT;
  return {
    list: new Uint32Array(capacity),
    counts: new Int32Array(runs),
    offsets: new Int32Array(runs),
    instances: new Int32Array(runs),
    firsts: new Uint32Array(runs),
    runs: 0,
    things: 0,
    triangles: 0,
  };
}

interface Selection extends SelectLimits {
  revision: number;
  eye: Float64Array;
  planes: Float64Array;
}

/** Returns whether the slot list or run starts need uploading. Use one output per texture pair. */
export type ThingSelector = (view: CullView, limits: SelectLimits, out: ThingRuns) => boolean;

export function createThingSelector(
  models: readonly ThingModel[],
  store: ThingStore,
  capacity: number,
): ThingSelector {
  const sizes = Float32Array.from(models, model => halfSize(model) * 2);
  const slots = new Uint32Array(capacity);
  const kinds = new Uint16Array(capacity);
  const amounts = new Int32Array(models.length * LEVEL_COUNT);
  const starts = new Int32Array(models.length * LEVEL_COUNT);
  const lengths = new Float64Array(4);
  const previous = new WeakMap<ThingRuns, Selection>();

  return (view, { near, reach, farthest }, out) => {
    const { eye, planes } = view;
    const saved = previous.get(out);
    if (
      saved &&
      saved.revision === store.revision &&
      saved.near === near &&
      saved.reach === reach &&
      saved.farthest === farthest &&
      sameCoordinates(saved.eye, eye) &&
      sameCoordinates(saved.planes, planes)
    )
      return false;
    if (!saved || saved.planes.length !== planes.length || saved.eye.length !== eye.length) {
      previous.set(out, {
        revision: store.revision,
        near,
        reach,
        farthest,
        eye: eye.slice(),
        planes: planes.slice(),
      });
    } else {
      saved.revision = store.revision;
      saved.near = near;
      saved.reach = reach;
      saved.farthest = farthest;
      saved.eye.set(eye);
      saved.planes.set(planes);
    }
    for (let p = 0; p < 16; p += 4) {
      const a = planes[p]!,
        b = planes[p + 1]!,
        c = planes[p + 2]!;
      lengths[p / 4] = Math.sqrt(a * a + b * b + c * c);
    }
    const x = eye[0]!;
    const y = eye[1]!;
    const z = eye[2]!;
    amounts.fill(0);
    let found = 0;
    for (const { box, slots: here } of store.cells.values()) {
      const dx = Math.max(box[0]! - x, 0, x - box[3]!);
      const dz = Math.max(box[2]! - z, 0, z - box[5]!);
      if (dx * dx + dz * dz > farthest * farthest || !isBoxSeen(box, 0, planes)) continue;
      for (let i = 0; i < here.length && found < capacity; i++) {
        const slot = here[i]!;
        const model = store.model[slot]!;
        if (model < 0) continue;
        const size = sizes[model]!;
        const px = store.place[slot * 3]!;
        const py = store.place[slot * 3 + 1]!;
        const pz = store.place[slot * 3 + 2]!;
        const squared = (px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2;
        if (squared > Math.min(farthest, size * reach) ** 2) continue;
        // The ball around it, against the four sides of the view.
        let outside = false;
        for (let p = 0; p < 16 && !outside; p += 4) {
          const a = planes[p]!;
          const b = planes[p + 1]!;
          const c = planes[p + 2]!;
          const away = a * px + b * (py + size / 4) + c * pz + planes[p + 3]!;
          outside = away < -size * lengths[p / 4]!;
        }
        if (outside) continue;
        const kind = model * LEVEL_COUNT + (squared > (size * near) ** 2 ? 1 : 0);
        slots[found] = slot;
        kinds[found++] = kind;
        amounts[kind] = amounts[kind]! + 1;
      }
    }
    // The camera can move without changing either texture. Counts and offsets still go
    // to the draw call, even when the list and the starts are unchanged.
    let update = !saved || found !== out.things;
    const lastRuns = out.runs;
    out.runs = 0;
    out.things = found;
    out.triangles = 0;
    let first = 0;
    for (let kind = 0; kind < amounts.length; kind++) {
      const amount = amounts[kind]!;
      starts[kind] = first;
      if (!amount) continue;
      const model = models[Math.floor(kind / LEVEL_COUNT)]!;
      const level = kind % LEVEL_COUNT;
      out.counts[out.runs] = model.count[level]!;
      out.offsets[out.runs] = model.first[level]! * INDEX_BYTES;
      out.instances[out.runs] = amount;
      if (out.firsts[out.runs] !== first) update = true;
      out.firsts[out.runs++] = first;
      out.triangles += (amount * model.count[level]!) / 3;
      first += amount;
    }
    for (let i = 0; i < found; i++) {
      const kind = kinds[i]!;
      const at = starts[kind]!;
      if (out.list[at] !== slots[i]) update = true;
      out.list[at] = slots[i]!;
      starts[kind] = at + 1;
    }
    return update || lastRuns !== out.runs;
  };
}
