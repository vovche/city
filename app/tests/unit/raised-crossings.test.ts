import { expect, test } from 'bun:test';
import { RISE_M, RAMP_M, ZEBRA_HALF_M, type Bump } from '../../src/drive/speed-bumps';
import { buildGroundTile, surfaceHeightAt } from '../../src/drive/surface-arrays';
import { crossingPage } from '../../src/render/city/ground/raised-page';
import { crossingGrid } from '../../src/render/crossing-grid';
import { LOOK_KIND } from '../../src/render/city/look-kinds';
import { lookRule } from '../../src/render/city/look-rules';

const gate: Bump = {
  x: 22,
  z: 12,
  hx: 0,
  hz: 1,
  half: 3.5,
  reach: RAMP_M + ZEBRA_HALF_M,
  active: false,
  raised: true,
};
const street = { heightAt: (x: number, z: number) => 10 + x * 0.02 + z * 0.01 };

test('a raised table shares the sloping road with the wheels and closes both edges', () => {
  const grid = crossingGrid(street, gate)!;
  const page = crossingPage('table', gate, grid);
  expect(lookRule(page.looks[0]!).kind).toBe(LOOK_KIND.raisedCrossing);
  const surface = buildGroundTile([{ ...grid, material: 'road_minor' }])!;
  expect(page.indices.byteLength / page.indexBytes).toBe(
    grid.indices.length + 12 * (grid.profile.length - 1),
  );
  for (const x of [19, 22, 25])
    for (const u of [-2, -1, 0, 1, 2, 2.4, 2.7]) {
      const z = gate.z + u;
      const rise = Math.min(1, (gate.reach - Math.abs(u)) / RAMP_M);
      expect(surfaceHeightAt(surface, x, z)!).toBeCloseTo(
        street.heightAt(x, z) + RISE_M * rise - 0.006 * (1 - rise),
        4,
      );
    }
  expect(surfaceHeightAt(surface, gate.x, gate.z + gate.reach + 0.05)).toBeNull();
});

test('missing asphalt at the kerb or between road triangles cannot punch a hole in a stripe', () => {
  const grid = crossingGrid(
    {
      heightAt: x => (x > 25.4 || x === 22 ? 6 : 9),
      kindAt: x => (x > 25.4 || x === 22 ? 'grass' : 'asphalt'),
    },
    gate,
  )!;
  for (let i = 1; i < grid.positions.length; i += 3)
    expect(grid.positions[i]).toBeGreaterThan(8.99);
  expect(crossingGrid({ heightAt: () => null }, gate)).toBeNull();
  expect(crossingGrid({ ...street, kindAt: () => 'grass' }, gate)).toBeNull();
});
