import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Scene } from '@babylonjs/core/scene';
import { TREE_FOG_PLUGIN_NAME, treeFogFactor } from '../../src/render/tree-fog-plugin';
import { createCityTreeSystem, TREE_SPECIES } from '../../src/render/volumetric-trees';
import { ZP_GROUND_CHROMA } from '../../src/render/zp-ground-plugin';

function withScene(run: (scene: Scene) => void): void {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    run(scene);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}

describe('ZP look v2 fixes', () => {
  test('tree fog factor follows the scene fog law per mode', () => {
    expect(treeFogFactor(Scene.FOGMODE_NONE, 0, 100, 0.01, 500)).toBe(1);
    expect(treeFogFactor(Scene.FOGMODE_LINEAR, 100, 200, 0, 50)).toBe(1);
    expect(treeFogFactor(Scene.FOGMODE_LINEAR, 100, 200, 0, 250)).toBe(0);
    expect(treeFogFactor(Scene.FOGMODE_EXP2, 0, 0, 0.001, 1000)).toBeCloseTo(Math.exp(-1), 6);
    expect(treeFogFactor(Scene.FOGMODE_EXP, 0, 0, 0.001, 1000)).toBeCloseTo(Math.exp(-1), 6);
  });

  test('asphalt detail keeps no photo hue (stays neutral grey)', () => {
    expect(ZP_GROUND_CHROMA.asphalt).toBe(0);
    for (const value of Object.values(ZP_GROUND_CHROMA)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(0.5);
    }
  });

  test('tree materials own their fog (gamma-space plugin, PBR fog off)', () => {
    withScene(scene => {
      const system = createCityTreeSystem(scene, {
        format: 'bell-trees',
        version: 1,
        species: [...TREE_SPECIES],
        trees: [[0, 0, 0, 1, 1, 0]],
      });
      const materials = system.shadowCasters().map(m => m.material as PBRMaterial);
      expect(materials.length).toBe(2);
      for (const material of materials) {
        expect(material.fogEnabled).toBe(false);
        expect(material.pluginManager?.getPlugin(TREE_FOG_PLUGIN_NAME)).not.toBeNull();
      }
      system.dispose();
    });
  });

  test('a sector the camera stands in stays on even when its trees cluster far away', () => {
    withScene(scene => {
      // One 1024 m sector: trees in its far corner and one tree right at the camera.
      const rows: [number, number, number, number, number, number][] = [];
      for (let i = 0; i < 20; i++) rows.push([1000, 0, 1000 + i * 0.5, 1, 1, 0]);
      rows.push([10, 0, 10, 1, 1, 0]);
      const system = createCityTreeSystem(
        scene,
        { format: 'bell-trees', version: 1, species: [...TREE_SPECIES], trees: rows },
        { sectorM: 1024, activeDistanceM: { high: 300 } },
      );
      system.setQuality('high');
      system.setCameraPos(0, 0);
      for (const mesh of system.shadowCasters()) expect(mesh.isEnabled()).toBe(true);
      system.setCameraPos(-2000, -2000);
      for (const mesh of system.shadowCasters()) expect(mesh.isEnabled()).toBe(false);
      system.dispose();
    });
  });
});

describe('lazy tree sectors', () => {
  test('only in-range sectors become meshes; far ones are disposed again', () => {
    withScene(scene => {
      const rows: [number, number, number, number, number, number][] = [
        [10, 0, 10, 1, 1, 0],
        [5000, 0, 5000, 1, 1, 0],
        [9000, 0, 0, 1, 0, 0],
      ];
      const system = createCityTreeSystem(
        scene,
        { format: 'bell-trees', version: 1, species: [...TREE_SPECIES], trees: rows },
        { sectorM: 1024, activeDistanceM: { high: 500 }, lazy: true },
      );
      expect(system.shadowCasters().length).toBe(0);
      expect(system.treeCount()).toBe(3);
      system.setCameraPos(0, 0);
      system.setQuality('high');
      expect(system.shadowCasters().length).toBe(2);
      system.setCameraPos(5000, 5000);
      for (let i = 0; i < 4; i++) system.update();
      const names = system.shadowCasters().map(m => m.name);
      expect(names).toContain('volumetric-trees/crown/oak/4_4');
      expect(names.some(n => n.endsWith('/0_0'))).toBe(false);
      const warm = system.warmMeshes();
      expect(warm.length).toBe(TREE_SPECIES.length * 2);
      for (const mesh of warm) mesh.dispose();
      system.dispose();
    });
  });
});
