// Budgets of the crowd: who is drawn, how finely, and how a dog follows its owner.
import { beforeAll, describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd } from '../../src/render/avatars/crowd-data';
import type { AnimalRig } from '../../src/render/avatars/crowd-format';
import { BONE_FLOATS } from '../../src/render/avatars/crowd-pose';
import {
  CROWD_BUDGET,
  levelFor,
  listDue,
  onScreen,
  poseEvery,
  wantsNear,
} from '../../src/render/pedestrian-lod';
import { createPet, stepPet, writePetPose } from '../../src/render/pedestrian-pet';

describe('levels of detail', () => {
  const budget = CROWD_BUDGET.medium;

  test('the nearest get full bodies, but never more than the budget', () => {
    const used = { near: 0, mid: 0 };
    const levels = Array.from({ length: 40 }, () => levelFor(3, null, used, budget, true));
    expect(levels.filter(l => l === 0)).toHaveLength(budget.near);
    expect(levels.filter(l => l === 1)).toHaveLength(budget.mid);
  });

  test('without the near file everybody close is of the middle level', () => {
    expect(levelFor(3, null, { near: 0, mid: 0 }, budget, false)).toBe(1);
  });

  test('a level is kept a little beyond its border', () => {
    const at = budget.nearM * 1.1;
    expect(levelFor(at, null, { near: 0, mid: 0 }, budget, true)).toBe(1);
    expect(levelFor(at, 0, { near: 0, mid: 0 }, budget, true)).toBe(0);
  });

  test('people behind the camera are not drawn and hardly posed', () => {
    expect(onScreen(-30, 30)).toBe(false);
    expect(onScreen(30, 30)).toBe(true);
    expect(onScreen(-3, 3)).toBe(true);
    expect(poseEvery(10, false)).toBeGreaterThan(poseEvery(80, true));
  });

  test('people are listed well before the edge of the screen reaches them', () => {
    // Half the width of a 70° camera at 21:9, and the fastest turn that shows nobody missing.
    const edge = Math.atan(Math.tan((35 * Math.PI) / 180) * (21 / 9));
    const turn = (180 * Math.PI) / 180;
    expect(onScreen(30 * Math.cos(edge + turn * 0.1), 30)).toBe(true);
  });

  test('low never wants full bodies, the other levels do', () => {
    expect(wantsNear('low')).toBe(false);
    expect(wantsNear('medium')).toBe(true);
    expect(wantsNear('high')).toBe(true);
    // Even if the file is there from before the quality was lowered.
    expect(levelFor(1, null, { near: 0, mid: 0 }, CROWD_BUDGET.low, true)).toBe(1);
  });
});

describe('rebuilding the index list', () => {
  const FRAME_S = 1 / 60;
  const rebuildsIn = (seconds: number, appeared: boolean): number => {
    let rebuilds = 0;
    let ageS = 0;
    for (let frame = 0; frame < seconds * 60; frame++) {
      ageS += FRAME_S;
      if (!listDue(true, appeared, ageS)) continue;
      ageS = 0;
      rebuilds++;
    }
    return rebuilds;
  };

  test('is bounded however many people come into view', () => {
    const rebuilds = rebuildsIn(2, true);
    expect(rebuilds).toBeGreaterThanOrEqual(15);
    expect(rebuilds).toBeLessThanOrEqual(20);
  });

  test('is rarer for changes of level and people leaving', () => {
    expect(rebuildsIn(2, false)).toBeLessThanOrEqual(5);
    expect(listDue(false, true, 10)).toBe(false);
  });
});

describe('a dog on a lead', () => {
  let rig: AnimalRig;
  beforeAll(async () => {
    const file = resolve(import.meta.dir, '../../public/people/crowd/crowd.bin');
    rig = (await parseCrowd(await Bun.file(file).bytes(), MeshoptDecoder)).manifest.animals
      .spaniel!;
  });

  test('trots after a walking owner and stops with them', () => {
    const owner = { x: 0, y: 0, z: 0, yaw: 0 };
    const pet = createPet(rig, owner);
    for (let i = 0; i < 180; i++) {
      owner.z -= 1.3 / 60;
      stepPet(pet, owner, 1 / 60);
    }
    expect(pet.speed).toBeCloseTo(1.3, 1);
    expect(Math.hypot(pet.x - owner.x, pet.z - owner.z)).toBeLessThan(1);
    const before = pet.phase;
    for (let i = 0; i < 300; i++) stepPet(pet, owner, 1 / 60);
    expect(pet.speed).toBeLessThan(0.05);
    expect(pet.phase).toBeGreaterThan(before);
  });

  test('the lead ends in the hand of the owner', () => {
    const pet = createPet(rig, { x: 5, y: 1, z: 5, yaw: 0.4 });
    const hand = new Float32Array([5.2, 1.9, 4.8]);
    const out = new Float32Array(rig.bones.length * BONE_FLOATS);
    writePetPose(pet, 1, hand, 0, out, 0);
    const lead = rig.bones.findIndex(([name]) => name === 'lead');
    const [, , x, y, z] = rig.bones[lead]!;
    const o = lead * BONE_FLOATS;
    const [qx, qy, qz, qw] = out.subarray(o, o + 4) as unknown as [number, number, number, number];
    const t = [2 * (qy * z - qz * y), 2 * (qz * x - qx * z), 2 * (qx * y - qy * x)] as const;
    expect(x + qw * t[0] + qy * t[2] - qz * t[1] + out[o + 4]!).toBeCloseTo(5.2, 4);
    expect(y + qw * t[1] + qz * t[0] - qx * t[2] + out[o + 5]!).toBeCloseTo(1.9, 4);
  });
});
