import { expect, test } from 'bun:test';
import { createSurfaceIndex } from '../../src/drive/surface-index';
import { createWaterField } from '../../src/drive/water-field';

import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { waterTrianglesFromMeshes } from '../../src/drive/water-field';
import {
  buildGroundTile,
  buildWaterTile,
  waterTriangles,
  surfaceBuffers,
  surfaceHeightAt,
  isGroundSurface,
  isWaterSurface,
  type SurfaceGeometry,
} from '../../src/drive/surface-arrays';

const soup = new Float32Array([-32, 1, -32, 0, 3, -32, -32, 5, 0]);

test('water captures a prepared tile before any query and can roll back an empty replacement', () => {
  const water = createWaterField();
  water.addTile('a', soup);
  const previous = water.captureTile!('a');
  expect(previous?.triangles).toBe(soup);
  water.addTile('a', new Float32Array());
  expect(water.triangleCount()).toBe(0);
  water.installPreparedTile!('a', previous);
  expect(water.captureTile!('a')).toBe(previous);
  expect(water.surfaceAt(-24, -24)).toBe(2.5);
});

test('ground can install an empty prepared tile without scene access', () => {
  const ground = createSurfaceIndex();
  expect(ground.installPreparedTile!('a', null)).toBeNull();
  expect(ground.captureTile!('a')).toBeNull();
});
const geometry: SurfaceGeometry = {
  positions: [0, 1, 0, 16, 2, 0, 0, 3, 8],
  indices: new Uint16Array([0, 1, 2]),
  world: [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 4, 0, -32, -1, -32, 1],
};

function mesh(g: SurfaceGeometry, materialName = 'region/house_path', name = 'city/water-2') {
  const matrix = { m: g.world };
  return {
    name,
    material: { name: materialName },
    getVerticesData: () => g.positions,
    getIndices: () => g.indices,
    computeWorldMatrix: () => matrix,
    getWorldMatrix: () => matrix,
  } as unknown as AbstractMesh;
}

test('live and transferred tiles agree at negative seams, vertices, wet edges and curbs', () => {
  const ground = createSurfaceIndex(),
    water = createWaterField();
  const staged = ground.stageTile('lod', [mesh(geometry)]);
  expect(ground.heightAt(-24, -24)).toBeNull();
  expect(staged()).toEqual({ minX: -32, minZ: -32, maxX: 0, maxZ: 0 });
  const wet = waterTrianglesFromMeshes([mesh({ ...geometry, indices: null })]);
  expect(wet).toEqual(soup);
  water.addTile('lod', wet);
  const g = buildGroundTile([geometry])!,
    w = buildWaterTile(waterTriangles([geometry]))!;
  expect(g.keys.length).toBe(25);
  expect(w.keys.length).toBe(4);
  const transfer = surfaceBuffers(g, w, g, null);
  expect(new Set(transfer).size).toBe(transfer.length);
  const [dry, river] = structuredClone([g, w] as const, { transfer });
  expect(g.keys.byteLength).toBe(0);
  expect(w.triangles.byteLength).toBe(0);
  for (const [x, z, y] of [
    [-32, -32, 1],
    [-24, -24, 2.5],
    [-16, -16, 4],
    [0, -32, 3],
    [-32, 0, 5],
    [0, 0, null],
  ] as const) {
    expect(ground.heightAt(x, z)).toBe(y);
    expect(water.surfaceAt(x, z)).toBe(y);
    expect(surfaceHeightAt(dry, x, z)).toBe(y);
    expect(surfaceHeightAt(river, x, z)).toBe(y);
  }
  expect(surfaceHeightAt(dry, -16, -15.99999)).toBeNull();
  expect(surfaceHeightAt(river, -16, -15.99999)).not.toBeNull();
  expect(surfaceHeightAt(river, 0.00001, -32)).not.toBeNull();
  ground.installPreparedTile!('lod', dry);
  water.installPreparedTile!('lod', river);
  const upper = { ...geometry, world: Array.from(geometry.world!) };
  upper.world![13] = 9;
  ground.addTile('high', [mesh(upper)]);
  water.addTile('high', waterTriangles([upper]));
  expect(ground.heightAt(-24, -24)).toBe(12.5);
  expect(water.surfaceAt(-24, -24)).toBe(12.5);
  ground.removeTile('high');
  water.removeTile('high');
  expect(ground.captureTile!('lod')).toBe(dry);
  expect(water.captureTile!('lod')).toBe(river);
  expect(ground.addTile('lod', [])).toBeNull();
  expect(ground.heightAt(-24, -24)).toBeNull();
  ground.installPreparedTile!('lod', dry);
  ground.clear();
  water.clear();
  expect(ground.heightAt(-24, -24)).toBeNull();
  expect(water.triangleCount()).toBe(0);
});

test('classification, double bounds and ground-only projection filter', () => {
  expect(isGroundSurface('outdoor-batch', 'sidewalk (Base Color) data:')).toBe(true);
  expect(isGroundSurface('city/road_concrete')).toBe(true);
  expect(isGroundSurface('house_path_extra')).toBe(false);
  expect(isWaterSurface('dry', 'river/WATER/2')).toBe(true);
  expect(isWaterSurface('waterfall', 'wet')).toBe(false);
  const world = Array.from(geometry.world!);
  world[12] = -32.0000001;
  const g = buildGroundTile([{ ...geometry, world }])!;
  expect(g.bounds.minX).toBe(world[12]!);
  expect(g.triangles[0]).toBe(-32);
  const tiny = { positions: [0, 1, 0, 1, 1, 0, 0, 1, 1e-8], indices: [0, 1, 2] };
  expect(buildGroundTile([tiny])).toBeNull();
  expect(buildGroundTile([{ ...geometry, indices: null }])).toBeNull();
  expect(surfaceHeightAt(buildWaterTile(waterTriangles([tiny]))!, 0, 0)).toBe(1);
});

test('malformed replacements leave live references intact and large faces stay queryable', () => {
  const ground = createSurfaceIndex(),
    water = createWaterField();
  const g = buildGroundTile([geometry])!,
    w = buildWaterTile(soup)!;
  ground.installPreparedTile!('a', g);
  water.installPreparedTile!('a', w);
  for (const bad of [
    { ...g, offsets: new Uint32Array(1) },
    { ...g, keys: g.keys.slice().reverse() },
    { ...g, bounds: { ...g.bounds, minZ: NaN } },
    w,
  ]) {
    expect(() => ground.installPreparedTile!('a', bad)).toThrow();
    expect(ground.captureTile!('a')).toBe(g);
  }
  expect(() => water.installPreparedTile!('a', { ...w, refs: new Uint32Array() })).toThrow();
  expect(water.captureTile!('a')).toBe(w);
  expect(() => water.addTile('a', Float32Array.of(Infinity, ...soup.slice(1)))).toThrow();
  expect(water.surfaceAt(-24, -24)).toBe(2.5);
  const giant = buildWaterTile(Float32Array.of(0, 3, 0, 1e20, 3, 0, 0, 3, 1e20))!;
  expect(giant.keys.length).toBe(0);
  expect(surfaceHeightAt(giant, 1, 1)).toBe(3);
});

test('adjacent tiles share a closed seam across replacement and restore', () => {
  const ground = createSurfaceIndex(),
    water = createWaterField();
  const left = { ...geometry, positions: [0, 1, 0, 16, 1, 0, 16, 1, 8] };
  const right = {
    ...geometry,
    positions: [0, 2, 0, 16, 2, 0, 0, 2, 8],
    world: Array.from(geometry.world!),
  };
  right.world[12] = 0;
  for (const [id, g] of [
    ['left', left],
    ['right', right],
  ] as const) {
    ground.addTile(id, [mesh(g)]);
    water.addTile(id, waterTrianglesFromMeshes([mesh(g)]));
  }
  for (const [x, y] of [
    [-0.001, 1],
    [0, 3],
    [0.001, 3],
  ] as const) {
    expect(ground.heightAt(x, -16)).toBe(y);
    expect(water.surfaceAt(x, -16)).toBe(y);
  }
  const saved = ground.captureTile!('right');
  const replace = ground.stageTile('right', []);
  expect(ground.heightAt(0, -16)).toBe(3);
  replace();
  water.removeTile('right');
  expect(ground.heightAt(0, -16)).toBe(1);
  expect(water.surfaceAt(0, -16)).toBe(1);
  ground.installPreparedTile!('right', saved);
  expect(ground.heightAt(0, -16)).toBe(3);
});

for (const kind of ['ground', 'water'] as const) {
  for (const field of ['refs', 'overflow'] as const) {
    for (const row of [
      [0, 0xffffffff, 2],
      [0, 2, 1, 3],
      [0, 0, 2],
    ]) {
      test(`live ${kind} rejects corrupt ${field} [${row}] before replacement`, () => {
        const size = field === 'refs' ? 2 : 1e6;
        const faces = row.map((_, i) => ({
          positions: [0, i, 0, size, i, 0, 0, i, size],
          indices: [0, 1, 2],
        }));
        const index = kind === 'ground' ? createSurfaceIndex() : createWaterField();
        const tile =
          kind === 'ground' ? buildGroundTile(faces)! : buildWaterTile(waterTriangles(faces))!;
        index.installPreparedTile!('a', tile);
        expect(tile[field].length).toBe(row.length);
        const bad = { ...tile, [field]: Uint32Array.from(row) };
        expect(() => index.installPreparedTile!('a', bad)).toThrow(TypeError);
        expect(index.captureTile!('a')).toBe(tile);
        expect('heightAt' in index ? index.heightAt(0, 0) : index.surfaceAt(0, 0)).toBe(
          row.length - 1,
        );
      });
    }
  }
}

test('staged publication and rollback reuse validated arrays without scanning them', () => {
  for (const [index, tile] of [
    [createSurfaceIndex(), buildGroundTile([geometry])!],
    [createWaterField(), buildWaterTile(soup)!],
  ] as const) {
    let publishing = false;
    const triangles = new Proxy(tile.triangles, {
      get(target, key) {
        if (key !== 'length') throw new Error('geometry scan');
        return target.length;
      },
    });
    const guarded = new Proxy(
      { ...tile, triangles },
      {
        get(target, key, receiver) {
          if (publishing && ['keys', 'offsets', 'refs', 'overflow'].includes(String(key)))
            throw new Error('grid accessed during swap');
          return Reflect.get(target, key, receiver);
        },
      },
    );
    const publish = index.stagePreparedTile!('a', guarded);
    expect(index.captureTile!('a')).toBeNull();
    publishing = true;
    expect<unknown>(publish()).toEqual('heightAt' in index ? tile.bounds : undefined);
    publishing = false;
    const restore = index.stagePreparedTile!('a', index.captureTile!('a'));
    const remove = index.stagePreparedTile!('a', null);
    expect(index.captureTile!('a')).toBe(guarded);
    publishing = true;
    for (let i = 0; i < 2; i++) {
      expect<unknown>(remove()).toBe('heightAt' in index ? null : undefined);
      expect(index.captureTile!('a')).toBeNull();
      restore();
      expect(index.captureTile!('a')).toBe(guarded);
      if ('triangleCount' in index) expect(index.triangleCount()).toBe(1);
    }
  }
});

for (const kind of ['ground', 'water'] as const) {
  function face(x: number, size: number, y: number) {
    return { positions: [x, y, 0, x + size, y, 0, x, y, size], indices: [0, 1, 2] };
  }
  function prepare(...faces: SurfaceGeometry[]) {
    return kind === 'ground' ? buildGroundTile(faces)! : buildWaterTile(waterTriangles(faces))!;
  }
  for (const defect of [
    'missing cross-cell coverage',
    'indexed overflow',
    'overflow replacing a face',
  ]) {
    test(`${kind} staging rejects ${defect} before replacement`, () => {
      const index = kind === 'ground' ? createSurfaceIndex() : createWaterField();
      const height = () => ('heightAt' in index ? index.heightAt(65, 1) : index.surfaceAt(65, 1));
      const old = prepare(face(0, 4, 1), face(64, 4, 2));
      expect(old.offsets).toEqual(Uint32Array.of(0, 1, 2));
      expect(old.refs).toEqual(Uint32Array.of(0, 1));
      index.stagePreparedTile!('a', old)();
      const overlap = defect !== 'missing cross-cell coverage';
      const bad = overlap ? prepare(face(0, 128, 3), face(256, 1e6, 4)) : structuredClone(old);
      if (defect === 'overflow replacing a face') bad.refs.fill(1);
      else bad.refs[1] = overlap ? 1 : 0;
      expect(() => index.stagePreparedTile!('a', bad)).toThrow(TypeError);
      expect(index.captureTile!('a')).toBe(old);
      expect(height()).toBe(2);
      index.clear();
      expect(height()).toBeNull();
    });
  }
  test(`${kind} staging permits repeated cell references alongside distinct overflow`, () => {
    const index = kind === 'ground' ? createSurfaceIndex() : createWaterField();
    const tile = prepare(face(0, 128, 3), face(256, 1e6, 4));
    expect(tile.refs.length).toBeGreaterThan(20);
    expect(tile.overflow).toEqual(Uint32Array.of(1));
    const publish = index.stagePreparedTile!('a', tile);
    expect(index.captureTile!('a')).toBeNull();
    publish();
    for (const [x, y] of [
      [0, 3],
      [64, 3],
      [256, 4],
    ] as const)
      expect('heightAt' in index ? index.heightAt(x, 0) : index.surfaceAt(x, 0)).toBe(y);
  });
}
