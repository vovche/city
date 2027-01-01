// Fighting gloves: a closed fist, a thumb and a cuff of one mesh, moulded to the hand at rest and
// carried by its bone. The hands of the bodies have open fingers, and a fist must be a fist.
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BONE_FLOATS } from '../avatars/crowd-pose';
import { BONE } from '../avatars/people-bones';

/** The light on the pages knows people by how the name starts. */
const NAME = 'ped-crowd-gloves';
const WHITE = 0xe9e6dc;

/** A round part: middle and half sizes along the hand, across the palm and through it, m. */
interface Lump {
  along: number;
  across: number;
  through: number;
  size: [number, number, number];
  color: 'glove' | 'trim';
  /** Squares the ball off, 1 = a ball. */
  square: number;
}
const LUMPS: Lump[] = [
  { along: 0.082, across: 0, through: 0.006, size: [0.062, 0.05, 0.042], color: 'glove', square: 0.72 },
  // The back of the hand is padded.
  { along: 0.088, across: 0, through: -0.014, size: [0.056, 0.048, 0.034], color: 'glove', square: 0.7 },
  { along: 0.07, across: 0.045, through: 0.022, size: [0.037, 0.018, 0.019], color: 'glove', square: 0.9 },
  { along: 0.022, across: 0, through: 0, size: [0.036, 0.042, 0.037], color: 'glove', square: 0.8 },
  { along: -0.022, across: 0, through: 0, size: [0.03, 0.04, 0.036], color: 'trim', square: 0.6 },
]; // prettier-ignore
const RINGS = 10;
const TURNS = 16;

const bulge = (value: number, power: number): number => Math.sign(value) * Math.abs(value) ** power;

function shape(along: Vector3, across: Vector3, through: Vector3, wrist: Vector3, color: number) {
  const data = { positions: [] as number[], indices: [] as number[], colors: [] as number[] };
  const point = new Vector3();
  for (const lump of LUMPS) {
    const first = data.positions.length / 3;
    const tone = lump.color === 'trim' ? WHITE : color;
    for (let r = 0; r <= RINGS; r++)
      for (let t = 0; t <= TURNS; t++) {
        const a = (r / RINGS) * Math.PI;
        const b = (t / TURNS) * 2 * Math.PI;
        const x = lump.along + lump.size[0] * bulge(Math.cos(a), lump.square);
        const y = lump.across + lump.size[1] * bulge(Math.sin(a) * Math.cos(b), lump.square);
        const z = lump.through + lump.size[2] * bulge(Math.sin(a) * Math.sin(b), lump.square);
        point.copyFrom(wrist);
        point.addInPlace(along.scale(x)).addInPlace(across.scale(y)).addInPlace(through.scale(z));
        data.positions.push(point.x, point.y, point.z);
        data.colors.push((tone >> 16) / 255, ((tone >> 8) & 255) / 255, (tone & 255) / 255, 1);
      }
    for (let r = 0; r < RINGS; r++)
      for (let t = 0; t < TURNS; t++) {
        const at = first + r * (TURNS + 1) + t;
        data.indices.push(at, at + 1, at + TURNS + 1, at + 1, at + TURNS + 2, at + TURNS + 1);
      }
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(data.positions, data.indices, normals);
  return Object.assign(new VertexData(), data, { normals });
}

export interface Gloves {
  /** Puts them on the hands of the body posed in `rows`. */
  place(rows: Float32Array): void;
  setEnabled(on: boolean): void;
  dispose(): void;
}

/** `rest` is the place of every joint of this body at rest. */
export function createGloves(scene: Scene, rest: Float32Array, color: number): Gloves {
  const material = new StandardMaterial(NAME, scene);
  material.specularColor = new Color3(0.25, 0.25, 0.25);
  material.specularPower = 40;
  material.backFaceCulling = false;
  const hands = ([BONE.hand_l, BONE.hand_r] as const).map(bone => {
    const wrist = Vector3.FromArray(rest, bone * 3);
    const along = wrist.subtract(Vector3.FromArray(rest, (bone - 1) * 3)).normalize();
    // At rest the palms look at the thighs and the thumbs ahead.
    const across = new Vector3(0, 0, 1);
    across.subtractInPlace(along.scale(Vector3.Dot(across, along))).normalize();
    const through = Vector3.Cross(along, across);
    // Towards the body: the palm.
    if (through.x * wrist.x > 0) through.scaleInPlace(-1);
    const mesh = new Mesh(NAME, scene);
    shape(along, across, through, wrist, color).applyToMesh(mesh);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.rotationQuaternion = new Quaternion();
    return { mesh, bone };
  });
  return {
    place(rows) {
      for (const { mesh, bone } of hands) {
        const at = bone * BONE_FLOATS;
        Quaternion.FromArrayToRef(rows, at, mesh.rotationQuaternion!);
        mesh.position.copyFromFloats(rows[at + 4]!, rows[at + 5]!, rows[at + 6]!);
      }
    },
    setEnabled(on) {
      for (const { mesh } of hands) mesh.setEnabled(on);
    },
    dispose() {
      for (const { mesh } of hands) mesh.dispose();
      material.dispose();
    },
  };
}
