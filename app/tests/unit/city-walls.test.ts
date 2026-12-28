import { expect, test } from 'bun:test';
import { FACADE_KIND, FACADE_KIND_STEP } from '../../src/render/city/facade-contract';
import { LOOK_KIND, SURFACE_TRAIT } from '../../src/render/city/look-kinds';
import { lookRule } from '../../src/render/city/look-rules';
import { readTile, type SourcePart } from '../../src/render/city/page-source';
import { pitchVillageRoofs } from '../../src/render/city/village-roofs';
import { buildGroundTile, surfaceHeightAt } from '../../src/drive/surface-arrays';
import { addWallCoordinates, flatSides } from '../../src/render/city/wall-coordinates';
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

test('wall corners weld only when rounded positions and directions agree', () => {
  // At this distance the x step has the same low 32 bits as zero.
  const far = 2 ** 31;
  const { of, sides } = flatSides({
    ...boxPart('window_glass', 2, 1, 1),
    positions: Float32Array.of(-0.001, 0, 0, 0.009, 0, 0, 0.011, 0, 0, far, 0, 0, 0, 0, 0, 0, 0, 0),
    normals: Float32Array.of(-0.001, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 1, 0),
    indices: new Uint16Array(),
  });
  expect([...of]).toEqual([0, 0, 1, 2, 3, -1]);
  expect(sides.map(s => s.start)).toEqual([0, 2, 3, 4]);
});

test('wall sides keep first-vertex order even when their triangles start later', () => {
  const { of, sides } = flatSides({
    ...boxPart('window_glass', 2, 1, 1),
    positions: Float32Array.of(0, 0, 0, 2, 0, 0, 0, 1, 0, 6, 0, 0, 7, 0, 0, 6, 2, 0),
    normals: Float32Array.from({ length: 18 }, (_, i) => Number(i % 3 === 2)),
    indices: Uint16Array.of(4, 3, 5, 2, 0, 1),
  });
  expect([...of]).toEqual([0, 0, 0, 1, 1, 1]);
  expect(sides.map(({ start, area }) => [start, area])).toEqual([
    [0, 1],
    [3, 1],
  ]);
});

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

function cottage(length = 12, depth = 8, height = 6) {
  const walls = boxPart('region_wall_b', length, depth, height);
  const roof: SourcePart = {
    ...walls,
    material: 'region_roof_b',
    positions: walls.positions.slice(-12),
    normals: walls.normals.slice(-12),
    indices: Uint16Array.of(0, 1, 2, 0, 2, 3),
  };
  walls.positions = walls.positions.slice(0, -12);
  walls.normals = walls.normals.slice(0, -12);
  walls.indices = walls.indices.slice(0, -6);
  return { walls, roof };
}

test('a village roof meets all four walls, with the original height, footprint and materials', () => {
  for (const [length, depth] of [
    [12, 8],
    [6, 14],
  ] as const) {
    const { walls, roof } = cottage(length, depth);
    const before = walls.positions.slice();
    const parts = [walls, roof];
    pitchVillageRoofs(parts);
    expect(parts.map(part => part.material)).toEqual(['region_wall_b', 'region_roof_b']);
    expect(roof.indices.length).toBe(30);
    expect(roof.normals.length).toBe(roof.positions.length);
    const surface = buildGroundTile([roof])!;
    expect(surfaceHeightAt(surface, 0, 0)).toBeCloseTo(8);
    for (let i = 0; i < before.length; i += 3) {
      const x = before[i]!,
        z = before[i + 2]!;
      if (before[i + 1] === 2) {
        expect(walls.positions.slice(i, i + 3)).toEqual(before.slice(i, i + 3));
      } else {
        const y = walls.positions[i + 1]!;
        expect(y).toBeLessThan(7.5);
        expect(y).toBeGreaterThan(5);
        expect(surfaceHeightAt(surface, x, z)).toBeCloseTo(y, 1);
      }
    }
    for (let i = 0; i < roof.indices.length; i += 3) {
      const p = roof.positions,
        a = roof.indices[i]! * 3,
        b = roof.indices[i + 1]! * 3,
        c = roof.indices[i + 2]! * 3;
      const up =
        (p[b + 2]! - p[a + 2]!) * (p[c]! - p[a]!) - (p[c + 2]! - p[a + 2]!) * (p[b]! - p[a]!);
      expect(up).toBeGreaterThanOrEqual(0);
      expect(Math.hypot(...roof.normals.subarray(a, a + 3))).toBeCloseTo(1);
    }
    const { uv } = addWallCoordinates(walls);
    expect(uv).not.toBeNull();
    expect(named('region_wall_b').kind).toBe(LOOK_KIND.facade);
    expect(
      uv!.some((x, i) => i % 2 === 0 && Math.floor(x / FACADE_KIND_STEP) === FACADE_KIND.cottage),
    ).toBe(true);
  }
});

test('missing or shared walls, tall halls and textured roofs keep their survey shape', () => {
  const { walls, roof } = cottage();
  const tall = cottage(16, 12, 10);
  const painted = cottage();
  painted.roof.uv = new Float32Array(8);
  const untouched = [
    [roof],
    [walls, walls, roof],
    [tall.walls, tall.roof],
    [painted.walls, painted.roof],
  ];
  for (const parts of untouched) {
    const before = structuredClone(parts);
    pitchVillageRoofs(parts);
    expect(parts).toEqual(before);
  }
});

test('a shared edge with an extension or a missing wall prevents a split roof', () => {
  const joined = cottage();
  const { roof } = joined;
  roof.positions = Float32Array.from([...roof.positions, 11, 8, 2]);
  roof.indices = Uint16Array.from([...roof.indices, 1, 2, 4]);
  const open = cottage();
  open.walls.indices = open.walls.indices.slice(0, -6);
  for (const { walls, roof } of [joined, open]) {
    const before = structuredClone([walls, roof]);
    pitchVillageRoofs([walls, roof]);
    expect([walls, roof]).toEqual(before);
  }
});
