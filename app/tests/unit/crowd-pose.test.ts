// The crowd's own posing must give the figures the Babylon rig of the player bodies gives.
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd, rigOffset, type CrowdData } from '../../src/render/avatars/crowd-data';
import { ANCHOR_BASE, CROWD_BONE_COUNT, RIG_FLOATS } from '../../src/render/avatars/crowd-format';
import {
  BONE_FLOATS,
  createCrowdPose,
  createCrowdRig,
  writeCrowdPose,
} from '../../src/render/avatars/crowd-pose';
import { applyRigPose, sampleLocomotion } from '../../src/render/avatars/people-anim';
import { applyArmHangingCorrection } from '../../src/render/avatars/people-arm-pose';
import { BONE, PEOPLE_BONES } from '../../src/render/avatars/people-bones';
import {
  configurePeopleAssetLoader,
  loadBodyTemplate,
} from '../../src/render/avatars/people-assets';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';

const PEOPLE = resolve(import.meta.dir, '../../public/people');
const read = async (path: string): Promise<Uint8Array> => Bun.file(resolve(PEOPLE, path)).bytes();
const ADULT = 8;
const CHILD = 20;

let scene: Scene;
let data: CrowdData;
beforeAll(async () => {
  configurePeopleAssetLoader(read);
  scene = new Scene(new NullEngine());
  data = await parseCrowd(await read('crowd/crowd.bin'), MeshoptDecoder);
});
afterAll(() => {
  configurePeopleAssetLoader(null);
  scene.getEngine().dispose();
});

const rigFor = (variant: number) =>
  createCrowdRig(
    data.rigs.subarray(rigOffset(variant), rigOffset(variant) + RIG_FLOATS),
    PEOPLE_VARIANTS[variant]!.heightM,
  );

/** Where the crowd shader puts a point that rests at `rest`. */
function skinned(out: Float32Array, bone: number, rest: Vector3): Vector3 {
  const o = bone * BONE_FLOATS;
  const turn = new Quaternion(out[o], out[o + 1], out[o + 2], out[o + 3]);
  return rest
    .scale(out[o + 7]!)
    .applyRotationQuaternion(turn)
    .addInPlaceFromFloats(out[o + 4]!, out[o + 5]!, out[o + 6]!);
}

describe('crowd pose', () => {
  for (const variant of [ADULT, CHILD])
    for (const [name, walk, run] of [
      ['stands', 0, 0],
      ['walks', 1, 0],
      ['runs', 0, 1],
    ] as const)
      test(`variant ${variant} ${name} like the Babylon rig`, async () => {
        const container = await loadBodyTemplate(scene, variant);
        const { skeletons, rootNodes } = container.instantiateModelsToScene(undefined, false);
        const bones = skeletons[0]!.bones;
        const nodes = PEOPLE_BONES.map(b => bones.find(x => x.name === b)!.getTransformNode()!);
        const rig = {
          nodes,
          restQuats: nodes.map(n => n.rotationQuaternion!.clone()),
          restPos: nodes.map(n => n.position.clone()),
        };
        const holder = new TransformNode('holder', scene);
        const root = nodes[0]!;
        root.parent = holder;
        const restPlaces = nodes.map(
          n => (n.computeWorldMatrix(true), n.getAbsolutePosition().clone()),
        );

        const pose = createCrowdPose();
        Object.assign(pose, { distanceM: 3.7, timeS: 1.3, walk, run });
        const rot = new Float32Array(PEOPLE_BONES.length * 4);
        const pelvis = new Float32Array(3);
        sampleLocomotion(
          1.3,
          'walk',
          (3.7 * 2) / 2.4,
          walk,
          'run',
          (3.7 * 4) / 3 / 6,
          run,
          rot,
          pelvis,
        );
        applyArmHangingCorrection(rig, rot);
        applyRigPose(rig, rot, pelvis, PEOPLE_VARIANTS[variant]!.heightM / 1.78);
        for (const node of nodes) node.computeWorldMatrix(true);

        const out = new Float32Array(CROWD_BONE_COUNT * BONE_FLOATS);
        writeCrowdPose(rigFor(variant), pose, out, 0);
        nodes.forEach((node, i) => {
          expect(
            Vector3.Distance(skinned(out, i, restPlaces[i]!), node.getAbsolutePosition()),
          ).toBeLessThan(2e-4);
        });
        for (const node of rootNodes) node.dispose();
        holder.dispose();
      });

  test('a raised hand is above the head and holds its thing upright', () => {
    const pose = createCrowdPose();
    pose.arms[1] = { weight: 1, upper: [0.6, 0.4, 0.2], lower: [0.1, 1, 0.1] };
    const out = new Float32Array(CROWD_BONE_COUNT * BONE_FLOATS);
    const rig = rigFor(ADULT);
    writeCrowdPose(rig, pose, out, 0);
    const hold = ANCHOR_BASE * BONE_FLOATS;
    const headTop = PEOPLE_VARIANTS[ADULT]!.heightM;
    expect(out[hold + 5]!).toBeGreaterThan(headTop);
    expect([...out.subarray(hold, hold + 4)]).toEqual([0, 0, 0, 1]);
    // The right hand is on the person's right: -x when they look to +z.
    expect(out[hold + 4]!).toBeLessThan(-0.2);
    expect(rig.restPlace[BONE.hand_l * 3]!).toBeGreaterThan(0.2);
  });
});
