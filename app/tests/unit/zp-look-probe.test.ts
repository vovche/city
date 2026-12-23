import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { configureCitySky, ensureCitySky } from '../../src/render/city-sky';
import { setWindowNight } from '../../src/render/window-plugin';
import { TileBudget } from '../../src/render/tile-budget';
import { createZpLook } from '../../src/app/zp-look';
import { boxMesh, build, resetZpLook } from './zp-look.fixture';

afterEach(resetZpLook);

// NullEngine omits attaching the cube storage to its render target wrapper.
class CubeNullEngine extends NullEngine {
  override createRenderTargetCubeTexture(
    ...args: Parameters<NullEngine['createRenderTargetCubeTexture']>
  ) {
    const target = super.createRenderTargetCubeTexture(...args);
    target.setTextures(this.getLoadedTexturesCache().at(-1)!);
    return target;
  }

  override generateMipMapsForCubemap(): void {}
}

describe('ZP city probe', () => {
  test('the first city capture contains the configured dome before the first scene render', () => {
    const holder = build();
    const { scene, world } = holder;
    const look = createZpLook({
      scene,
      lighting: holder.lighting,
      enabled: true,
      quality: 'high',
      getWorld: () => world,
    });
    try {
      look.prepare();
      configureCitySky(scene, { graded: true, night: false, exposure: 1, contrast: 1 });
      // The app updates ZP before scene.render(), where classic-look normally builds the sky.
      look.update();
      const list = scene.reflectionProbes[0]?.renderList;
      expect(list?.some(mesh => mesh.name === 'city-sky')).toBe(true);
      scene.render();
      look.update();
      expect(look.state().probeCaptures).toBe(1);
    } finally {
      look.dispose();
      holder.dispose();
    }
  });

  test('parked city probe renders nearby source changes and ignores far tiles', async () => {
    const holder = build([], new CubeNullEngine());
    const { scene, world, lighting } = holder;
    const look = createZpLook({
      scene,
      lighting,
      enabled: true,
      quality: 'high',
      getWorld: () => world,
    });
    let now = 0;
    const clock = spyOn(performance, 'now').mockImplementation(() => now);
    const tick = () => {
      now += 16;
      look.update();
      scene.render();
    };
    try {
      const original = boxMesh(scene, 'building-a', 'wall', 5, 2, 0, 2, 2, 2);
      const next = boxMesh(scene, 'building-b', 'wall', 10, 2, 0, 2, 2, 2);
      const far = boxMesh(scene, 'far-building', 'wall', 500, 2, 0, 2, 2, 2);
      const retained = boxMesh(scene, 'retained', 'wall', -5, 2, 0, 2, 2, 2);
      for (const mesh of [original, next, far, retained]) {
        await mesh.material!.forceCompilationAsync(mesh);
      }
      world.staticMeshes.push(original, retained);
      look.prepare();
      look.update();
      const probe = scene.reflectionProbes[0]!;
      const cube = probe.cubeTexture;
      const faces: number[] = [];
      cube.onAfterRenderObservable.add(face => faces.push(face));
      const sixFaces = [0, 1, 2, 3, 4, 5];
      scene.render();
      expect(faces.splice(0)).toEqual(sixFaces);
      expect(probe.renderList).toEqual([original, retained]);

      // Same array, count, position, sky and night.
      world.staticMeshes[0] = next;
      tick();
      expect(probe.renderList).toEqual([retained]);
      expect(faces).toEqual([]);
      tick();
      expect(faces.splice(0)).toEqual(sixFaces);
      expect(probe.renderList).toEqual([next, retained]);

      world.staticMeshes.push(far);
      world.outdoorRevision++;
      tick();
      tick();
      expect(faces).toEqual([]);
      expect(probe.renderList).toEqual([next, retained]);

      world.staticMeshes = [retained, far];
      next.dispose();
      tick();
      expect(probe.renderList).toEqual([retained]);
      expect(faces).toEqual([]);
      tick();
      expect(faces.splice(0)).toEqual(sixFaces);

      world.staticMeshes.push(original);
      tick();
      tick();
      expect(faces.splice(0)).toEqual(sixFaces);
      expect(probe.renderList).toEqual([retained, original]);
      expect(scene.environmentTexture).toBe(cube);
      expect(look.state().probeCaptures).toBe(4);
      tick();
      expect(faces).toEqual([]);
    } finally {
      clock.mockRestore();
      look.dispose();
      holder.dispose();
    }
  });

  test('hidden tile work delays city faces until idle, with a bounded wait per scene', async () => {
    const holder = build([], new CubeNullEngine());
    const { scene, camera, world, lighting } = holder;
    const other = build();
    const look = createZpLook({
      scene,
      lighting,
      enabled: true,
      quality: 'high',
      getWorld: () => world,
    });
    let now = 0;
    const clock = spyOn(performance, 'now').mockImplementation(() => now);
    const budget = new TileBudget(scene);
    const busy = () =>
      budget.charge(2, ms => {
        now += ms;
      });
    const tick = (ms = 16) => {
      now += ms;
      camera.getViewMatrix(true);
      look.update();
      scene.render();
      other.scene.render();
    };
    try {
      const wall = boxMesh(scene, 'building', 'wall', 5, 2, 0, 2, 2, 2);
      await wall.material!.forceCompilationAsync(wall);
      world.staticMeshes.push(wall);
      look.prepare();
      tick();
      const probe = scene.reflectionProbes[0]!;
      const faces: number[] = [];
      probe.cubeTexture.onAfterRenderObservable.add(face => faces.push(face));
      const sixFaces = [0, 1, 2, 3, 4, 5];
      camera.position.x = 20;
      tick();
      busy();
      tick();
      expect(faces).toEqual([]);
      camera.position.x = 20.25;
      new TileBudget(other.scene).charge(1, ms => {
        now += ms;
      });
      tick(150);
      expect(faces.splice(0)).toEqual(sixFaces);
      expect(probe.position.x).toBe(20.25);

      setWindowNight(scene, true);
      expect(() =>
        budget.charge(2, ms => {
          now += ms;
          throw new Error('failed');
        }),
      ).toThrow('failed');
      tick();
      expect(faces).toEqual([]);
      for (let i = 0; i < 4; i++) {
        busy();
        tick(98);
        expect(faces).toEqual(i === 3 ? sixFaces : []);
      }
    } finally {
      clock.mockRestore();
      look.dispose();
      other.dispose();
      holder.dispose();
    }
  });

  test('city defers a crowded frame, prunes retired sources and reuses the cube across quality', () => {
    const holder = build();
    const { scene, camera, world } = holder;
    const look = createZpLook({
      scene,
      lighting: holder.lighting,
      enabled: true,
      quality: 'high',
      getWorld: () => world,
    });
    const previous = RawTexture.CreateRGBATexture(
      new Uint8Array([255, 255, 255, 255]),
      1,
      1,
      scene,
    );
    scene.environmentTexture = previous;
    scene.environmentIntensity = 0.7;
    let now = 0;
    const clock = spyOn(performance, 'now').mockImplementation(() => now);
    const tick = (ms: number) => {
      now += ms;
      camera.getViewMatrix(true);
      look.update();
      scene.render();
    };
    try {
      const original = boxMesh(scene, 'building-a', 'wall', 0, 2, 0, 2, 2, 2);
      const water = boxMesh(scene, 'pond', 'region_water', 0, 0, 0, 2, 1, 2);
      world.staticMeshes.push(original, water);
      look.prepare();
      tick(16);
      const cube = scene.environmentTexture;
      const reflection = scene.reflectionProbes[0]!;
      expect(cube).toBe(reflection.cubeTexture);
      expect(reflection.renderList).toEqual([original]);
      const dirty = spyOn(scene, 'markAllMaterialsAsDirty');
      try {
        const replacement = boxMesh(scene, 'building-b', 'wall', 10, 2, 0, 2, 2, 2);
        world.staticMeshes[0] = replacement;
        world.outdoorRevision++;
        setWindowNight(scene, true);
        dirty.mockClear();
        tick(16);
        expect(look.state().probeCaptures).toBe(1);
        expect(reflection.renderList).toEqual([]);
        camera.position.x = 20;
        tick(16);
        expect(look.state().probeCaptures).toBe(1);
        tick(16);
        expect(look.state().probeCaptures).toBe(2);
        expect(reflection.position.x).toBe(20);
        expect(reflection.renderList).toEqual([replacement]);
        expect(scene.environmentTexture).toBe(cube);
        expect(dirty).toHaveBeenCalledTimes(0);
      } finally {
        dirty.mockRestore();
      }
      const sky = ensureCitySky(scene);
      tick(16);
      expect(reflection.renderList).toContain(sky);
      expect(look.state().probeCaptures).toBe(3);
      const third = boxMesh(scene, 'building-c', 'wall', 20, 2, 0, 2, 2, 2);
      world.staticMeshes[0] = third;
      tick(16);
      expect(reflection.renderList).toEqual([sky]);
      expect(look.state().probeCaptures).toBe(3);
      setWindowNight(scene, false);
      look.onChunkMeshes(world, [third]);
      tick(16);
      expect(look.state().probeCaptures).toBe(3);
      look.onChunkMeshes(world, [third]);
      tick(383);
      expect(look.state().probeCaptures).toBe(3);
      look.onChunkMeshes(world, [third]);
      tick(1);
      expect(look.state().probeCaptures).toBe(4);
      expect(reflection.renderList).toEqual([third, sky]);
      expect(scene.environmentTexture === cube).toBe(true);

      look.setQuality('medium');
      expect(scene.environmentTexture).toBe(previous);
      expect(scene.environmentIntensity).toBe(0.7);
      expect(reflection.renderList).toEqual([]);
      look.setQuality('high');
      tick(16);
      expect(scene.environmentTexture).toBe(cube);
      expect(look.state().probeCaptures).toBe(5);
      expect(scene.reflectionProbes).toEqual([reflection]);
      look.dispose();
      expect(scene.environmentTexture).toBe(previous);
      expect(scene.reflectionProbes).toEqual([]);

      const reentry = createZpLook({
        scene,
        lighting: holder.lighting,
        enabled: true,
        quality: 'high',
        getWorld: () => world,
      });
      reentry.prepare();
      reentry.update();
      const reentryCube = scene.environmentTexture;
      expect(reentryCube && reentryCube !== cube).toBe(true);
      setWindowNight(scene, true);
      reentry.update();
      expect(reentry.state().probeCaptures).toBe(2);
      expect(scene.environmentTexture).toBe(reentryCube);
      scene.dispose();
      expect(reentry.state().probeReady).toBe(false);
      expect(scene.reflectionProbes).toEqual([]);
    } finally {
      clock.mockRestore();
      look.dispose();
      holder.dispose();
    }
  });
});
