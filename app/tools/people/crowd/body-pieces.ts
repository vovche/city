// Turns a baked body into crowd geometry: parts become colour regions, bare midriffs get a longer
// shirt, faces get eyes and lips that still read from across the street, and three levels of detail.
import { BONE, BONE_PARENT, PEOPLE_BONES } from '../../../src/render/avatars/people-bones';
import { REGION } from '../../../src/render/avatars/crowd-format';
import { mulQuat, rotate } from '../../../src/render/avatars/crowd-math';
import { createProbe } from './shape-probe';
import type { Body, BodyPart, RestBone } from './body-glb';
import { farBody, forDistance, MID_TRIANGLES, simplify, sink } from './body-levels';
import { measureHead } from './head-map';
import {
  ellipsoid,
  join,
  rigid,
  smoothNormals,
  tube,
  type Piece,
  type Skin,
  type Vec3,
} from './mesh-kit';

/** Triangles kept for a walker across the street and for one down the road. */
/** Iris centres and radius in the eye texture. */
const IRIS_UV: readonly [number, number][] = [
  [0.707, 0.297],
  [0.293, 0.711],
];
const IRIS_RADIUS_UV = 0.12;
/** The closed mouth in the skin texture: `u` runs down the face, `v` across it. */
const MOUTH_UV = [0.907, 0.516] as const;
const LIPS_UV = [0.013, 0.024] as const;
const MOUTH_CORNER_V = 0.02;
/** Mouth corners go up, inner ends of the brows too: nobody frowns here. In eye sizes. */
const SMILE_LIFT = 0.42;
const BROW_LIFT = 0.55;
/** Socks and shoe tops inside trousers would poke through them. */
const HIDDEN_ANKLE_M = 0.025;
/** Skin with cloth this close outside it is covered. */
const CLOTH_REACH_M = 0.035;
/** Covered skin lies this much deeper, or it would show through cloth as flecks. */
const COVERED_SINK_M = 0.007;
/** The skin seen inside a collar reaches this far below the neck joint. */
const COLLAR_M = 0.09;
const COLLAR_HALF_WIDTH_M = 0.085;
const TORSO = new Set<number>([BONE.pelvis, BONE.spine_01, BONE.spine_02, BONE.spine_03]);

/** Place and rotation of every bone in the rest model. */
export function restWorld(rest: readonly RestBone[]): { positions: Vec3[]; rotations: number[][] } {
  const positions: Vec3[] = [];
  const rotations: number[][] = [];
  rest.forEach((bone, i) => {
    const parent = BONE_PARENT[i]!;
    if (parent < 0) {
      positions.push([...bone.position]);
      rotations.push([...bone.rotation]);
      return;
    }
    const q = [0, 0, 0, 1];
    const p: Vec3 = [0, 0, 0];
    mulQuat(rotations[parent]!, 0, bone.rotation, 0, q, 0);
    rotate(rotations[parent]!, 0, ...bone.position, p, 0);
    positions.push(p.map((c, k) => c + positions[parent]![k]!) as Vec3);
    rotations.push(q);
  });
  return { positions, rotations };
}

/** The three strongest bones. */
function topBones(joints: number[], weights: number[]): Skin {
  const sorted = joints
    .map((bone, i) => ({ bone, weight: weights[i]! }))
    .filter(j => j.weight > 0.01)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);
  const sum = sorted.reduce((s, j) => s + j.weight, 0) || 1;
  const pick = (i: number) => sorted[i] ?? { bone: 0, weight: 0 };
  return {
    bones: [pick(0).bone, pick(1).bone, pick(2).bone],
    weights: [pick(0).weight / sum, pick(1).weight / sum, pick(2).weight / sum],
  };
}

function regionOf(part: BodyPart, i: number, skin: Skin, neckY: number): number {
  if (part.role === 'eye') {
    const [u, v] = part.uvs[i]!;
    const iris = IRIS_UV.some(([x, y]) => Math.hypot(u - x, v - y) < IRIS_RADIUS_UV);
    return iris ? REGION.dark : REGION.eyeWhite;
  }
  if (part.role === 'brow') return REGION.hair;
  if (part.role === 'skin') {
    const y = part.positions[i]![1];
    return TORSO.has(skin.bones[0]) && y < neckY - COLLAR_M ? REGION.shirt : REGION.skin;
  }
  return REGION[part.role as 'shirt' | 'pants' | 'shoes'];
}

export interface FaceMap {
  /** Eye centres on the skin, x > 0 first. */
  eyes: [Vec3, Vec3];
  eyeSize: number;
  mouth: Vec3;
  /** Right half of the closed mouth ends here; the left one mirrors it. */
  mouthCorner: Vec3;
  headTop: number;
}

/** One welded piece: UV seams disappear, colour borders stay. */
function weld(body: Body, neckY: number): Piece {
  const piece: Piece = { vertices: [], triangles: [] };
  const known = new Map<string, number>();
  for (const part of body.parts) {
    const remap = part.positions.map((p, i) => {
      const skin = topBones(part.joints[i]!, part.weights[i]!);
      const region = regionOf(part, i, skin, neckY);
      const key = `${region}:${p.map(c => Math.round(c * 2e4)).join()}`;
      let at = known.get(key);
      if (at === undefined) {
        at = piece.vertices.length;
        known.set(key, at);
        piece.vertices.push({ p, n: part.normals[i]!, ...skin, region, shade: 1 });
      }
      return at;
    });
    for (let t = 0; t < part.indices.length; t += 3) {
      const tri = [0, 1, 2].map(k => remap[part.indices[t + k]!]!);
      if (new Set(tri).size === 3) piece.triangles.push(...tri);
    }
  }
  return piece;
}

function measureFace(body: Body): FaceMap {
  const eye = body.parts.find(p => p.role === 'eye')!;
  const centre = (side: 1 | -1): Vec3 => {
    const own = eye.positions.filter(p => Math.sign(p[0]) === side);
    const mean = [0, 1, 2].map(k => own.reduce((s, p) => s + p[k]!, 0) / own.length) as Vec3;
    mean[2] = Math.max(...own.map(p => p[2]));
    return mean;
  };
  const eyes: [Vec3, Vec3] = [centre(1), centre(-1)];
  const skin = body.parts.find(p => p.role === 'skin')!;
  const lipsAt = (across: number): Vec3 => {
    const own = skin.positions.filter((_, i) => {
      const [u, v] = skin.uvs[i]!;
      return Math.abs(u - MOUTH_UV[0]) < 0.007 && Math.abs(v - MOUTH_UV[1] - across) < 0.01;
    });
    return [0, 1, 2].map(k =>
      k === 2 ? Math.max(...own.map(p => p[2])) : own.reduce((s, p) => s + p[k]!, 0) / own.length,
    ) as Vec3;
  };
  const mouth = lipsAt(0);
  mouth[0] = 0;
  const mouthCorner = lipsAt(MOUTH_CORNER_V);
  mouthCorner[0] = Math.abs(mouthCorner[0]);
  const headTop = Math.max(...skin.positions.map(p => p[1]));
  return { eyes, eyeSize: Math.abs(eyes[0][0]) / 2.1, mouth, mouthCorner, headTop };
}

/** The baked faces look stern; a few millimetres make them friendly. */
function cheerUp(body: Body, face: FaceMap): void {
  const s = face.eyeSize;
  for (const part of body.parts) {
    if (part.role === 'brow') {
      const outer = Math.max(...part.positions.map(p => p[0]));
      for (const p of part.positions)
        p[1] += s * BROW_LIFT * (1 - Math.abs(p[0]) / outer) + s * 0.2;
    }
    if (part.role !== 'skin') continue;
    part.positions.forEach((p, i) => {
      const [u, v] = part.uvs[i]!;
      const across = Math.abs(v - MOUTH_UV[1]) / LIPS_UV[1];
      const down = Math.abs(u - MOUTH_UV[0]) / LIPS_UV[0];
      if (across < 1.6 && down < 1.2) p[1] += s * SMILE_LIFT * across * across * (1 - down * 0.5);
    });
  }
}

/** Long trousers hide the socks. */
function dropHidden(body: Body): void {
  const pants = body.parts.find(p => p.role === 'pants')!;
  const hem = Math.min(...pants.positions.map(p => p[1]));
  const shoes = body.parts.find(p => p.role === 'shoes')!;
  if (hem > Math.max(...shoes.positions.map(p => p[1]))) return;
  for (const p of shoes.positions) p[1] = Math.min(p[1], hem + HIDDEN_ANKLE_M);
}

/** Skin under cloth takes its colour, so that no gap shows; returns the covered vertices. */
function dressCovered(near: Piece, neckY: number): Set<number> {
  const only = (region: number): Piece => ({
    vertices: near.vertices,
    triangles: near.triangles.filter(
      (_, i) => near.vertices[near.triangles[i - (i % 3)]!]!.region === region,
    ),
  });
  const cloth = [REGION.shirt, REGION.pants].map(
    region => [region, createProbe([only(region)])] as const,
  );
  const cover = near.vertices.map(v => {
    const inCollar = v.p[1] > neckY - COLLAR_M && Math.abs(v.p[0]) < COLLAR_HALF_WIDTH_M;
    if (v.region !== REGION.skin || inCollar || v.p[1] > neckY + COLLAR_M) return null;
    return cloth.find(([, probe]) => probe.around(v.p, CLOTH_REACH_M)(v.n))?.[0] ?? null;
  });
  // A triangle that leaves the cloth stays skin: its colour would run out of the sleeve.
  const edge = new Set<number>();
  for (let t = 0; t < near.triangles.length; t += 3) {
    const tri = near.triangles.slice(t, t + 3);
    if (tri.some(i => cover[i] === null)) tri.forEach(i => edge.add(i));
  }
  near.vertices.forEach((v, i) => {
    if (!edge.has(i)) v.region = cover[i] ?? v.region;
  });
  return new Set(near.vertices.flatMap((_, i) => (cover[i] === null ? [] : [i])));
}

/** A smile that follows the lips. */
function smile(face: FaceMap, thickness: number): Piece {
  const s = face.eyeSize;
  const [cx, cy, cz] = face.mouthCorner;
  const corner = (side: number): Vec3 => [cx * 1.15 * side, cy + s * SMILE_LIFT, cz + s * 0.05];
  const middle = (side: number): Vec3 => [
    cx * 0.55 * side,
    face.mouth[1] + s * 0.05,
    face.mouth[2] * 0.7 + cz * 0.3 + s * 0.05,
  ];
  const centre: Vec3 = [0, face.mouth[1] - s * 0.1, face.mouth[2] + s * 0.02];
  return tube(
    [corner(-1), middle(-1), centre, middle(1), corner(1)],
    [0.3, 0.9, 1, 0.9, 0.3].map(k => k * s * thickness),
    5,
    { skin: rigid(BONE.head), region: REGION.lips },
  );
}

/** Painted eyes, brows and a smile for the levels where the real eyes are too small to see. */
function simpleFace(face: FaceMap): Piece {
  const skin = rigid(BONE.head);
  const s = face.eyeSize * 1.15;
  const parts: Piece[] = [smile(face, 0.3)];
  for (const [x, y, z] of face.eyes) {
    const side = Math.sign(x);
    parts.push(
      ellipsoid([x, y, z - s * 0.2], [s * 0.98, s * 0.78, s * 0.42], 6, 3, {
        skin,
        region: REGION.eyeWhite,
      }),
      ellipsoid([x, y, z + s * 0.12], [s * 0.55, s * 0.66, s * 0.22], 6, 3, {
        skin,
        region: REGION.dark,
      }),
      tube(
        [
          [x - side * s * 0.95, y + s * 1.45, z + s * 0.45],
          [x + side * s * 0.2, y + s * 1.7, z + s * 0.35],
          [x + side * s * 1.25, y + s * 1.25, z - s * 0.25],
        ],
        [0.16 * s, 0.22 * s, 0.1 * s],
        4,
        { skin, region: REGION.hair },
      ),
    );
  }
  return join(...parts);
}

export interface BodyPieces {
  near: Piece;
  mid: Piece;
  far: Piece;
  face: FaceMap;
  bones: Vec3[];
}

/** `shade` bakes occlusion into the full body before it is simplified. */
export function buildBody(body: Body, shade: (piece: Piece) => void): BodyPieces {
  const { positions: bones } = restWorld(body.rest);
  const neckY = bones[PEOPLE_BONES.indexOf('neck_01')]![1];
  const face = measureFace(body);
  cheerUp(body, face);
  dropHidden(body);
  const near = weld(body, neckY);
  smoothNormals(near, false);
  const covered = dressCovered(near, neckY);
  shade(near);
  const plain = forDistance(near, covered);
  return {
    near: join(
      { vertices: sink(near.vertices, covered, COVERED_SINK_M), triangles: near.triangles },
      smile(face, 0.22),
    ),
    mid: join(simplify(plain, MID_TRIANGLES, bones), simpleFace(face)),
    far: farBody(plain, bones, measureHead(near, face), face),
    face,
    bones,
  };
}
