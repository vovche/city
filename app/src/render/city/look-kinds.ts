// Words of the look tables, shared by the rules and the shaders.

/** Branches of the colour shaders. */
export const LOOK_KIND = {
  surface: 0,
  picture: 1,
  glass: 2,
  lawn: 3,
  water: 4,
  /** Polished: gold leaf, zinc, copper. */
  metal: 5,
  /** Windows by bays and floors (facade-contract.ts); its strength of the relief is the style. */
  facade: 6,
  /** The three painted sheets of old map packages; the shader draws them anew. */
  kit: 7,
  house: 8,
  fence: 9,
  /** Net of a goal (goal-nets.ts): texture coordinates in metres, threads drawn by the shader. */
  net: 10,
  // What lies on the ground (shaders/ground-fragment.ts); `lawn` belongs to them.
  asphalt: 16,
  paving: 17,
  earth: 18,
  marking: 19,
  meadow: 20,
  soil: 21,
  mainRoad: 22,
  gravel: 23,
  raisedCrossing: 24,
  /** Cobbled streets of old quarters. */
  cobbles: 25,
} as const;
export type LookKind = (typeof LOOK_KIND)[keyof typeof LOOK_KIND];

/** Ground drawn by the sealed-surface shader. Shared by the page worker and the vertex shader. */
export const SEALED_KINDS: readonly LookKind[] = [
  LOOK_KIND.asphalt,
  LOOK_KIND.mainRoad,
  LOOK_KIND.marking,
  LOOK_KIND.raisedCrossing,
  LOOK_KIND.paving,
  LOOK_KIND.cobbles,
];

/** How a standing surface ages. Roofs first, then walls: the shader compares ranges. */
export const SURFACE_TRAIT = {
  plain: 0,
  slate: 1,
  seam: 2,
  tiles: 3,
  felt: 4,
  brick: 5,
  panel: 6,
  plaster: 7,
  leaf: 8,
  shop: 9,
  /** Concrete whose foot gets a coat of lime in spring: poles along the streets. */
  limed: 10,
  /** Old walls of field stone: patches, stains under the crest, moss (shaders/stone-wear.ts). */
  masonry: 11,
  /** A natural face of bedded limestone. */
  rock: 12,
} as const;
export type SurfaceTrait = (typeof SURFACE_TRAIT)[keyof typeof SURFACE_TRAIT];

/** Average linear colour, or whose colour to keep: the scan's or the material's. */
export type Tone = readonly [number, number, number] | 'scan' | 'paint';

export interface LookRule {
  kind: LookKind;
  /** Name in the library of scanned surfaces. */
  surface: string;
  tone: Tone;
  rough: number;
  /** The model brings texture coordinates in metres: round parts keep their pattern. */
  ownUv?: boolean;
  trait?: SurfaceTrait;
  /** Strength of the relief; what it means for glass and facades: see the rules. */
  relief?: number;
}
export type RuleRow = readonly [
  names: RegExp,
  surface: string,
  tone: Tone,
  rough: number,
  kind?: LookKind,
];
