import { describe, expect, test } from 'bun:test';
import { forwardFromYawPitch, rightFromYaw, yawPitchFromForward } from '../../src/camera/pose';

describe('camera pose', () => {
  test('yaw 0 looks towards -z', () => {
    const [x, y, z] = forwardFromYawPitch(0, 0);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(-1);
  });
  test('yaw pi/2 looks towards -x', () => {
    const [x, , z] = forwardFromYawPitch(Math.PI / 2, 0);
    expect(x).toBeCloseTo(-1);
    expect(z).toBeCloseTo(0);
  });
  test('positive pitch looks up', () => {
    expect(forwardFromYawPitch(0, 0.5)[1]).toBeGreaterThan(0);
  });
  test('round trip', () => {
    const back = yawPitchFromForward(forwardFromYawPitch(0.7, -0.4));
    expect(back.yaw).toBeCloseTo(0.7);
    expect(back.pitch).toBeCloseTo(-0.4);
  });
  test('right of yaw 0 is +x', () => {
    expect(rightFromYaw(0)).toEqual([1, 0, -0]);
  });
});
