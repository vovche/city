import { describe, expect, test } from 'bun:test';
import { DOWN_S, fallAmount, RUN_OVER_S, runOver, turnInto } from '../../src/drive/run-over';

/** Where somebody with this heading looks: yaw 0 = −z. */
const ahead = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

describe('run over by a car', () => {
  test('falls on the back facing the car, on the face facing away from it', () => {
    for (const yaw of [0, 1.2, -2.5])
      for (const way of [0, 0.7, 2.9, -1.9]) {
        const dir = ahead(way);
        const hit = runOver(yaw, dir.x, dir.z);
        const face = ahead(hit.yaw);
        const along = face.x * dir.x + face.z * dir.z;
        expect(along).toBeCloseTo(hit.clip === 'hit_front' ? 1 : -1, 5);
        // Never more than a quarter turn into the fall.
        const turn = Math.atan2(Math.sin(hit.yaw - yaw), Math.cos(hit.yaw - yaw));
        expect(Math.abs(turn)).toBeLessThanOrEqual(Math.PI / 2 + 1e-6);
      }
  });

  test('turns into the fall the shorter way and lies flat until the way up', () => {
    expect(turnInto(3, -3, 0)).toBeCloseTo(3);
    expect(turnInto(3, -3, 1)).toBeCloseTo(-3 + Math.PI * 2);
    expect(fallAmount(0)).toBe(0);
    expect(fallAmount(DOWN_S)).toBe(1);
    expect(fallAmount(RUN_OVER_S)).toBe(0);
  });
});
