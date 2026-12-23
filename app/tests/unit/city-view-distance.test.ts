import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { DEFAULT_TUNING, capTuningToViewDistance, parseRadius } from '../../src/app/stream-policy';
import { applyClassicLook } from '../../src/render/classic-look';
import type { Lighting } from '../../src/render/lighting';

/** NullEngine has no cascaded shadow maps; quality only calls `setShadows` (and
 * `setShadowProfile`, present on the lighting in newer branches) on the lighting. */
const stubLighting = {
  setShadows: () => undefined,
  setShadowProfile: () => undefined,
} as unknown as Lighting;
import {
  CITY_LINEAR_FOG_START_FRACTION,
  CITY_MAX_Z_M,
  CITY_VIEW_DISTANCE_M,
  type Quality,
} from '../../src/render/quality-levels';
import { createQualityControl } from '../../src/render/quality';
import type { LoadedWorld } from '../../src/render/world';

function worldWithExporter(exporter: string): LoadedWorld {
  return {
    reconfigure: (change: () => void) => change(),
    staticMeshes: [],
    json: { source: { exporter } },
  } as unknown as LoadedWorld;
}

function build(exporter: string) {
  const scene = new Scene(new NullEngine());
  const camera = new FreeCamera('cam', new Vector3(0, 2, 0), scene);
  const other = new FreeCamera('cam2', new Vector3(10, 2, 0), scene);
  scene.activeCamera = camera;
  const world = worldWithExporter(exporter);
  // the city grade (EXP haze) only arms through the classic look, as in the real load path
  const mesh = new Mesh('m', scene);
  mesh.material = new PBRMaterial('p', scene);
  applyClassicLook(scene, world);
  const control = createQualityControl(
    scene.getEngine() as never,
    scene,
    stubLighting,
    () => world,
    'high',
  );
  const g = globalThis as { window?: unknown };
  g.window = { devicePixelRatio: 1 };
  return {
    scene,
    camera,
    other,
    control,
    restore: () => delete g.window,
    dispose: () => scene.dispose(),
  };
}

describe('city view distance (quality <-> fog)', () => {
  test('okhtyrka levels give kilometre fog ends', () => {
    const { scene, camera, other, control, restore, dispose } = build('osm-okhtyrka@0.1');
    try {
      for (const q of ['low', 'medium', 'high', 'film'] as Quality[]) {
        control.set(q);
        expect(scene.fogEnd).toBe(CITY_VIEW_DISTANCE_M[q]);
        expect(scene.fogEnd).toBeGreaterThan(1000);
        expect(control.viewDistance()).toBe(CITY_VIEW_DISTANCE_M[q]);
        // every camera gets the far plane, not only the active one
        expect(camera.maxZ).toBe(CITY_MAX_Z_M);
        expect(other.maxZ).toBe(CITY_MAX_Z_M);
      }
      // high/medium use the EXP2 city haze; low falls back to linear fog starting part-way out
      control.set('high');
      expect(scene.fogMode).toBe(Scene.FOGMODE_EXP2);
      control.set('low');
      expect(scene.fogMode).toBe(Scene.FOGMODE_LINEAR);
      expect(scene.fogStart).toBeCloseTo(CITY_VIEW_DISTANCE_M.low * CITY_LINEAR_FOG_START_FRACTION);
      expect(scene.fogStart).toBeLessThan(scene.fogEnd);
    } finally {
      restore();
      dispose();
    }
  });
});

describe('capTuningToViewDistance', () => {
  test('caps the default radii to each city level, keeping the coherent order', () => {
    const high = capTuningToViewDistance(DEFAULT_TUNING, CITY_VIEW_DISTANCE_M.high);
    expect(high.farRadius).toBe(CITY_VIEW_DISTANCE_M.high);
    expect(high.unloadFar).toBe(CITY_VIEW_DISTANCE_M.high + 1000);
    expect(high.aheadRadius).toBe(DEFAULT_TUNING.aheadRadius);
    expect(high.nearRadius).toBe(DEFAULT_TUNING.nearRadius);

    const low = capTuningToViewDistance(DEFAULT_TUNING, CITY_VIEW_DISTANCE_M.low);
    // Exact caps, not inequalities: dropping `min(unloadFar, view + UNLOAD_FAR_SLACK_M)`
    // would leave low.unloadFar at 5200 and every `>` check below used to stay green.
    expect([low.farRadius, low.unloadFar, low.aheadRadius]).toEqual([1700, 2700, 1700]);
    expect(low.farRadius).toBeGreaterThan(low.nearRadius);
    expect(low.unloadFar).toBeGreaterThan(low.unloadNear);
    expect(low.unloadFar).toBeGreaterThan(low.farRadius);
  });

  test('exact caps per city level: far = view, unloadFar = view + 1000, ahead clamped to view', () => {
    const caps = (view: number) => {
      const t = capTuningToViewDistance(DEFAULT_TUNING, view);
      return [t.farRadius, t.unloadFar, t.aheadRadius];
    };
    expect(caps(CITY_VIEW_DISTANCE_M.low)).toEqual([1700, 2700, 1700]);
    expect(caps(CITY_VIEW_DISTANCE_M.medium)).toEqual([2400, 3400, 2400]);
    expect(caps(CITY_VIEW_DISTANCE_M.high)).toEqual([3000, 4000, 2600]);
  });

  test('a view distance below the near radius is lifted to near + CAP_SLACK_M, order intact', () => {
    // e.g. a custom ?radius= with nearRadius 2000 at the low 1600 m view: the cap must not
    // invert near < far < unloadFar; the effective view becomes 2000 + 300 = 2300.
    const t = capTuningToViewDistance(
      { ...DEFAULT_TUNING, nearRadius: 2000, unloadNear: 2500 },
      1600,
    );
    expect([t.farRadius, t.unloadFar, t.aheadRadius]).toEqual([2300, 3300, 2300]);
    expect(t.nearRadius).toBe(2000);
    expect(t.unloadNear).toBe(2500);
  });

  test('a NaN view distance propagates into NaN radii (characterization: no guard today)', () => {
    // Math.max(NaN, ...) is NaN, so every capped radius is NaN and planStreaming plans
    // nothing. Pinned as-is so adding a finite-guard later is a conscious test change.
    const t = capTuningToViewDistance(DEFAULT_TUNING, Number.NaN);
    expect(Number.isNaN(t.farRadius)).toBe(true);
    expect(Number.isNaN(t.unloadFar)).toBe(true);
    expect(Number.isNaN(t.aheadRadius)).toBe(true);
  });

  test('an infinite view distance leaves the tuning unchanged', () => {
    expect(capTuningToViewDistance(DEFAULT_TUNING, Number.POSITIVE_INFINITY)).toEqual(
      DEFAULT_TUNING,
    );
  });

  test('a custom ?radius= tuning stays coherent under the cap', () => {
    const custom = parseRadius('900,2100,1400,2800');
    const capped = capTuningToViewDistance(custom, CITY_VIEW_DISTANCE_M.low);
    expect(capped.nearRadius).toBe(900);
    // Exact too: view 1600 caps far/ahead at 1600 and unloadFar at view + 1000 = 2600.
    expect([capped.farRadius, capped.unloadFar, capped.aheadRadius]).toEqual([1600, 2600, 1600]);
    expect(capped.farRadius).toBeGreaterThan(capped.nearRadius);
    expect(capped.unloadNear).toBeGreaterThan(capped.nearRadius);
    expect(capped.unloadFar).toBeGreaterThan(capped.farRadius);
    expect(capped.unloadFar).toBeGreaterThan(capped.unloadNear);
    expect(capped.aheadRadius).toBeGreaterThanOrEqual(capped.nearRadius);
  });
});
