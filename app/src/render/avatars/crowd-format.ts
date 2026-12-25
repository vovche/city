// The packed crowd geometry shared by the bake tool (tools/people/crowd) and the renderer: what a
// vertex holds, which bones and anchors exist and what colours a surface. No Babylon imports.
import { PEOPLE_BONES } from './people-bones';

/**
 * Bones 0…22 are PEOPLE_BONES. Anchors carry things in the hands: they follow
 * the hand and stay upright whatever the arm does.
 */
export const ANCHORS = ['hand_r_anchor', 'hand_l_anchor'] as const;
export const ANCHOR_BASE = PEOPLE_BONES.length;
export const CROWD_BONE_COUNT = PEOPLE_BONES.length + ANCHORS.length;

/** Colour slots of one person, then colours every person shares; paint.py uses the same numbers. */
export const REGION = {
  skin: 0,
  shirt: 1,
  pants: 2,
  shoes: 3,
  hair: 4,
  /** Hat, hair tie, collar. */
  accent: 5,
  /** Things carried. */
  prop: 6,
  propTrim: 7,
  /** What is worn over the shirt. */
  outer: 8,
  iris: 9,
  lips: 10,
  neckscarf: 11,
  eyeWhite: 12,
  dark: 13,
  metal: 14,
  leaf: 15,
  paper: 16,
  straw: 17,
} as const;
export const PALETTE_SLOTS = 12;

/**
 * One vertex is four 32-bit words: place and normal, bones, region and weights, then light (8 bits),
 * a second region (5) and how much of it is mixed in (6): lips, brows and beards are painted so.
 */
export const VERTEX_WORDS = 4;
export const VERTEX_BYTES = VERTEX_WORDS * 4;
/** Positions are 16-bit steps inside this box, metres. */
export const BOX_MIN = [-1.5, -0.8, -1.5] as const;
export const BOX_SIZE = 3;
export const POSITION_STEPS = 65535;
export const WEIGHT_STEPS = 63;
export const MIX_STEPS = 63;

export type Lod = 0 | 1 | 2;

/** A run of triangles in the index list; vertices are numbered over the whole file. */
export interface PieceRange {
  first: number;
  count: number;
}

/** Finest level first; a level that is not listed is drawn as the last one. */
export type PieceLevels = readonly PieceRange[];

/** One body: its head and hands, hair, clothes and hats, all cut to fit each other. */
export interface ShapePieces {
  key: string;
  heightM: number;
  /** Middle of the chest in rest, m: prints are centred on it. */
  chestM: number;
  parts: Record<string, PieceLevels>;
}

export const levelOf = (levels: PieceLevels, lod: Lod): PieceRange =>
  levels[Math.min(lod, levels.length - 1)]!;

/** An animal moves by turning rigid bones about their pivots; parents come first. */
export interface AnimalRig {
  piece: PieceRange;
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
  shapes: ShapePieces[];
  /** Things held in a hand; the hand is at the origin. */
  props: Record<string, PieceRange>;
  animals: Record<string, AnimalRig>;
}

export const CROWD_FILE_VERSION = 2;
/** File: manifest length (u32), manifest, padding to 4, rest rigs, vertices, indices. */
/** Floats per bone in the rig block: place in the parent; no bone is turned in rest. */
export const RIG_BONE_FLOATS = 3;
export const RIG_FLOATS = PEOPLE_BONES.length * RIG_BONE_FLOATS;
