// How each downloaded car becomes a game model: orientation, wheels, what its materials are and
// which parts of its textures are paint. Lengths in metres in game axes (nose at −z).
import type { AtlasSurface, PartClass } from '../../src/traffic/car-parts';
import type { Pixels } from './image';

export type Range = readonly [number, number];
export type Rgb = readonly [number, number, number];

/** Parts of the car: a material name, optionally only inside a box (`x` is the distance from the
 * middle). The first rule that fits wins; `drop` removes the triangle. */
export interface PartRule {
  material?: RegExp;
  x?: Range;
  y?: Range;
  z?: Range;
  /** Only triangles on which the picture is a mere line: undersides and wheel housings. */
  smeared?: boolean;
  /** `body`: painted sheet and trim as the picture says; `sheet`: painted all over. */
  part: PartClass | 'sheet' | 'drop';
  /** sRGB 0…1 of an untextured part. */
  colour?: Rgb;
}

export interface Wheel {
  /** Middle of the tyre from the car's centre line. */
  x: number;
  z: number;
  radius: number;
  width: number;
}

export type UvBox = readonly [left: number, top: number, right: number, bottom: number];
export type Zone = 'body' | 'sheet' | 'kept';

export interface TexelKind {
  surface: AtlasSurface;
  level?: number;
}

export interface TexturePart {
  image: number;
  /** Another image with the same layout, drawn from this one. */
  twin?: number;
  size: number;
  /** Real registration plates in the picture: painted over. */
  plates?: UvBox[];
  /** The image is stored upside down. */
  flip?: boolean;
  /** Draws the upright picture from nothing; no texel of the original is used then. */
  draw?: (picture: Pixels) => void;
  /** sRGB 0…255 → what the texel is; `level` replaces the colour of paint. */
  classify: (r: number, g: number, b: number, zone: Zone) => TexelKind;
}

export interface Recipe {
  turns: number;
  scale: number;
  front: Wheel;
  rear: Wheel;
  /** Materials that are not part of the car and must not move its centre. */
  ground?: RegExp;
  /** The paint of the original. */
  paint: Rgb;
  rules: PartRule[];
  textures?: TexturePart[];
  /** Height of the plate's middle at the front and at the back. */
  plates: { front: number; rear: number };
  /** Door gaps on models without them: polylines of [z, y]. */
  seams?: (readonly [number, number])[][];
}

const luma = (r: number, g: number, b: number): number => 0.3 * r + 0.59 * g + 0.11 * b;
/** Dirt and rust of the originals survive as a soft variation of the paint. */
const paintLevel = (value: number, base: number, strength: number): number =>
  Math.min(1, Math.max(0.55, 0.94 + (value / base - 1) * strength));
const LENS: Rgb = [0.86, 0.9, 0.92];
const RED: Rgb = [0.72, 0.05, 0.04];
const ORANGE: Rgb = [0.92, 0.42, 0.05];
export const BLACK: Rgb = [0.055, 0.057, 0.06];
export const CHROME: Rgb = [0.66, 0.68, 0.7];

/** Axles and pipes behind the wheels. */
const UNDERBODY: PartRule = {
  x: [0, 0.62],
  y: [0, 0.46],
  z: [-1.85, 1.7],
  part: 'trim',
  colour: BLACK,
};

/** Coloured sheet is paint, black and grey stay what they are. */
const colouredPaint =
  (base: number, strength: number, minSaturation: number): TexturePart['classify'] =>
  (r, g, b) => {
    const max = Math.max(r, g, b);
    const saturated = max > 34 && (max - Math.min(r, g, b)) / max > minSaturation;
    return saturated
      ? { surface: 'paint', level: paintLevel(luma(r, g, b), base, strength) }
      : { surface: 'plain' };
  };

export const RECIPES: Record<string, Recipe> = {
  vaz2107: {
    turns: 2,
    scale: 0.009946,
    front: { x: 0.71, z: -1.45, radius: 0.31, width: 0.21 },
    rear: { x: 0.71, z: 0.95, radius: 0.31, width: 0.21 },
    paint: [0.62, 0.12, 0.1],
    plates: { front: 0.38, rear: 0.66 },
    rules: [
      { material: /^(Interior|Bottom)$/, part: 'drop' },
      { material: /^Details_Transparent$/, z: [-3, 0], part: 'drop' },
      { material: /^Details_Transparent$/, part: 'rearLamp' },
      { material: /^Windows$/, part: 'glass', colour: BLACK },
      { material: /^Details$/, x: [0.3, 0.8], y: [0.55, 0.85], z: [-2.1, -1.9], part: 'frontLamp' },
      { material: /^Details$/, y: [0.55, 0.85], z: [-2.1, -1.9], part: 'chrome' },
      { y: [0.3, 0.56], z: [-2.1, -1.78], part: 'chrome' },
      { y: [0.3, 0.56], z: [1.86, 2.1], part: 'chrome' },
      { part: 'body' },
    ],
    textures: [
      { image: 12, size: 768, classify: colouredPaint(70, 0.22, 0.24) },
      {
        image: 8,
        twin: 11,
        size: 768,
        plates: [
          [0.005, 0.145, 0.075, 0.515],
          [0.55, 0, 0.622, 0.386],
        ],
        classify: () => ({ surface: 'plain' }),
      },
    ],
  },
  vaz2101: {
    turns: 0,
    scale: 0.43137,
    front: { x: 0.64, z: -1.435, radius: 0.285, width: 0.19 },
    rear: { x: 0.64, z: 1.035, radius: 0.285, width: 0.19 },
    paint: [0.86, 0.83, 0.7],
    plates: { front: 0.33, rear: 0.62 },
    rules: [
      { material: /^\.02[01]$/, part: 'drop' },
      { material: /^\.019$/, part: 'body' },
      { material: /^\.018$/, part: 'glass', colour: BLACK },
      { material: /^Lamp\.003$/, part: 'frontLamp', colour: LENS },
      { material: /^Lamp\.002$/, part: 'rearLamp', colour: RED },
      { material: /^\.012$/, part: 'rearLamp', colour: ORANGE },
      { material: /^\.014$/, part: 'trim', colour: BLACK },
      { part: 'chrome', colour: CHROME },
    ],
    seams: [
      [
        [-0.68, 0.8],
        [-0.68, 0.3],
        [0.5, 0.28],
        [0.74, 0.5],
        [0.78, 0.8],
      ],
      [
        [0.2, 0.84],
        [0.2, 0.28],
      ],
    ],
  },
  vaz2104: {
    turns: 2,
    scale: 0.016163,
    front: { x: 0.765, z: -1.545, radius: 0.335, width: 0.19 },
    rear: { x: 0.765, z: 1.095, radius: 0.335, width: 0.19 },
    paint: [0.3, 0.4, 0.62],
    plates: { front: 0.5, rear: 0.77 },
    rules: [
      { material: /^(Wheel|material)$/, part: 'drop' },
      { material: /^Glass$/, y: [0, 0.95], z: [-2.3, -1.9], part: 'frontLamp', colour: LENS },
      { material: /^Glass$/, part: 'glass', colour: BLACK },
      { x: [0.55, 1], y: [0.6, 1.02], z: [1.95, 2.3], part: 'rearLamp' },
      UNDERBODY,
      { part: 'body' },
    ],
    textures: [
      {
        image: 9,
        size: 1024,
        plates: [
          [0.16, 0.48, 0.205, 0.665],
          [0.45, 0.475, 0.5, 0.665],
        ],
        classify: (r, g, b, zone) => {
          const lum = luma(r, g, b);
          if (zone === 'kept' ? b > r * 1.02 && b > g * 1.1 : lum > 36 && lum < 178)
            return { surface: 'paint', level: paintLevel(lum, 104, 0.22) };
          return { surface: 'plain' };
        },
      },
    ],
  },
  samara: {
    turns: 2,
    scale: 0.8283,
    front: { x: 0.62, z: -1.28, radius: 0.29, width: 0.2 },
    rear: { x: 0.62, z: 1.28, radius: 0.29, width: 0.2 },
    paint: [0.7, 0.06, 0.05],
    plates: { front: 0.4, rear: 0.62 },
    rules: [
      {
        material: /^(White|\.00|material_1[38]|Chrome$|Hazard$|Light$|Stoplight$|Backlight$)/,
        part: 'drop',
      },
      { material: /^material$/, part: 'trim', colour: BLACK },
      { material: /^material_12$/, part: 'body' },
      { material: /^material_23$/, part: 'glass', colour: BLACK },
      { material: /^HazardGlass$/, z: [-3, 0], part: 'frontLamp', colour: ORANGE },
      { material: /^HazardGlass$/, part: 'rearLamp', colour: ORANGE },
      { material: /^StoplightGlass$/, part: 'rearLamp', colour: RED },
      { material: /^material_22$/, z: [-3, 0], part: 'frontLamp', colour: LENS },
      { material: /^material_22$/, part: 'rearLamp', colour: LENS },
      { part: 'trim', colour: BLACK },
    ],
    seams: [
      [
        [-0.72, 0.8],
        [-0.72, 0.36],
        [-0.62, 0.27],
        [0.34, 0.27],
      ],
      [
        [0.36, 1.2],
        [0.36, 0.27],
      ],
      [
        [0.38, 0.27],
        [0.86, 0.3],
        [1.05, 0.58],
        [1.12, 0.84],
      ],
    ],
  },
  tavria: {
    turns: 0,
    scale: 1.10445,
    front: { x: 0.69, z: -1.165, radius: 0.28, width: 0.19 },
    rear: { x: 0.69, z: 1.155, radius: 0.28, width: 0.19 },
    paint: [0.16, 0.42, 0.4],
    plates: { front: 0.45, rear: 0.79 },
    rules: [
      { material: /^Material\.002$/, part: 'drop' },
      { x: [0.36, 0.9], y: [0.55, 0.85], z: [-2, -1.5], part: 'frontLamp' },
      { x: [0.3, 0.9], y: [0.55, 0.85], z: [1.6, 2], part: 'rearLamp' },
      { part: 'body' },
    ],
    textures: [
      {
        image: 0,
        size: 512,
        plates: [[0.155, 0.41, 0.473, 0.54]],
        classify(r, g, b) {
          if (g > r * 1.1) return { surface: 'paint', level: 0.94 };
          return { surface: Math.abs(luma(r, g, b) - 49) < 8 ? 'glass' : 'plain' };
        },
      },
    ],
    seams: [
      [
        [-0.78, 0.84],
        [-0.78, 0.44],
        [-0.68, 0.36],
        [0.36, 0.36],
        [0.44, 0.44],
        [0.44, 0.98],
      ],
    ],
  },
  nexia: {
    turns: 2,
    scale: 1.08215,
    front: { x: 0.755, z: -1.32, radius: 0.29, width: 0.175 },
    rear: { x: 0.755, z: 1.19, radius: 0.29, width: 0.175 },
    paint: [0.13, 0.2, 0.42],
    plates: { front: 0.42, rear: 0.5 },
    rules: [
      { material: /^Wheel$/, part: 'drop' },
      { material: /^Glass$/, y: [0, 0.8], z: [-3, -1.4], part: 'frontLamp', colour: LENS },
      { material: /^Glass$/, part: 'glass', colour: BLACK },
      { x: [0.42, 1], y: [0.64, 0.86], z: [1.8, 2.3], part: 'rearLamp' },
      { y: [0, 0.64], z: [-2.3, -1.62], part: 'body' },
      { y: [0, 0.64], z: [1.62, 2.3], part: 'body' },
      UNDERBODY,
      { part: 'sheet' },
    ],
    textures: [
      {
        image: 3,
        size: 1024,
        classify: (r, g, b, zone) => {
          const lum = luma(r, g, b);
          const blue = b > r * 1.1 && b > 30;
          const lens = zone === 'kept' && (r > g * 1.22 || lum > 96);
          if (blue || (zone !== 'body' && !lens && lum > 40 && lum < 118))
            return { surface: 'paint', level: paintLevel(lum, 62, 0.16) };
          return { surface: 'plain' };
        },
      },
    ],
  },
  octavia: {
    turns: 2,
    scale: 0.92912,
    front: { x: 0.725, z: -1.34, radius: 0.33, width: 0.21 },
    rear: { x: 0.725, z: 1.16, radius: 0.33, width: 0.21 },
    paint: [0.74, 0.76, 0.78],
    plates: { front: 0.46, rear: 0.81 },
    rules: [
      { material: /^(rims|interior|door_lf_dam.*|far_rear.*|Material\.001)$/, part: 'drop' },
      { material: /^glass/, y: [0, 0.95], z: [-3, -1.6], part: 'frontLamp', colour: LENS },
      { material: /^glass/, y: [0, 1], z: [1.7, 3], part: 'rearLamp', colour: RED },
      { material: /^glass/, part: 'glass', colour: BLACK },
      { material: /^primary$/, part: 'body' },
      { material: /^(chrome|oglinzi|wheel)/, part: 'chrome', colour: CHROME },
      { material: /^(left|right)$/, z: [-3, 0], part: 'frontLamp', colour: ORANGE },
      { material: /^(left|right|back)$/, part: 'rearLamp', colour: RED },
      { part: 'trim', colour: BLACK },
    ],
  },
};
