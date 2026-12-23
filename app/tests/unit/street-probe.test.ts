import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import {
  STREET_PROBE_MOVE_M,
  STREET_PROBE_RADIUS_M,
  WINDOW_ROOM_ATLAS_SIZE,
  buildWindowRoomAtlasPixels,
  createStreetProbe,
  getWindowRoomAtlas,
} from '../../src/render/street-probe';

const cleanup: Array<() => void> = [];

afterEach(() => {
  while (cleanup.length > 0) cleanup.pop()!();
});

function setupProbe() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const probe = createStreetProbe(scene);
  cleanup.push(() => {
    probe.dispose();
    if (!scene.isDisposed) scene.dispose();
    if (!engine.isDisposed) engine.dispose();
  });
  return { engine, scene, probe };
}

// Babylon 9.33's NullEngine creates cube storage but omits attaching it to the wrapper.
class CubeNullEngine extends NullEngine {
  override createRenderTargetCubeTexture(
    ...args: Parameters<NullEngine['createRenderTargetCubeTexture']>
  ) {
    const target = super.createRenderTargetCubeTexture(...args);
    target.setTextures(this.getLoadedTexturesCache().at(-1)!);
    return target;
  }

  override generateMipMapsForCubemap(): void {
    // No GPU storage in NullEngine.
  }
}

function setupScene(engine = new NullEngine()) {
  const scene = new Scene(engine);
  cleanup.push(() => {
    if (!scene.isDisposed) scene.dispose();
    if (!engine.isDisposed) engine.dispose();
  });
  return { engine, scene };
}

describe('street reflection probe', () => {
  test('captures reuse one cube and draw six faces with a safe list', async () => {
    const { scene } = setupScene(new CubeNullEngine());
    new FreeCamera('camera', new Vector3(0, 2, -8), scene);
    const probe = createStreetProbe(scene);
    const safe = MeshBuilder.CreateBox('building', {}, scene);
    const wall = new StandardMaterial('wall', scene);
    safe.material = wall;
    await wall.forceCompilationAsync(safe);
    probe.setSourceMeshes([safe]);
    const pos = new Vector3(0, 2, 0);
    expect(probe.update(pos, false)).toBe(true);
    const reflection = scene.reflectionProbes[0]!;
    const cube = reflection.cubeTexture;
    const pass = { begins: 0, ends: 0, faces: [] as number[] };
    cube.onBeforeBindObservable.add(() => pass.begins++);
    cube.onAfterUnbindObservable.add(() => pass.ends++);
    cube.onAfterRenderObservable.add(face => pass.faces.push(face));
    scene.environmentTexture = cube;
    scene.render();
    expect(pass).toEqual({ begins: 1, ends: 1, faces: [0, 1, 2, 3, 4, 5] });
    expect(cube.getSize()).toEqual({ width: 128, height: 128 });
    expect(cube.getInternalTexture()?.generateMipMaps).toBe(true);

    const implicit = MeshBuilder.CreateBox('implicit', {}, scene);
    implicit.material = new PBRMaterial('implicit-ibl', scene);
    const explicit = MeshBuilder.CreateBox('explicit', {}, scene);
    const mirror = new StandardMaterial('mirror', scene);
    mirror.reflectionTexture = cube;
    explicit.material = mirror;
    const explicitOther = MeshBuilder.CreateBox('other-environment', {}, scene);
    const pbr = new PBRMaterial('other-ibl', scene);
    pbr.reflectionTexture = RawTexture.CreateRGBATexture(
      new Uint8Array([255, 255, 255, 255]),
      1,
      1,
      scene,
    );
    explicitOther.material = pbr;
    const changedBeforeBind = MeshBuilder.CreateBox('late-mirror', {}, scene);
    changedBeforeBind.material = wall;
    probe.setSourceMeshes([safe, implicit, explicit, explicitOther, changedBeforeBind]);
    expect(probe.update(pos, true)).toBe(true);
    expect(probe.getTexture() === cube).toBe(true);
    expect(scene.reflectionProbes).toEqual([reflection]);
    expect(reflection.renderList).toEqual([safe, explicitOther, changedBeforeBind]);
    // Keep PBR shader compilation and GPU irradiance readback out of NullEngine.
    implicit.dispose();
    explicitOther.dispose();
    explicit.dispose();
    probe.setSourceMeshes([safe, changedBeforeBind]);
    changedBeforeBind.material = mirror;
    scene.render();
    expect(reflection.renderList).toEqual([safe]);
    expect(pass).toEqual({
      begins: 2,
      ends: 2,
      faces: [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5],
    });
    safe.dispose();
    expect(probe.update(pos, true)).toBe(false);
    expect(reflection.renderList).toEqual([]);
    scene.render();
    expect(pass.ends).toBe(2);
    probe.setEnabled(false);
    expect(reflection.renderList).toEqual([]);
    expect(probe.getTexture()).toBeNull();
    scene.dispose();
    expect(probe.getTexture()).toBeNull();
  });

  test('remembers force while deferred and uses latest eligible position and night', () => {
    const { scene } = setupScene();
    const probe = createStreetProbe(scene);
    const pos = new Vector3(0, 2, 0);
    let now = 0;
    const clock = spyOn(performance, 'now').mockImplementation(() => now);
    try {
      expect(probe.update(pos, false)).toBe(true);
      expect(probe.update(pos, false, false, true)).toBe(false);
      now = 10;
      expect(probe.update(pos, true, true, false, true)).toBe(false);
      now = 409;
      expect(probe.update(new Vector3(3, 2, 6), false, true, false, true)).toBe(false);
      now = 410;
      expect(probe.update(new Vector3(2, 2, 4), false, true, false, true)).toBe(true);
      expect(scene.reflectionProbes[0]?.position.asArray()).toEqual([2, 3.5, 4]);
      expect(probe.update(new Vector3(2, 2, 4), false)).toBe(false);
      expect(probe.update(new Vector3(2, 2, 4), true, true, false, true)).toBe(false);
      expect(probe.update(new Vector3(2, 2, 4), true)).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  test('busy frames still complete all six faces within 500 ms of eligibility', async () => {
    const { scene } = setupScene(new CubeNullEngine());
    new FreeCamera('camera', new Vector3(0, 2, -8), scene);
    const probe = createStreetProbe(scene);
    const pos = new Vector3(0, 2, 0);
    const mesh = MeshBuilder.CreateBox('building', {}, scene);
    const wall = new StandardMaterial('wall', scene);
    mesh.material = wall;
    await wall.forceCompilationAsync(mesh);
    probe.setSourceMeshes([mesh]);
    probe.update(pos, false);
    const cube = scene.reflectionProbes[0]!.cubeTexture;
    scene.environmentTexture = cube;
    scene.render();
    const faces: number[] = [];
    let now = 0;
    let completedAt: number | undefined;
    const clock = spyOn(performance, 'now').mockImplementation(() => now);
    try {
      cube.onAfterRenderObservable.add(face => faces.push(face));
      cube.onAfterUnbindObservable.add(() => (completedAt = performance.now()));
      for (let frameTime = 0; frameTime <= 512; frameTime += 16) {
        now = frameTime;
        probe.update(pos, true, true, false, true);
        now += 16;
        scene.render();
      }
      expect(faces).toEqual([0, 1, 2, 3, 4, 5]);
      expect(completedAt).toBeDefined();
      expect(completedAt!).toBeLessThanOrEqual(500);
    } finally {
      clock.mockRestore();
    }
  });

  test('disabled probe exposes no texture and never triggers', () => {
    const { probe } = setupProbe();
    probe.setEnabled(false);
    expect(probe.isReady()).toBe(false);
    expect(probe.getTexture()).toBeNull();
    expect(probe.update(new Vector3(0, 2, 0), false, true, true)).toBe(false);

    probe.setEnabled(true);
    expect(probe.isReady()).toBe(false);
    expect(probe.getTexture()).toBeNull();
    expect(probe.update(new Vector3(0, 2, 0), false)).toBe(true);
    expect(probe.isReady()).toBe(true);
    expect(probe.getTexture()).not.toBeNull();
  });

  test('captures on first update, threshold movement, night flips and force', () => {
    const { probe } = setupProbe();
    const start = new Vector3(10, 2, 10);
    expect(probe.update(start, false)).toBe(true);
    expect(probe.isReady()).toBe(true);
    expect(probe.getTexture()).not.toBeNull();

    // Below the 15 m threshold nothing new is rendered.
    const under = new Vector3(10 + STREET_PROBE_MOVE_M - 0.1, 2, 10);
    expect(probe.update(under, false)).toBe(false);

    // Unsettled frames never trigger, even at >= 15 m or with force.
    const atThreshold = new Vector3(10 + STREET_PROBE_MOVE_M, 2, 10);
    expect(probe.update(atThreshold, false, false, true)).toBe(false);

    // Exactly 15 m captures again into the same cubemap.
    expect(probe.update(atThreshold, false)).toBe(true);

    // Same position and night: no swap.
    expect(probe.update(atThreshold, false)).toBe(false);
    // Night flip triggers without moving.
    expect(probe.update(atThreshold, true)).toBe(true);
    // Force triggers without moving or flipping night.
    expect(probe.update(atThreshold, true)).toBe(false);
    expect(probe.update(atThreshold, true, true, true)).toBe(true);
  });

  test('setSourceMeshes filters distant, hidden, disabled and runtime meshes', () => {
    const { scene, probe } = setupProbe();
    const sky = MeshBuilder.CreateBox('city-sky', { size: 1 }, scene);
    const near = MeshBuilder.CreateBox('static/building-near', { size: 4 }, scene);
    near.position.set(20, 0, 0);
    const edge = MeshBuilder.CreateBox('static/building-edge', { size: 4 }, scene);
    edge.position.set(STREET_PROBE_RADIUS_M - 4, 0, 0);
    const far = MeshBuilder.CreateBox('static/building-far', { size: 4 }, scene);
    far.position.set(STREET_PROBE_RADIUS_M + 10, 0, 0);
    const hidden = MeshBuilder.CreateBox('static/hidden', { size: 4 }, scene);
    hidden.position.set(10, 0, 0);
    hidden.isVisible = false;
    const disabled = MeshBuilder.CreateBox('static/disabled', { size: 4 }, scene);
    disabled.position.set(10, 0, 0);
    disabled.setEnabled(false);
    const player = MeshBuilder.CreateBox('player-body', { size: 1 }, scene);
    const avatar = MeshBuilder.CreateBox('avatar/1', { size: 1 }, scene);
    const car = MeshBuilder.CreateBox('traffic/1', { size: 1 }, scene);
    const ui = MeshBuilder.CreateBox('ui-panel', { size: 1 }, scene);

    probe.setSourceMeshes([sky, near, near, edge, far, hidden, disabled, player, avatar, car, ui]);
    expect(probe.update(new Vector3(0, 2, 0), false)).toBe(true);
    const active = scene.reflectionProbes[0]!;
    expect(active.position.y).toBeCloseTo(3.5, 5);
    expect(active.renderList?.map(mesh => mesh.name)).toEqual([
      'city-sky',
      'static/building-near',
      'static/building-edge',
    ]);

    // A camera near the ground clamps the probe height to 3 m.
    expect(probe.update(new Vector3(0, 0, 0), false, true, true)).toBe(true);
    const nextActive = scene.reflectionProbes[scene.reflectionProbes.length - 1]!;
    expect(nextActive.position.y).toBeCloseTo(3, 5);
  });

  test('dispose releases probes and is idempotent', () => {
    const { scene, probe } = setupProbe();
    expect(probe.update(new Vector3(0, 2, 0), false)).toBe(true);
    expect(probe.isReady()).toBe(true);
    expect(scene.reflectionProbes.length).toBe(1);

    probe.dispose();
    expect(probe.isReady()).toBe(false);
    expect(probe.getTexture()).toBeNull();
    expect(scene.reflectionProbes.length).toBe(0);
    expect(() => {
      probe.dispose();
      probe.setSourceMeshes([]);
      probe.setEnabled(true);
      expect(probe.update(new Vector3(100, 0, 0), true, true, true)).toBe(false);
    }).not.toThrow();
    expect(scene.reflectionProbes.length).toBe(0);
  });
});

describe('window room atlas', () => {
  test('buildWindowRoomAtlasPixels(256) is deterministic RGBA with four distinct room rows', () => {
    const size = 256;
    const a = buildWindowRoomAtlasPixels(size);
    const b = buildWindowRoomAtlasPixels(size);
    expect(a.length).toBe(size * size * 4);
    let differing = 0;
    let opaque = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) differing++;
      if (a[i + 3] === 255) opaque++;
    }
    expect(differing).toBe(0);
    expect(opaque).toBe(size * size);

    const tile = size / 4;
    const rowAverages: number[][] = [];
    for (let row = 0; row < 4; row++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sumSq = 0;
      let min = 255;
      let max = 0;
      let n = 0;
      for (let y = row * tile; y < (row + 1) * tile; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4;
          const r = a[i]!;
          const g = a[i + 1]!;
          const bl = a[i + 2]!;
          const lum = (r + g + bl) / 3;
          sr += r;
          sg += g;
          sb += bl;
          sumSq += lum * lum;
          min = Math.min(min, lum);
          max = Math.max(max, lum);
          n++;
        }
      }
      const avg = [sr / n, sg / n, sb / n];
      const meanLum = (avg[0]! + avg[1]! + avg[2]!) / 3;
      const variance = sumSq / n - meanLum * meanLum;
      expect(min).toBeLessThan(90);
      expect(max).toBeGreaterThan(190);
      expect(variance).toBeGreaterThan(600);
      rowAverages.push(avg);

      const columns: number[][] = [];
      for (let col = 0; col < 4; col++) {
        let cr = 0;
        let cg = 0;
        let cb = 0;
        let cn = 0;
        for (let y = row * tile; y < (row + 1) * tile; y++) {
          for (let x = col * tile; x < (col + 1) * tile; x++) {
            const i = (y * size + x) * 4;
            cr += a[i]!;
            cg += a[i + 1]!;
            cb += a[i + 2]!;
            cn++;
          }
        }
        columns.push([cr / cn, cg / cn, cb / cn]);
      }
      for (let i = 0; i < 4; i++) {
        for (let j = i + 1; j < 4; j++) {
          const dist = Math.hypot(
            columns[i]![0]! - columns[j]![0]!,
            columns[i]![1]! - columns[j]![1]!,
            columns[i]![2]! - columns[j]![2]!,
          );
          expect(dist).toBeGreaterThan(2);
        }
      }
    }

    const lums = rowAverages.map(avg => (avg[0]! + avg[1]! + avg[2]!) / 3);
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        expect(Math.abs(lums[i]! - lums[j]!)).toBeGreaterThan(8);
      }
    }
    // Living room is warm; kitchen is cooler/greener; study leans warm wood.
    expect(rowAverages[0]![0]!).toBeGreaterThan(rowAverages[0]![2]!);
    expect(rowAverages[1]![1]!).toBeGreaterThan(rowAverages[1]![0]!);
    expect(rowAverages[1]![1]!).toBeGreaterThan(rowAverages[1]![2]!);
    expect(rowAverages[3]![0]!).toBeGreaterThan(rowAverages[3]![2]!);
  });

  test('getWindowRoomAtlas caches per scene and disposes cleanly', () => {
    const { scene } = setupScene();
    const size = WINDOW_ROOM_ATLAS_SIZE;
    const atlas = getWindowRoomAtlas(scene);
    expect(atlas).toBeInstanceOf(RawTexture);
    expect(atlas.name).toBe('window-room-atlas');
    expect(atlas.getSize()).toEqual({ width: size, height: size });
    expect(atlas.format).toBe(Constants.TEXTUREFORMAT_RGBA);
    expect(atlas.wrapU).toBe(Constants.TEXTURE_CLAMP_ADDRESSMODE);
    expect(atlas.wrapV).toBe(Constants.TEXTURE_CLAMP_ADDRESSMODE);
    expect(atlas.samplingMode).toBe(Constants.TEXTURE_TRILINEAR_SAMPLINGMODE);
    expect(getWindowRoomAtlas(scene)).toBe(atlas);

    const second = setupScene();
    const other = getWindowRoomAtlas(second.scene);
    expect(other).not.toBe(atlas);
    expect(getWindowRoomAtlas(second.scene)).toBe(other);

    let manuallyDisposed = false;
    atlas.onDisposeObservable.addOnce(() => {
      manuallyDisposed = true;
    });
    atlas.dispose();
    expect(manuallyDisposed).toBe(true);
    const rebuilt = getWindowRoomAtlas(scene);
    expect(rebuilt).not.toBe(atlas);
    expect(getWindowRoomAtlas(scene)).toBe(rebuilt);

    let sceneDisposed = false;
    rebuilt.onDisposeObservable.addOnce(() => {
      sceneDisposed = true;
    });
    scene.dispose();
    expect(sceneDisposed).toBe(true);
    expect(getWindowRoomAtlas(second.scene)).toBe(other);
  });
});
