// The rows of the cars of one frame. Every draw call wants its cars in one run, so the texture has
// a section for each of them; all sections are filled in one walk over the cars.
import type { StockLevel } from './car-stock';
import type { CarDoor } from '../../traffic/car-doors';
import { DENT_OFFSET, LOOK_OFFSET } from '../../traffic/car-instances';
import { CAR_TEXEL, MODEL_ROWS, ROW_FLOATS } from './car-format';

/** Rows of each section. `solid`: most cars; `open`: models with an inside; `fading`: between two
 * levels; `doors`: cars with an open door, twice each; `marks`: the ground around cars; `shadows`: what stands in the sun map. */
const SECTION_ROWS = {
  solid: 256,
  open: 32,
  riding: 1, // The local passenger needs both sides of their shell.
  fading: 96,
  doors: 8,
  marks: 128,
  shadows: 256,
} as const;
export type SectionName = keyof typeof SECTION_ROWS;
export const ROW_COUNT = Object.values(SECTION_ROWS).reduce<number>((a, b) => a + b, MODEL_ROWS);

export interface Section {
  readonly first: number;
  readonly capacity: number;
  /** Rows in use, and what each of them draws. */
  used: number;
  readonly counts: Int32Array;
  readonly offsets: Int32Array;
  /** Windows of the `open` section, drawn last. */
  readonly glassCounts: Int32Array;
  readonly glassOffsets: Int32Array;
}

export interface CarRows {
  readonly data: Float32Array;
  readonly sections: Readonly<Record<SectionName, Section>>;
}

export function createCarRows(): CarRows {
  let first = MODEL_ROWS;
  const sections = Object.fromEntries(
    Object.entries(SECTION_ROWS).map(([name, capacity]) => {
      const section: Section = {
        first,
        capacity,
        used: 0,
        counts: new Int32Array(capacity),
        offsets: new Int32Array(capacity),
        glassCounts: new Int32Array(capacity),
        glassOffsets: new Int32Array(capacity),
      };
      first += capacity;
      return [name, section];
    }),
  ) as Record<SectionName, Section>;
  return { data: new Float32Array(ROW_COUNT * ROW_FLOATS), sections };
}

/** What the drawer adds to the numbers of a car. */
export interface RowExtra {
  /** Meaning by section: share of a cross-fade, strength of the box shadow. */
  note: number;
  model: number;
  driver: boolean;
  /** The rider needs to see through panes painted into the atlas, as well as mesh panes. */
  clearsAtlas?: boolean;
  /** Factors of the axes, for silhouettes of a standard size. */
  sx: number;
  sy: number;
  sz: number;
  /** The door and its angle as CAR_TEXEL.who tells it; absent = shut. */
  door?: CarDoor | null;
  swing?: number;
  seatTravel?: number;
  flatTyres?: number;
  /** With doors closed the spare hinge coordinates carry the gauges. */
  speedKmh?: number;
  dial?: number;
}

/**
 * Copies a car (CAR_FLOATS numbers from `at`) into the next row of a section, its place counted
 * from `eye`. Returns the index in the section, or −1 when it is full.
 */
export function pushRow(
  { data }: CarRows,
  section: Section,
  from: ArrayLike<number>,
  at: number,
  lean: ArrayLike<number> | null,
  eye: ArrayLike<number>,
  extra: RowExtra,
): number {
  if (section.used >= section.capacity) return -1;
  const index = section.used++;
  const o = (section.first + index) * ROW_FLOATS;
  const { sx, sy, sz } = extra;
  for (let k = 0; k < 3; k++) {
    data[o + k] = from[at + k]! * sx;
    data[o + 4 + k] = from[at + 4 + k]! * sy;
    data[o + 8 + k] = from[at + 8 + k]! * sz;
    data[o + k * 4 + 3] = from[at + 12 + k]! - eye[k]!;
    data[o + CAR_TEXEL.lean * 4 + k] = lean ? lean[k]! : 0;
  }
  for (let k = 0; k < 4; k++) {
    data[o + CAR_TEXEL.look * 4 + k] = from[at + LOOK_OFFSET + k]!;
    data[o + CAR_TEXEL.dent * 4 + k] = from[at + DENT_OFFSET + k]!;
  }
  // The blow is told in metres of the car, not of its silhouette.
  data[o + CAR_TEXEL.dent * 4] = data[o + CAR_TEXEL.dent * 4]! / sx;
  data[o + CAR_TEXEL.dent * 4 + 1] = data[o + CAR_TEXEL.dent * 4 + 1]! / sz;
  data[o + CAR_TEXEL.lean * 4 + 3] = extra.note;
  const who = o + CAR_TEXEL.who * 4;
  data[who] = from[at + DENT_OFFSET + 3]!;
  data[who + 1] = Number(extra.driver) + (extra.clearsAtlas ? 2 : 0);
  // The integer is the model row. Its four fractional bits are exactly
  // representable even on the last row, with no extra fetch for other cars.
  data[who + 2] = extra.model + (extra.flatTyres ?? 0) / 16;
  const { door } = extra;
  data[who + 3] = door ? (extra.swing ?? 0) : 0;
  const edges = o + CAR_TEXEL.door * 4;
  data[edges] = door?.hinge ?? extra.speedKmh ?? 0;
  data[edges + 1] = door?.end ?? extra.dial ?? 0;
  // Sills are above ground. A negative sill flags the right rear door
  // without adding a texel or changing the open/closed draw sign.
  data[edges + 2] = door?.rearRight ? -door.sill : (door?.sill ?? 0);
  // Encode the hinge axis with the rake so the instance row stays the same size.
  data[edges + 3] =
    door?.cabin === 'front'
      ? -2 - door.rake
      : door?.cabin === 'wing'
        ? -1 - door.rake
        : (door?.rake ?? extra.seatTravel ?? 0);
  return index;
}

/** Keep glass at the end and skip the leading cabin triangles behind opaque glass.
 * On the three atlas bodies both passes read the shell, never the cockpit twice. */
export function indexLevel(
  section: Section,
  i: number,
  level: StockLevel,
  glazed: boolean,
  atlas: boolean,
): number {
  const cabin = level.cabin ?? 0;
  const skip = glazed ? 0 : cabin;
  section.counts[i] = glazed && !atlas ? level.solid : level.count - skip;
  section.offsets[i] = level.offset + skip * Uint32Array.BYTES_PER_ELEMENT;
  const first = atlas ? cabin : level.solid;
  section.glassCounts[i] = glazed ? level.count - first : 0;
  section.glassOffsets[i] = level.offset + first * Uint32Array.BYTES_PER_ELEMENT;
  return (section.counts[i]! + section.glassCounts[i]!) / 3;
}
