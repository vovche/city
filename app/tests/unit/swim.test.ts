import { describe, expect, test } from 'bun:test';
import {
  floatY,
  STAND_DEPTH_M,
  SWIM_DEPTH_M,
  SWIM_SINK_M,
  SWIM_SPEED_MPS,
  SWIM_SPRINT_MPS,
  swimClip,
  swimLiftM,
  swims,
  WATERLINE_HIPS,
} from '../../src/drive/swim';

describe('swimming rules', () => {
  test('starts past the chest and ends only where one stands again', () => {
    const between = (SWIM_DEPTH_M + STAND_DEPTH_M) / 2;
    expect(swims(false, between)).toBe(false);
    expect(swims(true, between)).toBe(true);
    expect(swims(false, SWIM_DEPTH_M + 0.01)).toBe(true);
    expect(swims(true, STAND_DEPTH_M - 0.01)).toBe(false);
  });

  test('floats under the surface, never under the bed', () => {
    expect(floatY(10, 5)).toBeCloseTo(10 - SWIM_SINK_M);
    expect(floatY(10, 9.5)).toBe(9.5);
  });

  test('lays the water of the clip on the river for any size of body', () => {
    for (const hipM of [0.6, 0.85])
      expect(swimLiftM(hipM) + WATERLINE_HIPS * hipM).toBeCloseTo(SWIM_SINK_M);
  });

  test('treads water, swims and crawls by speed', () => {
    expect(swimClip(0)).toBe('swim_idle');
    expect(swimClip(SWIM_SPEED_MPS)).toBe('swim');
    expect(swimClip(SWIM_SPRINT_MPS)).toBe('swim_fast');
  });
});
