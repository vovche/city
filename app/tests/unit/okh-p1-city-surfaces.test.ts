import { expect, test } from 'bun:test';
import { stageChangedCitySurfaces, stageCitySurfaces } from '../../src/app/city-surfaces';
import { TileBudget } from '../../src/render/tile-budget';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { WorldJson } from '../../src/app/world-json';
import { createCityTileLoader } from '../../src/app/city-tile';
import { createSurfaceIndex } from '../../src/drive/surface-index';
import { createWaterField, waterTrianglesFromMeshes } from '../../src/drive/water-field';
import { buildGroundTile, buildWaterTile } from '../../src/drive/surface-arrays';
import { loadWorld } from '../../src/render/world';
import type { PreparedTileSurfaces } from '../../src/render/tile-surfaces';

test('city swaps validate layers separately and restore exact owners without geometry reads', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    let empty = false;
    const reads: string[] = [];
    const world = await loadWorld(
      scene,
      {
        chunks: [{ id: 'a', centre: [0, 0], glbUrl: '/near.glb', farUrl: '/far.glb' }],
        glbUrl: '/spawn.glb',
        hash: null,
        json: {
          source: { exporter: 'osm-okhtyrka' },
          spawn: { x: 0, z: 0 },

          render: { chunks: [] },
        } as unknown as WorldJson,
      },
      () => {},
      () => {},
      {
        importMeshes: (async () => ({
          meshes: (empty ? ['wall'] : ['road_concrete', 'water']).map((name, i) => {
            const mesh = MeshBuilder.CreateGround(
              'static/outdoor/' + name,
              { width: 4, height: 4 },
              scene,
            );
            mesh.position.y = i + 1;
            mesh.material = new StandardMaterial(name, scene);
            mesh.material.forceCompilationAsync = async () => {};
            mesh.isReady = () => true;
            const read = mesh.getVerticesData.bind(mesh);
            mesh.getVerticesData = (...args) => {
              reads.push(name);
              return read(...args);
            };
            return mesh;
          }),
        })) as never,
      },
    );
    const ground = createSurfaceIndex(),
      water = createWaterField();
    let activeWater = water;
    let changeField = false;
    let failInstall = false;
    const stageWater = water.stagePreparedTile!;
    water.stagePreparedTile = (id, tile) => {
      const install = stageWater(id, tile);
      return () => {
        install();
        if (failInstall) {
          failInstall = false;
          throw Error('water changed before failure');
        }
      };
    };
    let malformed = false,
      mismatch = false,
      fail = false,
      current = true,
      cancel = false;
    let plan!: PreparedTileSurfaces;
    const loadChunk = world.loadCityChunk!;
    world.loadCityChunk = (id, variant, options) =>
      loadChunk(id, variant, {
        ...options,
        async prepare(context) {
          const signature = (name: string) => {
            const mesh = context.tile.staticMeshes.find(m => m.material?.name === name);
            return {
              triangleCount: mesh ? 2 : 0,
              members: mesh
                ? [
                    {
                      name: mesh.name,
                      material: name,
                      vertices: 4,
                      indices: 6,
                      batchTile: null,
                      world: Array.from(mesh.computeWorldMatrix(true).m),
                    },
                  ]
                : [],
            };
          };
          const square = (y: number) =>
            new Float32Array([-2, y, -2, 2, y, -2, 2, y, 2, -2, y, -2, 2, y, 2, -2, y, 2]);
          plan = {
            ground: empty
              ? null
              : buildGroundTile([{ positions: square(1), indices: [0, 1, 2, 3, 4, 5] }]),
            water: empty ? null : buildWaterTile(square(2)),
            groundSignature: signature('road_concrete'),
            waterSignature: signature('water'),
          };
          if (malformed) plan.water!.offsets = new Uint32Array();
          if (mismatch) plan.groundSignature.members[0]!.vertices++;
          const install = await options.prepare({ ...context, preparedSurfaces: plan });
          if (cancel) current = false;
          if (changeField) activeWater = createWaterField();
          return install;
        },
      });
    const load = createCityTileLoader({
      scene,
      loaded: world,
      surfaceIndex: ground,
      warmupBudgetMs: () => 4,
      quality: () => 'medium',
      lighting: { removeShadows() {}, setShadows() {} },
      shadowCasters: m => m,
      treesActive: () => false,
      drive: () => ({ waterField: activeWater, parkedMask: null, parkedCars: null }),
      onChunkMeshes() {
        if (fail) throw Error('after installation');
      },
    });
    const swap = (variant: 'near' | 'far') => load('a', variant, () => current);
    expect(await swap('far')).toBe(true);
    expect(reads).toEqual([]);
    const previous = plan;
    const owner = world.chunkMeshes.get('a');
    function unchanged() {
      expect(ground.captureTile!('a')).toBe(previous.ground);
      expect(water.captureTile!('a')).toBe(previous.water);
      expect(world.chunkMeshes.get('a')).toBe(owner);
      expect(reads).toEqual([]);
    }
    unchanged();
    cancel = true;
    expect(await swap('near')).toBe('superseded');
    unchanged();
    current = true;
    cancel = false;
    changeField = true;
    expect(await swap('near')).toBe('superseded');
    expect(activeWater.triangleCount()).toBe(0);
    unchanged();
    activeWater = water;
    changeField = false;
    failInstall = true;
    expect(await swap('near')).toBe(false);
    expect(failInstall).toBe(false);
    unchanged();
    fail = true;
    expect(await swap('near')).toBe(false);
    unchanged();
    fail = false;
    malformed = true;
    expect(await swap('near')).toBe(true);
    expect(reads).toEqual(['water']);
    expect(ground.captureTile!('a')).toBe(plan.ground);
    expect(water.surfaceAt(0, 0)).toBe(2);
    malformed = false;
    mismatch = true;
    expect(await swap('far')).toBe(true);
    expect(reads).toEqual(['water', 'road_concrete']);
    expect(water.captureTile!('a')).toBe(plan.water);
    expect(ground.heightAt(0, 0)).toBe(1);
    mismatch = false;
    empty = true;
    expect(await swap('near')).toBe(true);
    expect(ground.heightAt(0, 0)).toBeNull();
    expect(water.triangleCount()).toBe(0);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

function plane(scene: Scene, name: string, x: number, y: number) {
  const mesh = MeshBuilder.CreateGround(name, { width: 4, height: 4 }, scene);
  mesh.position.set(x, y, 0);
  mesh.material = new StandardMaterial(name, scene);
  return mesh;
}

for (const count of [0, 2, 4]) {
  test(`water descriptor with ${count} faces must account for both indexed meshes`, async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const wet = [plane(scene, 'water', 0, 1), plane(scene, 'water', 10, 2)];
      wet[1]!.setIndices([0, 1, 2, 0, 0, 0]);
      const members = wet.map(mesh => ({
        name: mesh.name,
        material: mesh.material!.name,
        batchTile: null,
        vertices: mesh.getTotalVertices(),
        indices: mesh.getTotalIndices(),
        world: Array.from(mesh.computeWorldMatrix(true).m),
      }));
      const triangles = waterTrianglesFromMeshes(wet);
      let reads = 0;
      for (const mesh of wet) {
        const read = mesh.getVerticesData.bind(mesh);
        mesh.getVerticesData = (...args) => {
          reads++;
          return read(...args);
        };
      }
      const water = createWaterField();
      const staged = await stageCitySurfaces(
        'a',
        wet,
        {
          ground: null,
          groundSignature: { members: [], triangleCount: 0 },
          water: buildWaterTile(triangles.slice(0, count * 9)),
          waterSignature: { members, triangleCount: count },
        },
        createSurfaceIndex(),
        () => water,
        new TileBudget(scene),
      );
      expect(staged.ground.direct).toBe(true);
      staged.water!.install();
      expect(water.surfaceAt(0, 0)).toBe(1);
      expect(water.triangleCount()).toBe(4);
      expect(staged.water!.direct).toBe(count === 4);
      expect(reads).toBe(count === 4 ? 0 : 2);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
}

test('changed city surfaces validate every water grid before publishing either layer', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const ground = createSurfaceIndex(),
      water = createWaterField();
    const tiles = (y: number) =>
      [0, 10].map(x => ({
        id: String(x),
        meshes: [plane(scene, 'road_concrete', x, y), plane(scene, 'water', x, y + 1)],
      }));
    for (const { id, meshes } of tiles(1)) {
      ground.addTile(id, meshes);
      water.addTile(id, waterTrianglesFromMeshes(meshes));
    }
    const verify = (y: number) => {
      for (const x of [0, 10]) {
        expect(ground.heightAt(x, 0)).toBe(y);
        expect(water.surfaceAt(x, 0)).toBe(y + 1);
      }
    };
    const bad = tiles(3);
    bad[1]!.meshes[1]!.position.y = NaN;
    expect(() => stageChangedCitySurfaces(bad, ground, water)).toThrow(RangeError);
    verify(1);
    const next = tiles(5);
    const install = stageChangedCitySurfaces(next, ground, water);
    water.addTile = () => {
      throw Error('late water grid build');
    };
    for (const { meshes } of next)
      for (const mesh of meshes)
        mesh.getVerticesData = () => {
          throw Error('late geometry read');
        };
    verify(1);
    install();
    verify(5);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
