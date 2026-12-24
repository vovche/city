// Reads a baked MakeHuman body (public/people/bodies/body-XX.glb): its parts by role and its rig.
import { BONE, PEOPLE_BONES } from '../../../src/render/avatars/people-bones';
import type { Vec3 } from './mesh-kit';

export interface BodyPart {
  /** skin, shirt, pants, shoes, eye or brow. */
  role: string;
  positions: Vec3[];
  normals: Vec3[];
  uvs: [number, number][];
  /** Rig bone indices, four per vertex. */
  joints: number[][];
  weights: number[][];
  indices: number[];
}

export interface RestBone {
  position: Vec3;
  rotation: [number, number, number, number];
}

export interface Body {
  parts: BodyPart[];
  rest: RestBone[];
}

interface Gltf {
  nodes: {
    name: string;
    mesh?: number;
    children?: number[];
    translation?: Vec3;
    rotation?: [number, number, number, number];
  }[];
  meshes: {
    primitives: { attributes: Record<string, number>; indices: number; material: number }[];
  }[];
  materials: { name: string }[];
  accessors: {
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: string;
  }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
  skins: { joints: number[] }[];
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const GLB_HEADER_BYTES = 20;

export function readBody(file: Buffer): Body {
  const jsonLength = file.readUInt32LE(12);
  const gltf = JSON.parse(
    file.subarray(GLB_HEADER_BYTES, GLB_HEADER_BYTES + jsonLength).toString('utf8'),
  ) as Gltf;
  const bin = file.subarray(GLB_HEADER_BYTES + jsonLength + 8);
  const read = (index: number): number[][] => {
    const accessor = gltf.accessors[index]!;
    const view = gltf.bufferViews[accessor.bufferView]!;
    const width = COMPONENTS[accessor.type]!;
    const [size, get] = {
      5126: [4, (at: number) => bin.readFloatLE(at)] as const,
      5125: [4, (at: number) => bin.readUInt32LE(at)] as const,
      5123: [2, (at: number) => bin.readUInt16LE(at)] as const,
      5121: [1, (at: number) => bin.readUInt8(at)] as const,
    }[accessor.componentType]!;
    const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const stride = view.byteStride ?? size * width;
    return Array.from({ length: accessor.count }, (_, i) =>
      Array.from({ length: width }, (_, c) => get(start + i * stride + c * size)),
    );
  };
  const jointToBone = gltf.skins[0]!.joints.map(node => {
    const bone = BONE[gltf.nodes[node]!.name as keyof typeof BONE];
    if (bone === undefined) throw new Error(`unknown joint ${gltf.nodes[node]!.name}`);
    return bone;
  });
  const parts: BodyPart[] = [];
  for (const node of gltf.nodes) {
    if (node.mesh === undefined || node.name.startsWith('hair-')) continue;
    for (const primitive of gltf.meshes[node.mesh]!.primitives) {
      const a = primitive.attributes;
      parts.push({
        role: gltf.materials[primitive.material]!.name.split(':')[0]!,
        positions: read(a.POSITION!) as Vec3[],
        normals: read(a.NORMAL!) as Vec3[],
        uvs: read(a.TEXCOORD_0!) as [number, number][],
        joints: read(a.JOINTS_0!).map(row => row.map(j => jointToBone[j]!)),
        weights: read(a.WEIGHTS_0!),
        indices: read(primitive.indices).map(row => row[0]!),
      });
    }
  }
  const rest = PEOPLE_BONES.map(name => {
    const node = gltf.nodes.find(n => n.name === name)!;
    return { position: node.translation ?? [0, 0, 0], rotation: node.rotation ?? [0, 0, 0, 1] };
  }) as RestBone[];
  return { parts, rest };
}
