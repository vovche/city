import { expect, test } from 'bun:test';
import {
  ROAD_UV_M,
  WALK,
  WALK_UV_M,
  WIDTH_STEPS,
  markRibbons,
  offsetM,
} from '../../src/render/city/ground/ribbons';
import type { SourcePart } from '../../src/render/city/page-source';

/** Streets along x: their edges at z = middle -+ half, stored the way the exporter writes them. */
function ribbon(
  material: string,
  from: number,
  to: number,
  uvAt: (z: number) => number,
  y = 0,
): SourcePart {
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= 10; i++) {
    positions.push(i * 20, y, from, i * 20, y, to);
    uv.push((i * 20 + 3) / 4, uvAt(from), (i * 20 + 3) / 4, uvAt(to));
    if (i) indices.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  return {
    node: '',
    material,
    look: 0,
    positions: Float32Array.from(positions),
    normals: new Float32Array(positions.length),
    uv: Float32Array.from(uv),
    ambient: null,
    indices: Uint32Array.from(indices),
  };
}
const road = (material: string, middle: number, half: number, code = 0): SourcePart =>
  ribbon(material, middle - half, middle + half, z => 1 - ((z - middle) / ROAD_UV_M - 8 * code));
const walk = (edge: number, width: number): SourcePart =>
  ribbon('sidewalk', edge, edge + width, z => 1 - (z - edge) / WALK_UV_M);
const house = (z: number, height: number): SourcePart => {
  const wall = ribbon('panel_gray', z, z + 10, () => 0);
  wall.positions.forEach((_, i) => {
    if (i % 6 === 4) wall.positions[i] = height;
  });
  return wall;
};
const isHouse = (material: string): boolean => material === 'panel_gray';

test('the offset undoes the flip of the exporter and any code of a future map', () => {
  for (const code of [0, 1, 3])
    for (const offset of [-9, -3.5, 0, 5.5])
      expect(offsetM(1 - (offset / ROAD_UV_M - 8 * code), ROAD_UV_M)).toBeCloseTo(offset, 5);
});

test('a street knows its half width, connected or coded', () => {
  for (const [half, code] of [
    [3.5, 0],
    [5.5, 2],
    [9, 1],
  ] as const) {
    const part = road('road_minor', 100, half, code);
    markRibbons([part], isHouse);
    expect(new Set(part.ribbon)).toEqual(new Set([half * WIDTH_STEPS]));
  }
});

test('texture coordinates of the world are no street', () => {
  const part = ribbon('road_service', -3, 3, z => z / 4);
  part.uv = part.uv!.map((v, i) => (i % 2 ? v : part.positions[(i / 2) * 3]! / 4));
  markRibbons([part], isHouse);
  expect(part.ribbon).toBeUndefined();
});

test('pavements: slabs on wide streets and beside tall houses, else a trodden verge', () => {
  const kindOf = (half: number, width: number, tall: number): number => {
    const pavement = walk(100 + half, width);
    markRibbons([road('road_minor', 100, half), pavement, house(125, tall)], isHouse);
    return pavement.ribbon![0]!;
  };
  expect(kindOf(3.5, 1.6, 4)).toBe(WALK.verge);
  expect(kindOf(3.5, 1.6, 15)).toBe(WALK.slabs);
  expect(kindOf(5.5, 1.6, 4)).toBe(WALK.slabs);
  expect(kindOf(3.5, 2.2, 4)).toBe(WALK.slabs);
});

test('the pavers of an old town are slabs even on its narrowest lanes', () => {
  const pavers = { ...walk(103, 1.2), material: 'sidewalk_pavers' };
  markRibbons([road('road_sett', 100, 3), pavers, house(125, 4)], isHouse);
  expect(new Set(pavers.ribbon)).toEqual(new Set([WALK.slabs]));
});

test('setts: a street has its width, a square without one lies by the axes of the map', () => {
  const street = road('road_sett', 40, 3.5);
  const bare: SourcePart = { ...road('road_sett', 90, 3.5), uv: null };
  markRibbons([street, bare], isHouse);
  expect(new Set(street.ribbon)).toEqual(new Set([3.5 * WIDTH_STEPS]));
  expect(new Set(bare.ribbon)).toEqual(new Set([0]));
});
