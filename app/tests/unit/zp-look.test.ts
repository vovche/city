import { afterEach, describe, expect, test } from 'bun:test';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TREE_SPECIES } from '../../src/render/volumetric-trees';
import { createZpLook, zpFeatures } from '../../src/app/zp-look';
import { boxMesh, build, resetZpLook } from './zp-look.fixture';

afterEach(resetZpLook);

describe('ZP feature gating', () => {
  test('?zp=0 turns every feature off', () => {
    expect(zpFeatures(false, 'high')).toEqual({
      postProcess: false,
      waterSsr: false,
      probe: false,
      ground: false,
      windowAtlas: false,
      trees: false,
      shadows: false,
    });
    expect(zpFeatures(false, 'medium')).toEqual(zpFeatures(false, 'low'));
    expect(zpFeatures(false, 'low').trees).toBe(false);
  });

  test('low keeps only trees; medium keeps the cheap material/tree/shadow work; high enables all', () => {
    expect(zpFeatures(true, 'low')).toEqual({
      postProcess: false,
      waterSsr: false,
      probe: false,
      ground: false,
      windowAtlas: false,
      trees: true,
      shadows: false,
    });
    expect(zpFeatures(true, 'medium')).toEqual({
      postProcess: false,
      waterSsr: false,
      probe: false,
      ground: true,
      windowAtlas: true,
      trees: true,
      shadows: true,
    });
    expect(zpFeatures(true, 'high')).toEqual({
      postProcess: true,
      waterSsr: true,
      probe: true,
      ground: true,
      windowAtlas: true,
      trees: true,
      shadows: true,
    });
  });
});

describe('ZP look wiring', () => {
  test('the page renderer never allocates the classic window room atlas', () => {
    const holder = build();
    try {
      const look = createZpLook({
        scene: holder.scene,
        lighting: holder.lighting,
        enabled: true,
        pages: true,
        quality: 'high',
        getWorld: () => holder.world,
      });
      look.prepare();
      look.setQuality('low');
      look.setQuality('high');
      expect(look.state().features.windowAtlas).toBe(false);
      expect(holder.scene.textures.some(t => t.name === 'window-room-atlas')).toBe(false);
      look.dispose();
    } finally {
      holder.dispose();
    }
  });

  test('?zp=0 does nothing: no tree replacement, no post-process, legacy meshes untouched', async () => {
    const holder = build();
    try {
      const legacy = boxMesh(
        holder.scene,
        'static/okhtyrka/tree_canopy_a',
        'tree_canopy_a',
        0,
        4,
        0,
        2,
        3,
        2,
      );
      holder.world.staticMeshes.push(legacy);
      const zp = createZpLook({
        scene: holder.scene,
        lighting: holder.lighting,
        enabled: false,
        quality: 'high',
        getWorld: () => holder.world,
      });
      zp.prepare();
      await zp.onWorldLoaded(holder.world, holder.source);
      zp.setQuality('high');
      zp.update();
      expect(legacy.isEnabled()).toBe(true);
      expect(
        holder.scene.meshes.some(m => (m.metadata as { volumetricTree?: boolean })?.volumetricTree),
      ).toBe(false);
      expect(zp.state()).toMatchObject({
        supported: false,
        mode: 'off',
        trees: 0,
        postProcess: false,
      });
      zp.dispose();
    } finally {
      holder.dispose();
    }
  });

  test('okhtyrka uses trees.json when present, hides legacy trees and enables high look', async () => {
    const holder = build();
    try {
      const legacy = boxMesh(
        holder.scene,
        'static/okhtyrka/tree_canopy_a',
        'tree_canopy_a',
        0,
        4,
        0,
        2,
        3,
        2,
      );
      holder.world.staticMeshes.push(legacy);
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            format: 'bell-trees',
            version: 1,
            species: [...TREE_SPECIES],
            trees: [
              [5, 0, 7, 1, 1, 0],
              [5.5, 0, 7.5, 1.1, 1, 0.2],
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )) as unknown as typeof fetch;
      const zp = createZpLook({
        scene: holder.scene,
        lighting: holder.lighting,
        enabled: true,
        quality: 'high',
        getWorld: () => holder.world,
      });
      zp.prepare();
      await zp.onWorldLoaded(holder.world, holder.source);
      zp.setQuality('high');
      zp.update();
      expect(legacy.isEnabled()).toBe(false);
      expect(zp.state().mode).toBe('manifest');
      expect(zp.state().trees).toBe(2);
      expect(zp.state().postProcess).toBe(true);
      expect(holder.scene.textures.filter(t => t.name === 'window-room-atlas')).toHaveLength(1);
      expect(zp.state().features).toMatchObject({
        postProcess: true,
        waterSsr: true,
        probe: true,
        ground: true,
        windowAtlas: true,
        trees: true,
        shadows: true,
      });
      const oaks = holder.scene.getMeshByName('volumetric-trees/crown/oak/0_0') as Mesh | null;
      expect(oaks?.thinInstanceCount).toBe(2);
      zp.dispose();
    } finally {
      holder.dispose();
    }
  });
});
