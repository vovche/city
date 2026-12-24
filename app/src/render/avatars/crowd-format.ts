// The packed crowd geometry shared by the bake tool (tools/people/crowd) and the renderer: what a
// vertex holds, which bones and anchors exist and what colours a surface. No Babylon imports.
import { PEOPLE_BONES } from './people-bones';

/**
 * Bones 0…22 are the MakeHuman rig. Anchors carry things in the hands: they follow
 * the hand and stay upright whatever the arm does.
 */
export const ANCHORS = ['hand_r_anchor', 'hand_l_anchor'] as const;
export const ANCHOR_BASE = PEOPLE_BONES.length;
export const CROWD_BONE_COUNT = PEOPLE_BONES.length + ANCHORS.length;

/** Colour slots of one person, then colours every person shares. */
export const REGION = {
  skin: 0,
  shirt: 1,
  pants: 2,
  shoes: 3,
  hair: 4,
  /** Hat, scarf, collar. */
  accent: 5,
  /** Things carried. */
  prop: 6,
  propTrim: 7,
  eyeWhite: 8,
  dark: 9,
  lips: 10,
  metal: 11,
  leaf: 12,
  paper: 13,
  straw: 14,
} as const;
export const PALETTE_SLOTS = 8;

/** One vertex is four 32-bit words. */
export const VERTEX_WORDS = 4;
export const VERTEX_BYTES = VERTEX_WORDS * 4;
/** Positions are 16-bit steps inside this box, metres. */
export const BOX_MIN = [-1.5, -0.8, -1.5] as const;
export const BOX_SIZE = 3;
export const POSITION_STEPS = 65535;
export const WEIGHT_STEPS = 63;

export type Lod = 0 | 1 | 2;

/** A run of triangles in the index list; vertices are numbered over the whole file. */
export interface PieceRange {
  first: number;
  count: number;
}

export interface VariantPieces {
  /** Triangles per level of detail; level 0 is in the near file. */
  body: [PieceRange, PieceRange, PieceRange];
  /** Hair, hats and clothes made to measure, near and far shape. */
  parts: Record<string, [PieceRange, PieceRange]>;
}

/** An animal moves by turning rigid bones about their pivots; parents come first. */
export interface AnimalRig {
  pieces: [PieceRange, PieceRange];
  /** Name, parent index and pivot in the rest model, metres. */
  bones: [name: string, parent: number, x: number, y: number, z: number][];
}

export interface CrowdFileSizes {
  vertices: number;
  indices: number;
  vertexBytes: number;
  indexBytes: number;
}

export interface CrowdManifest {
  version: number;
  /** The near file (level 0) continues the vertex and index numbering of the base file. */
  base: CrowdFileSizes;
  near: CrowdFileSizes;
  variants: VariantPieces[];
  /** Things held in a hand; the hand is at the origin. */
  props: Record<string, [PieceRange, PieceRange]>;
  animals: Record<string, AnimalRig>;
}

export const CROWD_FILE_VERSION = 1;
/** Base file: manifest length (u32), manifest, padding to 4, rest rigs, vertices, indices. */
/** Floats per bone in the rig block: place in the parent, then the rotation quaternion. */
export const RIG_BONE_FLOATS = 7;
export const RIG_FLOATS = PEOPLE_BONES.length * RIG_BONE_FLOATS;
