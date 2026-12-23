import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Scene } from '@babylonjs/core/scene';
import {
  createLighting,
  filterCityShadowCasters,
  isFlatGroundMesh,
  isTreeCanopyMesh,
} from '../../src/render/lighting';
import { mergeOutdoorBatches, type BatchableWorld } from '../../src/render/outdoor-batches';

const supported = Object.getOwnPropertyDescriptor(CascadedShadowGenerator, 'IsSupported');

beforeAll(() => {
  // NullEngine has no GL: stand-ins so the cascade generator can be created in a unit test.
  Object.defineProperty(CascadedShadowGenerator, 'IsSupported', {
    get: () => true,
    configurable: true,
  });
});
afterAll(() => {
  if (supported) Object.defineProperty(CascadedShadowGenerator, 'IsSupported', supported);
});

function build() {
  const engine = new NullEngine();
  (engine as unknown as { _gl: unknown })._gl = new Proxy(
    {},
    { get: (_t, key) => (/^[A-Z_0-9]+$/.test(String(key)) ? 1 : () => ({})) },
  );
  const scene = new Scene(engine);
  scene.activeCamera = new FreeCamera('cam', new Vector3(0, 3, 0), scene);
  const lighting = createLighting(scene);
  const mesh = (name: string, materialName: string): Mesh => {
    const m = new Mesh(name, scene);
    m.material = new StandardMaterial(materialName, scene);
    return m;
  };
  return { scene, lighting, mesh };
}

describe('tree crowns do not cast sun shadows', () => {
  test('isTreeCanopyMesh sees exporter material and mesh names, sub-materials included', () => {
    const { scene, mesh } = build();
    try {
      expect(isTreeCanopyMesh(mesh('a', 'tree_canopy_a'))).toBe(true);
      expect(isTreeCanopyMesh(mesh('static/okhtyrka/tree_canopy_b', 'plain'))).toBe(true);
      // W4 photo-card crowns: recognised by material and by mesh name alike.
      expect(isTreeCanopyMesh(mesh('cards', 'foliage_tree'))).toBe(true);
      expect(isTreeCanopyMesh(mesh('static/okhtyrka/foliage_tree', 'plain'))).toBe(true);
      const stamped = mesh('outdoor/batch/c0_0/0', 'outdoor-batch/x');
      stamped.metadata = { treeCanopy: true };
      expect(isTreeCanopyMesh(stamped)).toBe(true);
      expect(isTreeCanopyMesh(mesh('trunk', 'tree_trunk'))).toBe(false);
      expect(isTreeCanopyMesh(mesh('birch', 'tree_birch'))).toBe(false);
      expect(isTreeCanopyMesh(mesh('house', 'house_brick_red'))).toBe(false);

      const multi = new Mesh('multi', scene);
      const mm = new MultiMaterial('mm', scene);
      mm.subMaterials.push(new StandardMaterial('tree_canopy_c', scene));
      multi.material = mm;
      expect(isTreeCanopyMesh(multi)).toBe(true);
    } finally {
      scene.dispose();
    }
  });

  test('setShadows keeps canopies out of the caster list but lets trunks and houses cast', () => {
    const { scene, lighting, mesh } = build();
    try {
      const canopy = mesh('static/okhtyrka/tree_canopy_a', 'tree_canopy_a');
      const trunk = mesh('static/okhtyrka/tree_trunk', 'tree_trunk');
      const gifted = mesh('gifted', 'tree_canopy');
      const house = mesh('house', 'house_brick_red');
      const road = mesh('road', 'road_major');
      const all = [canopy, trunk, gifted, house, road];

      lighting.setShadows(true, all, all);

      const generator = lighting.sun.getShadowGenerator();
      expect(generator).not.toBeNull();
      const casters = generator!.getShadowMap()!.renderList!;
      expect(casters).toContain(house);
      expect(casters).toContain(trunk);
      expect(casters).toContain(road);
      expect(casters).not.toContain(canopy);
      expect(casters).not.toContain(gifted);
      // excluded from casting, not from receiving
      expect(canopy.receiveShadows).toBe(true);
      expect(house.receiveShadows).toBe(true);
    } finally {
      scene.dispose();
    }
  });

  test('crowns merged through mergeOutdoorBatches stay out of the casters', () => {
    const { scene, lighting } = build();
    try {
      const box = (name: string, materialName: string, x: number): Mesh => {
        const m = CreateBox(name, { size: 2 }, scene);
        m.position.set(x, 0, 0);
        m.material = new StandardMaterial(materialName, scene);
        return m;
      };
      const meshes = [
        box('static/vegetation/c0_0/tree_canopy_a-1', 'tree_canopy_a', 0),
        box('static/vegetation/c0_0/tree_canopy_a-2', 'tree_canopy_a', 5),
        box('static/vegetation/c0_0/foliage_tree-1', 'foliage_tree', 10),
        box('static/vegetation/c0_0/tree_trunk-1', 'tree_trunk', 20),
        box('static/vegetation/c0_0/tree_trunk-2', 'tree_trunk', 25),
      ];
      const world: BatchableWorld = {
        staticMeshes: [...meshes],
        outdoorMeshes: [...meshes],
        outdoorRevision: 0,
      };

      // The production order: merge first, then register casters over every static mesh.
      const stats = mergeOutdoorBatches(scene, world);
      expect(stats.merged).toBe(5);
      expect(stats.batches).toBe(2);
      const canopyBatch = world.staticMeshes.find(m => isTreeCanopyMesh(m));
      const trunkBatch = world.staticMeshes.find(m => m !== canopyBatch);
      expect(canopyBatch).toBeDefined();
      expect(trunkBatch).toBeDefined();
      expect(canopyBatch!.name).toContain('tree_canopy');
      expect(canopyBatch!.material!.name).toMatch(/^tree_canopy/);
      expect((canopyBatch!.metadata as { treeCanopy?: unknown }).treeCanopy).toBe(true);

      lighting.setShadows(true, world.staticMeshes, world.staticMeshes);
      const casters = lighting.sun.getShadowGenerator()!.getShadowMap()!.renderList!;
      expect(casters).toContain(trunkBatch!);
      expect(casters).not.toContain(canopyBatch!);
      expect(canopyBatch!.receiveShadows).toBe(true);
    } finally {
      scene.dispose();
    }
  });

  test('a caller-side caster filter composes: buildings cast on their own', () => {
    const { scene, lighting, mesh } = build();
    try {
      const canopy = mesh('canopy', 'tree_canopy_d');
      const house = mesh('house', 'panel_9');
      lighting.setShadows(true, [canopy, house], [house]);
      const casters = lighting.sun.getShadowGenerator()!.getShadowMap()!.renderList!;
      expect(casters).toEqual([house]);
    } finally {
      scene.dispose();
    }
  });
});

describe('flat ground overlays do not cast city shadows', () => {
  test('isFlatGroundMesh recognises roads, overlays, water, sky and ground batches', () => {
    const { scene, mesh } = build();
    try {
      expect(isFlatGroundMesh(mesh('road_major', 'plain'))).toBe(true);
      expect(isFlatGroundMesh(mesh('street', 'sidewalk'))).toBe(true);
      expect(isFlatGroundMesh(mesh('terrain', 'plain'))).toBe(true);
      expect(isFlatGroundMesh(mesh('ground_sand', 'plain'))).toBe(true);
      expect(isFlatGroundMesh(mesh('water', 'plain'))).toBe(true);
      expect(isFlatGroundMesh(mesh('city-sky', 'city-sky-mat'))).toBe(true);
      expect(
        isFlatGroundMesh(mesh('outdoor/batch/c0_0/0', 'outdoor-batch/[ground:asphalt-road]/a')),
      ).toBe(true);
      expect(isFlatGroundMesh(mesh('outdoor/batch/c0_0/1', 'outdoor-batch/[ground:none]/a'))).toBe(
        false,
      );
      expect(isFlatGroundMesh(mesh('house', 'house_brick_red'))).toBe(false);
      expect(isFlatGroundMesh(mesh('fence', 'fence_wood'))).toBe(false);
      const tree = mesh('volumetric_tree_1', 'tree_canopy_a');
      tree.metadata = { volumetricTree: true };
      expect(isFlatGroundMesh(tree)).toBe(false);
      expect(isTreeCanopyMesh(tree)).toBe(false);
    } finally {
      scene.dispose();
    }
  });

  test('filterCityShadowCasters drops flat ground and legacy crowns but keeps volumetric trees', () => {
    const { scene, mesh } = build();
    try {
      const house = mesh('house', 'house_brick_red');
      const roof = mesh('roof', 'roof_tin');
      const fence = mesh('fence', 'fence_wood');
      const trunk = mesh('tree_trunk', 'tree_trunk');
      const canopy = mesh('tree_canopy_a', 'tree_canopy_a');
      const road = mesh('road_major', 'road_major');
      const sidewalk = mesh('street', 'sidewalk');
      const water = mesh('water', 'water');
      const volumetric = mesh('volumetric_tree_1', 'tree_canopy_c');
      volumetric.metadata = { volumetricTree: true };
      const all = [house, roof, fence, trunk, canopy, road, sidewalk, water, volumetric];
      expect(filterCityShadowCasters(all)).toEqual([house, roof, fence, trunk, volumetric]);
    } finally {
      scene.dispose();
    }
  });

  test('medium shadow quality uses 2 cascades at 1024 and caches idle draws', () => {
    const { scene, lighting, mesh } = build();
    try {
      const house = mesh('house', 'house_brick_red');
      lighting.setShadowQuality('medium');
      lighting.setShadows(true, [house], [house]);
      const generator = lighting.sun.getShadowGenerator() as CascadedShadowGenerator | null;
      expect(generator).not.toBeNull();
      expect(generator!.numCascades).toBe(2);
      expect(generator!.mapSize).toBe(1024);
      expect(generator!.stabilizeCascades).toBe(true);
      expect(generator!.freezeShadowCastersBoundingInfo).toBe(true);
      const map = generator!.getShadowMap()!;
      const position = new Vector3(0, 3, 0);
      lighting.updateShadowCache(position, 0, false, 1);
      expect(map.refreshRate).toBe(0);
      lighting.updateShadowCache(position, 0, true, 1);
      expect(map.refreshRate).toBe(2);
      lighting.updateShadowCache(position, 0, false, 1);
      expect(map.refreshRate).toBe(0);
      lighting.setShadowQuality('high');
      const high = lighting.sun.getShadowGenerator() as CascadedShadowGenerator | null;
      expect(high).not.toBeNull();
      expect(high!.numCascades).toBe(3);
      expect(high!.mapSize).toBe(2048);
      expect(high!.getShadowMap()!.renderList).toContain(house);
    } finally {
      scene.dispose();
    }
  });
});
