// Review 51be1fd, blocker B1: a merged outdoor batch is named
// `[tree_canopy/]outdoor-batch/[[ground:x]/]<source>/<key>`, so the city-view palette must classify
// it by <source>. Substring rules on the whole name made "outdoor-batch" match "door" and painted
// every untagged batch (cars, lamps, poles, signs, wires, rails) as glass.
import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Scene } from '@babylonjs/core/scene';
import { VIEW_CATEGORY, cityViewLook, cityViewLookFor } from '../../src/render/city-view';
import { CITY_VIEW_DEFINE, CityViewPlugin } from '../../src/render/city-view-plugin';
import { groundFamily } from '../../src/render/ground-plugin';
import { mergeOutdoorBatches, type BatchableWorld } from '../../src/render/outdoor-batches';
import packageNames from '../fixtures/okhtyrka-material-names.json';

/** A real batch key tail (outdoor-batches.ts `group.key`), kept realistic on purpose. */
const KEY = 't14_14|plain|buildings|none|-|-|0|0.4000|0|1|0|0|0|0|1';

/** The batch material name outdoor-batches.ts gives a merged group of `source`. */
function batchName(source: string): string {
  const family = groundFamily(source, '');
  const tag = family !== 'none' ? `[ground:${family}]/` : '';
  return `outdoor-batch/${tag}${source}/${KEY}`;
}

describe('city views — batch names classify like their source material (B1)', () => {
  test('every package material: outdoor-batch/<name>/key looks exactly like <name>', () => {
    expect(packageNames.materials.length).toBeGreaterThan(400);
    const mismatches: string[] = [];
    for (const name of packageNames.materials) {
      const batch = batchName(name);
      const plain = cityViewLook(name, groundFamily(name, ''));
      const merged = cityViewLook(batch, groundFamily(batch, ''));
      if (JSON.stringify(plain) !== JSON.stringify(merged))
        mismatches.push(`${name}: ${JSON.stringify(plain)} vs ${JSON.stringify(merged)}`);
    }
    expect(mismatches).toEqual([]);
  });

  test('crown batches are foliage whatever their source material is called', () => {
    for (const name of ['tree_canopy_b', 'colour-27ae60-83', 'kit_atlas']) {
      expect(cityViewLook(`tree_canopy/outdoor-batch/${name}/${KEY}`).category).toBe(
        VIEW_CATEGORY.tree,
      );
    }
  });

  test('cars, lamps, poles, signs, shelters, wires, rails, sidewalks and ground are not glass', () => {
    const sources = [
      'car_beige',
      'car_white',
      'car_tyre',
      'lamp_pole',
      'lamp_head',
      'pole_concrete',
      'pole_wood',
      'sign_face',
      'sign_pole',
      'shop_sign',
      'bus_shelter',
      'wire',
      'rail_metal',
      'rail_sleeper',
      'sidewalk',
      'ground_grass_0',
      'road_minor',
      'bench_metal',
      'traffic_pole',
    ];
    for (const source of sources) {
      for (const name of [source, batchName(source)]) {
        const look = cityViewLook(name, groundFamily(name, ''));
        expect({ name, glass: look.category === VIEW_CATEGORY.glass }).toEqual({
          name,
          glass: false,
        });
      }
    }
    expect(cityViewLook(batchName('sidewalk'), 'paving').category).toBe(VIEW_CATEGORY.paving);
    expect(cityViewLook(batchName('terrain'), 'zone').category).toBe(VIEW_CATEGORY.ground);
  });

  test('production boundary: merged batch materials reach the plugin with their source look', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const sources = ['car_beige', 'lamp_pole', 'pole_concrete', 'sign_face', 'sidewalk', 'wire'];
      const meshes: AbstractMesh[] = [];
      // One exporter bucket per source: untextured materials of one layer share a tile batch.
      for (const [bucket, source] of sources.entries()) {
        for (const suffix of ['a', 'b']) {
          const name = `static/okhtyrka/c${bucket}_0/${source}-${suffix}`;
          const mesh = CreateBox(name, { size: 1 }, scene);
          const material = new StandardMaterial(source, scene);
          material.diffuseColor = new Color3(0.5, 0.5, 0.5);
          mesh.material = material;
          meshes.push(mesh);
        }
      }
      const world: BatchableWorld = {
        staticMeshes: [...meshes],
        outdoorMeshes: [...meshes],
        outdoorRevision: 0,
      };
      const stats = mergeOutdoorBatches(scene, world);
      expect(stats.batches).toBe(sources.length);
      const seen = new Set<string>();
      for (const batch of world.outdoorMeshes) {
        const material = batch.material as StandardMaterial;
        const source = sources.find(name => material.name.includes(`/${name}/`));
        expect(source).toBeDefined();
        seen.add(source!);
        const plugin = new CityViewPlugin(material);
        const defines: Record<string, unknown> = {};
        plugin.prepareDefines(defines);
        expect(defines[CITY_VIEW_DEFINE]).toBe(true);
        const look = cityViewLookFor(material);
        expect({ source, glass: look.category === VIEW_CATEGORY.glass }).toEqual({
          source,
          glass: false,
        });
        expect(look).toEqual(cityViewLook(source!, groundFamily(source!, '')));
      }
      expect([...seen].sort()).toEqual([...sources].sort());
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
