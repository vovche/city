import { test, expect } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { WorldJson } from '../../src/app/world-json';
import { loadWorld } from '../../src/render/world';
import { createSurfaceIndex } from '../../src/drive/surface-index';
import { createNearProbe } from '../../src/drive/city-collision';
import { createWaterField } from '../../src/drive/water-field';
import { createCityTileLoader } from '../../src/app/city-tile';

test('city services switch with ready owners, even when the replacement lacks ground and water', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const chunks = [
      { id: 'a', centre: [0, 0] as [number, number], glbUrl: '/near.glb', farUrl: '/far.glb' },
    ];
    let fail = false;
    let ready = true;
    let checking = () => {};
    let incoming: AbstractMesh[] = [];
    const problems: string[] = [];
    const world = await loadWorld(
      scene,
      {
        chunks,
        glbUrl: '/spawn.glb',
        hash: null,
        json: {
          source: { exporter: 'osm-okhtyrka' },
          spawn: { x: 0, z: 0 },

          render: { chunks: [] },
        } as unknown as WorldJson,
      },
      () => {},
      message => problems.push(message),
      {
        importMeshes: (async (url: string) => {
          if (fail) throw Error('import');
          incoming = (
            url.includes('far')
              ? ['road_concrete', 'water']
              : ['wall', 'car_red', 'disabled', 'tree_canopy', 'tree_trunk', 'grass']
          ).map((name, i) => {
            const mesh = MeshBuilder.CreateGround(
              'static/outdoor/' + name,
              { width: 4, height: 4 },
              scene,
            );
            mesh.position.y = i + 1;
            const material =
              name === 'grass' ? new PBRMaterial(name, scene) : new StandardMaterial(name, scene);
            material.forceCompilationAsync = async () => {
              throw Error('compile');
            };
            mesh.material = material;
            if (name === 'grass') {
              mesh.name = 'static/vegetation/grass';
              mesh.setVerticesData('color', new Float32Array(mesh.getTotalVertices() * 4).fill(1));
            }
            if (name === 'disabled') mesh.setEnabled(false);
            mesh.isReady = () => {
              checking();
              return ready;
            };
            return mesh;
          });
          return { meshes: incoming };
        }) as never,
      },
    );
    const surfaceIndex = createSurfaceIndex();
    const waterField = createWaterField();
    let driveActive = true;
    const near = createNearProbe(chunks, world.chunkVariants);
    const registered = new Set<AbstractMesh>();
    const events: string[] = [];
    let quality: 'high' | 'medium' = 'high';
    type Fault = 'add' | 'remove' | 'zp';
    let fault: Fault | undefined;
    let failRecovery = false;
    const load = createCityTileLoader({
      scene,
      loaded: world,
      surfaceIndex,
      warmupBudgetMs: () => 4,
      quality: () => quality,
      lighting: {
        removeShadows(meshes) {
          for (const m of meshes) {
            registered.delete(m);
            if (fault === 'remove') {
              fault = undefined;
              throw Error('partial removal');
            }
          }
        },
        setShadows(_, meshes, casters) {
          if (casters !== meshes) throw Error('missing caster selection');
          for (const m of meshes) {
            registered.add(m);
            if (fault === 'add') {
              fault = undefined;
              throw Error('partial registration');
            }
          }
        },
      },
      shadowCasters: meshes => meshes,
      treesActive: () => true,
      onChunkMeshes() {
        events.push('zp');
        if (fault === 'zp') {
          fault = undefined;
          throw Error('decoration');
        }
      },
      drive: () => ({
        waterField: driveActive ? waterField : null,
        parkedCars: {
          applyTile(meshes) {
            events.push(
              // Baked cars leave the tile before it is merged and published.
              meshes.some(m => /car_red|parked-parts/.test(m.name)) ? 'baked cars' : 'cars',
            );
            return 0;
          },
          refreshBounds(b) {
            if (b) events.push('bounds');
            if (failRecovery && !fault) throw Error('refit failed');
          },
        },
        parkedMask: {
          applyTile() {
            events.push('mask');
          },
        },
      }),
    });
    const rejectSwap = async (variant: 'near' | 'far', at: Fault) => {
      const owner = world.chunkMeshes.get('a');
      const visibility = owner?.map(m => m.isVisible);
      const triangles = waterField.triangleCount();
      const count = scene.meshes.length;
      const start = events.length;
      fault = at;
      expect(await load('a', variant, () => true)).toBe(false);
      expect(fault).toBeUndefined();
      expect(scene.meshes.length).toBe(count);
      expect(waterField.triangleCount()).toBe(triangles);
      expect(world.chunkMeshes.get('a')).toBe(owner);
      expect(owner?.map(m => m.isVisible)).toEqual(visibility);
      expect(incoming.every(m => m.isDisposed())).toBe(true);
      expect(registered.size).toBe(owner?.length ?? 0);
      expect(owner?.every(m => registered.has(m)) ?? true).toBe(true);
      expect(events.slice(start)).toContain('bounds');
      expect(events.at(-1)).toBe('mask');
      events.length = start;
    };
    await rejectSwap('far', 'add');
    await rejectSwap('far', 'zp');
    expect(world.chunkVariants.has('a')).toBe(false);
    expect(near(0, 0)).toBe(false);
    expect(surfaceIndex.heightAt(0, 0)).toBeNull();
    expect(waterField.surfaceAt(0, 0)).toBeNull();
    expect(await load('a', 'far', () => true)).toBe(true);
    const far = world.chunkMeshes.get('a')!;
    const checkFar = () => {
      expect(near(0, 0)).toBe(false);
      expect(world.chunkMeshes.get('a')).toBe(far);
      expect(far.every(m => m.isVisible && !m.isDisposed() && registered.has(m))).toBe(true);
      expect(surfaceIndex.heightAt(0, 0)).toBeCloseTo(1);
      expect(waterField.surfaceAt(0, 0)).toBeCloseTo(2);
      expect(events).toEqual(['cars', 'bounds', 'zp', 'mask']);
    };
    checkFar();
    await rejectSwap('near', 'add');
    checkFar();
    failRecovery = true;
    await rejectSwap('near', 'remove');
    failRecovery = false;
    expect(problems.some(message => message.includes('refit failed'))).toBe(true);
    checkFar();
    fail = true;
    expect(await load('a', 'near', () => true)).toBe(false);
    fail = false;
    checking = () => {
      throw Error('preparation');
    };
    expect(await load('a', 'near', () => true)).toBe(false);
    expect(incoming.every(m => m.isDisposed())).toBe(true);
    checkFar();
    ready = false;
    let signal!: () => void;
    const checkingReady = new Promise<void>(resolve => (signal = resolve));
    checking = () => signal();
    const pending = load('a', 'near', () => true);
    await checkingReady;
    checkFar();
    expect(incoming.every(m => !m.isVisible)).toBe(true);
    quality = 'medium';
    ready = true;
    expect(await pending).toBe('superseded');
    checkFar();
    quality = 'high';
    ready = false;
    const frames = setInterval(() => scene.onAfterRenderObservable.notifyObservers(scene), 1);
    try {
      expect(await load('a', 'near', () => true)).toBe(false);
      checkFar();
    } finally {
      clearInterval(frames);
    }
    let attempts = 0;
    checking = () => {
      ready = ++attempts >= 5;
    };
    expect(await load('a', 'near', () => true)).toBe(true);
    expect(attempts).toBeGreaterThanOrEqual(5);
    const disabled = world.chunkMeshes.get('a')!.find(m => m.name.endsWith('/disabled'))!;
    expect(disabled.isEnabled()).toBe(false);
    expect(disabled.isVisible).toBe(true);
    for (const name of ['tree_canopy', 'tree_trunk', 'grass']) {
      const mesh = world.chunkMeshes.get('a')!.find(m => m.name.endsWith('/' + name))!;
      expect(mesh.isVisible).toBe(false);
      expect(mesh.material).toBeInstanceOf(StandardMaterial);
    }
    expect(near(0, 0)).toBe(true);
    expect(surfaceIndex.heightAt(0, 0)).toBeNull();
    expect(waterField.surfaceAt(0, 0)).toBeNull();
    expect(far.every(m => m.isDisposed() && !registered.has(m))).toBe(true);
    expect([...registered]).toEqual(world.chunkMeshes.get('a')!);
    expect(events.slice(4)).toEqual(['cars', 'bounds', 'zp', 'mask']);
    const car = incoming.find(m => m.name.endsWith('/car_red'))!;
    expect(car.isDisposed()).toBe(true);
    expect(scene.materials).not.toContain(car.material!);
    await rejectSwap('far', 'remove');
    expect(near(0, 0)).toBe(true);
    expect(surfaceIndex.heightAt(0, 0)).toBeNull();
    expect(waterField.surfaceAt(0, 0)).toBeNull();
    // A drive service created while the downgrade is warming must receive the new tile.
    driveActive = false;
    quality = 'medium';
    ready = false;
    const downgrading = new Promise<void>(resolve => {
      checking = () => resolve();
    });
    const downgrade = load('a', 'far', () => true);
    await downgrading;
    expect(near(0, 0)).toBe(true);
    expect(surfaceIndex.heightAt(0, 0)).toBeNull();
    driveActive = true;
    ready = true;
    expect(await downgrade).toBe(true);
    expect(near(0, 0)).toBe(false);
    expect(registered.size).toBe(0);
    expect(surfaceIndex.heightAt(0, 0)).toBeCloseTo(1);
    expect(waterField.surfaceAt(0, 0)).toBeCloseTo(2);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
