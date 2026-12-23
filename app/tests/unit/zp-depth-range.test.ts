import { expect, test } from 'bun:test';
import { selectDepthMeshes } from '../../src/render/zp-depth-range';

function ball(name: string, x: number, radiusWorld = 1) {
  const reads = { material: 0 };
  return {
    reads,
    getBoundingInfo: () => ({
      boundingSphere: { centerWorld: { x, y: 0, z: 0 }, radiusWorld },
    }),
    get material() {
      reads.material++;
      return { name };
    },
  };
}

test('keeps near meshes and all water, in list order', () => {
  const near = ball('facade', 5);
  const far = ball('facade', 500);
  const water = ball('water', 900);
  const touching = ball('road', 101);
  const region = ball('region_water', 5);
  const beyond = ball('road', 50);
  const list = [near, far, water, touching, region, beyond];
  const out = [far];
  expect(selectDepthMeshes(list, 5, { x: 0, y: 0, z: 0 }, 100, out)).toBe(out);
  expect(out).toEqual([near, water, touching, region]);
  // The name is read only where the sphere has not decided.
  expect(near.reads.material).toBe(0);
  expect(far.reads.material).toBe(1);
});
