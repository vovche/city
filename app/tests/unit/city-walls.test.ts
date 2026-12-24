import { expect, test } from 'bun:test';
import { FACADE_KIND, FACADE_KIND_STEP } from '../../src/render/city/facade-contract';
import { LOOK_KIND, SURFACE_TRAIT } from '../../src/render/city/look-kinds';
import { lookRule } from '../../src/render/city/look-rules';
import { readTile, type SourcePart } from '../../src/render/city/page-source';
import { addWallCoordinates } from '../../src/render/city/wall-coordinates';
import { box } from './city-page-fixture';
import { FACADE_BLOCKS, facadeGlb } from './city-facade-fixture';

const named = (name: string, image: string | null = null, rough = 0.88) =>
  lookRule({ name, image, rough });

/** An upright box of one material, centred on the origin. */
function boxPart(material: string, wide: number, deep: number, high: number): SourcePart {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const [a, b, c, d] of box(0, 0, wide, deep, high)) {
    const first = positions.length / 3;
    const u = b.map((v, i) => v - a[i]!);
    const w = c.map((v, i) => v - a[i]!);
    const n = [
      u[1]! * w[2]! - u[2]! * w[1]!,
      u[2]! * w[0]! - u[0]! * w[2]!,
      u[0]! * w[1]! - u[1]! * w[0]!,
    ];
    for (const corner of [a, b, c, d]) {
      positions.push(...corner);
      normals.push(...n.map(v => v / Math.hypot(...n)));
    }
    indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  return {
    node: 'okhtyrka',
    material,
    look: 0,
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uv: null,
    ambient: null,
    indices: Uint16Array.from(indices),
  };
}

test('names say what a wall is made of', () => {
  expect(named('kit_atlas', 'a.webp').kind).toBe(LOOK_KIND.kit);
  expect(named('house_facade_tex', 'a.webp').kind).toBe(LOOK_KIND.house);
  expect(named('fence_tex', 'a.webp').kind).toBe(LOOK_KIND.fence);
  expect(named('panel9_lod_a', 'a.webp').kind).toBe(LOOK_KIND.picture);
  expect(named('landmark_glass').kind).toBe(LOOK_KIND.glass);
  expect(named('church_gold').kind).toBe(LOOK_KIND.metal);
  expect(named('gold__d2a850').kind).toBe(LOOK_KIND.metal);
  expect(named('metal_painted__dcb468').kind).toBe(LOOK_KIND.metal);
  expect(named('metal_painted__33383a').kind).toBe(LOOK_KIND.surface);
});

test('railings and steel fences are painted metal, not wood or concrete', () => {
  for (const name of ['balcony_rail', 'fence_metal', 'fence_green', 'gate_metal', 'railing'])
    expect([name, named(name).surface]).toEqual([name, 'metal_painted']);
  expect(named('balcony_wood').surface).toBe('wood_planks');
  expect(named('fence_wood').surface).toBe('wood_planks');
});

test('models keep the roughness of their file, plain parts are painted sheet', () => {
  expect(named('plain__e9e7e0', null, 0.55)).toMatchObject({
    surface: 'metal_painted',
    rough: 0.55,
  });
});

test('town roofs grow moss, those of landmarks are tended', () => {
  expect(named('roof_slate').trait).toBe(SURFACE_TRAIT.slate);
  expect(named('church_roof').trait).toBe(SURFACE_TRAIT.plain);
});

test('the facade GLB arrives with the bays and floors of the contract', () => {
  const { parts } = readTile(facadeGlb().buffer as ArrayBuffer);
  for (const block of FACADE_BLOCKS) {
    const wall = parts.find(({ material }) => material === `facade_${block.style}__${block.hex}`)!;
    const rule = named(wall.material);
    expect(rule.kind).toBe(LOOK_KIND.facade);
    const kinds = new Set<number>();
    for (let v = 0; v < wall.uv!.length; v += 8) {
      // The two lower corners of a side: its kind, its bays, its plinth.
      const [left, low, right] = [wall.uv![v]!, wall.uv![v + 1]!, wall.uv![v + 2]!];
      kinds.add(left / FACADE_KIND_STEP);
      expect([block.bays, block.deepBays]).toContain(right - left);
      expect(1 - low).toBeLessThanOrEqual(1);
    }
    expect(kinds).toContain(block.front);
    expect(kinds).toContain(block.back);
  }
});

test('a blank private house gets whole bays, the same near and far', () => {
  const near = addWallCoordinates(boxPart('house_brick_white', 9.4, 7.4, 3.85));
  const far = boxPart('house_brick_white', 9.4, 7.4, 3.85);
  for (let i = 0; i < far.positions.length; i++) far.positions[i]! += 0.004;
  expect([...addWallCoordinates(far).uv!].map(v => Math.round(v * 10) + 0)).toEqual(
    [...near.uv!].map(v => Math.round(v * 10) + 0),
  );
  for (let v = 0; v < near.uv!.length; v += 2) {
    if (Math.abs(near.normals[(v / 2) * 3 + 1]!) > 0.5) continue;
    const kind = Math.floor(near.uv![v]! / FACADE_KIND_STEP);
    expect([FACADE_KIND.blind, FACADE_KIND.cottage, FACADE_KIND.cottageDoor]).toContain(kind as 1);
    const bay = near.uv![v]! % FACADE_KIND_STEP;
    expect(Math.abs(bay - Math.round(bay))).toBeLessThan(0.01);
  }
});

test('panel blocks have joints every 3 m and between the windows of the generator', () => {
  const { uv, positions, normals } = addWallCoordinates(boxPart('panel_gray_tex_b', 21, 9, 27.4));
  const bays = new Set<number>();
  for (let v = 0; v < uv!.length / 2; v++) {
    if (Math.abs(normals[v * 3 + 1]!) > 0.5) continue;
    bays.add(Math.round(uv![v * 2]! - FACADE_KIND.blind * FACADE_KIND_STEP));
    // The box stands on 2 m; its ground floor is 0.4 m higher.
    expect(1 - uv![v * 2 + 1]!).toBeCloseTo((positions[v * 3 + 1]! - 2.4) / 3, 3);
  }
  expect([...bays].sort()).toEqual([0, 2, 5]);
});

test('every bare pane is a window of its own, broad ones are several', () => {
  const { uv } = addWallCoordinates(boxPart('landmark_glass', 6, 1.2, 1.8));
  const spans = [];
  for (let v = 0; v < 32; v += 8) spans.push(Math.round(Math.abs(uv![v]! - uv![v + 2]!)));
  expect(spans.sort()).toEqual([1, 1, 4, 4]);
});

test('coordinates of the map are left alone', () => {
  const part = { ...boxPart('landmark_glass', 2, 2, 2), uv: new Float32Array(48) };
  expect(addWallCoordinates(part)).toBe(part);
});
