// The crowd's own posing with the baked clips: feet on the ground, legs that keep up with the way.
import { beforeAll, describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd, rigOf, type CrowdData } from '../../src/render/avatars/crowd-data';
import { ANCHOR_BASE, CROWD_BONE_COUNT } from '../../src/render/avatars/crowd-format';
import {
  advanceGait,
  BONE_FLOATS,
  createCrowdPose,
  createCrowdRig,
  strideM,
  writeCrowdPose,
  type CrowdRig,
} from '../../src/render/avatars/crowd-pose';
import { BONE } from '../../src/render/avatars/people-bones';
import { parseClips, type PeopleClips } from '../../src/render/avatars/people-clips';

const PEOPLE = resolve(import.meta.dir, '../../public/people');
const read = (path: string): Promise<Uint8Array> => Bun.file(resolve(PEOPLE, path)).bytes();

let data: CrowdData;
let clips: PeopleClips;
beforeAll(async () => {
  data = await parseCrowd(await read('crowd/crowd.bin'), MeshoptDecoder);
  clips = parseClips(await read('clips.bin'));
});
const rigFor = (key: string): CrowdRig =>
  createCrowdRig(
    rigOf(
      data,
      data.manifest.shapes.findIndex(s => s.key === key),
    ),
    clips,
  );
const row = () => new Float32Array(CROWD_BONE_COUNT * BONE_FLOATS);

/** World place of a joint: the bone puts its place in rest there. */
function joint(rig: CrowdRig, out: Float32Array, bone: number): [number, number, number] {
  const o = bone * BONE_FLOATS;
  const [qx, qy, qz, qw, , , , size] = out.subarray(o, o + 8) as unknown as number[];
  const [x, y, z] = [0, 1, 2].map(k => rig.restPlace[bone * 3 + k]! * size!) as [
    number,
    number,
    number,
  ];
  const tx = 2 * (qy! * z - qz! * y);
  const ty = 2 * (qz! * x - qx! * z);
  const tz = 2 * (qx! * y - qy! * x);
  return [
    x + qw! * tx + qy! * tz - qz! * ty + out[o + 4]!,
    y + qw! * ty + qz! * tx - qx! * tz + out[o + 5]!,
    z + qw! * tz + qx! * ty - qy! * tx + out[o + 6]!,
  ];
}

describe('crowd pose', () => {
  for (const key of ['manFull', 'girl'])
    test(`${key} stands and walks on the ground`, () => {
      const rig = rigFor(key);
      const ankle = rig.restPlace[BONE.foot_l * 3 + 1]!;
      const out = row();
      const pose = createCrowdPose();
      for (const walk of [0, 1]) {
        pose.walk = walk;
        for (let i = 0; i < 24; i++) {
          pose.phase = i / 24;
          writeCrowdPose(rig, pose, out, 0);
          const low = Math.min(joint(rig, out, BONE.foot_l)[1], joint(rig, out, BONE.foot_r)[1]);
          expect(Math.abs(low - ankle)).toBeLessThan(0.06);
        }
      }
    });

  test('the standing foot stays where it is while the body walks over it', () => {
    const rig = rigFor('womanSlim');
    const pose = createCrowdPose();
    pose.walk = 1;
    const out = row();
    const steps = 60;
    const metres = strideM(rig, 'walk', 1) / steps;
    let slid = 0;
    let before: [number, number, number][] | null = null;
    for (let i = 0; i <= steps; i++) {
      writeCrowdPose(rig, pose, out, 0);
      const feet = [BONE.foot_l, BONE.foot_r].map(b => joint(rig, out, b));
      if (before) {
        const low = feet[0]![1] < feet[1]![1] ? 0 : 1;
        slid += Math.abs(feet[low]![2] - before[low]![2]);
      }
      before = feet;
      advanceGait(rig, pose, metres);
      pose.z += metres;
    }
    // The ankle also moves as the heel comes up; a foot that slides goes the whole way.
    expect(slid / (metres * steps)).toBeLessThan(0.35);
  });

  test('children take shorter steps than adults', () => {
    expect(strideM(rigFor('girl'), 'walk', 1)).toBeLessThan(
      strideM(rigFor('manFull'), 'walk', 1) * 0.8,
    );
  });

  test('a raised hand is above the head and holds its thing upright', () => {
    const pose = createCrowdPose();
    pose.arms[1] = { weight: 1, upper: [0.6, 0.4, 0.2], lower: [0.1, 1, 0.1] };
    const out = row();
    const rig = rigFor('manFull');
    writeCrowdPose(rig, pose, out, 0);
    const hold = ANCHOR_BASE * BONE_FLOATS;
    expect(out[hold + 5]!).toBeGreaterThan(
      data.manifest.shapes.find(s => s.key === 'manFull')!.heightM,
    );
    expect([...out.subarray(hold, hold + 4)]).toEqual([0, 0, 0, 1]);
    // The right hand is on the person's right: -x when they look to +z.
    expect(out[hold + 4]!).toBeLessThan(-0.2);
    expect(rig.restPlace[BONE.hand_l * 3]!).toBeGreaterThan(0.2);
  });
});
