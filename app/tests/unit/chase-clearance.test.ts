import { expect, test } from 'bun:test';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { createChaseCamera } from '../../src/drive/chase-camera';

const fov = (70 * Math.PI) / 180;
function fixture(aspect: number, inset: number) {
  const position = new Vector3(),
    target = new Vector3();
  const camera = {
    position,
    fov,
    getEngine: () => ({ getAspectRatio: () => aspect }),
    setTarget: (at: Vector3) => target.copyFrom(at),
  } as unknown as TargetCamera;
  let wall = 20;
  const chase = createChaseCamera(
    () => 0,
    (_, z, r) => z + r >= wall,
  );
  function frame(distance: number, reset = false) {
    wall = distance;
    if (reset) chase.reset();
    chase.apply(camera, 1 / 60, 0, 0, 0, 0, 0);
    const down = Math.atan2(position.y - target.y, position.z - target.z);
    return { back: position.z, up: position.y, down };
  }
  return { chase, frame, inset: () => inset };
}

test('a truck or wall behind the car leaves the roof and rear tyres clear of the HUD', () => {
  const sizes = [
    { length: 4.67, width: 1.86, height: 1.46 },
    { length: 5.46, width: 2.021, height: 2.22 },
    { length: 11.2, width: 2.5, height: 3.25 },
  ];
  for (const size of sizes) {
    for (const [aspect, inset] of [
      [0.42, 0.28],
      [0.46, 0.197],
      [0.6, 0.24],
      [1.77, 0],
    ] as const) {
      const rig = fixture(aspect, inset);
      rig.chase.fit(size, undefined, rig.inset);
      for (const view of ['close', 'wide'] as const) {
        rig.chase.restore({ view, orbit: 0, height: 1.55 });
        for (let distance = 0.45; distance <= size.length / 2 + 3.1; distance += 0.19) {
          const { back, up, down } = rig.frame(distance, true);
          expect(back).toBeLessThan(distance);
          expect(down).toBeLessThan(Math.PI / 2);
          const half = Math.tan(fov / 2);
          for (const y of [0, size.height]) {
            for (const z of [-size.length / 2, size.length / 2]) {
              const depth = (back - z) * Math.cos(down) + (up - y) * Math.sin(down);
              const h = (0.5 * size.width) / (depth * half * aspect);
              const v = 0.5 + (0.5 * Math.tan(Math.atan2(up - y, back - z) - down)) / half;
              expect(depth).toBeGreaterThan(0);
              expect(h).toBeLessThan(0.88);
              expect(v).toBeGreaterThan(inset ? 0.25 : 0.115);
              expect(v).toBeLessThan(inset ? 1 - inset : 0.9);
            }
          }
        }
      }
    }
  }
});
test('a moving obstruction no longer jumps the camera in full-size probe steps', () => {
  const rig = fixture(0.46, 0.22);
  rig.chase.fit({ length: 4.7, width: 1.91, height: 1.51 }, undefined, rig.inset);
  const open = rig.frame(20);
  let was = rig.frame(5.61);
  for (let i = 1; i <= 116; i++) {
    const at = rig.frame(5.61 - i * 0.03);
    expect(at.back).toBeLessThanOrEqual(was.back);
    expect(was.back - at.back).toBeLessThan(0.061);
    expect(Math.abs(was.down - at.down)).toBeLessThan(0.055);
    expect(Math.abs(was.up - at.up)).toBeLessThan(0.24);
    was = at;
  }
  for (let i = 0; i < 80; i++) rig.frame(20);
  expect(rig.frame(20)).toEqual(open);
});
