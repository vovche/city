import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import {
  CULL_LIMIT_STEP_M,
  OUTDOOR_CULL_FOG_FACTOR,
  createOutdoorCulling,
  cullAltitudeFactor,
  quantizeCullLimit,
} from '../../src/render/outdoor-culling';
import type { LoadedWorld } from '../../src/render/world';

interface Fixture {
  scene: Scene;
  camera: UniversalCamera;
  near: Mesh;
  far: Mesh;
  clump: Mesh;
  world: LoadedWorld;
  dispose(): void;
}

/** A 2 m box at x=0, so its bounding sphere reaches ~1.7 m and distances are easy to reason about. */
function box(scene: Scene, name: string, z: number): Mesh {
  const mesh = CreateBox(name, { size: 2 }, scene);
  mesh.position.set(0, 0, z);
  mesh.computeWorldMatrix(true);
  return mesh;
}

function setup(fogEnd = 100): Fixture {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.fogEnd = fogEnd;
  const camera = new UniversalCamera('free', Vector3.Zero(), scene);
  scene.activeCamera = camera;
  const near = box(scene, 'static/vegetation/c0_0/near', 10);
  const far = box(scene, 'static/vegetation/c0_0/far', 150);
  const clump = box(scene, 'static/vegetation/c0_0/clump', 10);
  // classic-look hides unfadeable grass clumps before culling ever runs.
  clump.isVisible = false;
  const world = {
    outdoorMeshes: [near, far, clump],
    outdoorRevision: 0,
  } as unknown as LoadedWorld;
  return {
    scene,
    camera,
    near,
    far,
    clump,
    world,
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}

describe('outdoor distance culling', () => {
  test('hides meshes beyond fogEnd * margin and honours live fog changes', () => {
    const fixture = setup(100);
    try {
      const culling = createOutdoorCulling(fixture.scene, () => fixture.world);
      culling.update();

      const limit = 100 * OUTDOOR_CULL_FOG_FACTOR;
      expect(limit).toBeLessThan(150 - 1.7);
      expect(fixture.near.isVisible).toBe(true);
      expect(fixture.far.isVisible).toBe(false);

      fixture.scene.fogEnd = 200;
      culling.update();
      expect(fixture.far.isVisible).toBe(true);

      fixture.scene.fogEnd = 70;
      culling.update();
      expect(70 * OUTDOOR_CULL_FOG_FACTOR).toBeLessThan(150 - 1.7);
      expect(fixture.near.isVisible).toBe(true);
      expect(fixture.far.isVisible).toBe(false);
    } finally {
      fixture.dispose();
    }
  });

  test('keeps meshes hidden by another system hidden, even inside the cutoff', () => {
    const fixture = setup(100);
    try {
      const culling = createOutdoorCulling(fixture.scene, () => fixture.world);
      culling.update();
      expect(fixture.clump.isVisible).toBe(false);

      fixture.scene.fogEnd = 40;
      culling.update();
      fixture.scene.fogEnd = 300;
      culling.update();
      expect(fixture.clump.isVisible).toBe(false);
    } finally {
      fixture.dispose();
    }
  });

  test('re-evaluates when the camera moves more than a metre', () => {
    const fixture = setup(70);
    try {
      const culling = createOutdoorCulling(fixture.scene, () => fixture.world);
      culling.update();
      expect(fixture.near.isVisible).toBe(true);
      expect(fixture.far.isVisible).toBe(false);

      fixture.camera.position.set(0, 0, 150);
      culling.update();
      expect(fixture.near.isVisible).toBe(false);
      expect(fixture.far.isVisible).toBe(true);
    } finally {
      fixture.dispose();
    }
  });

  test('writes isVisible only on transitions, not every settled frame', () => {
    const fixture = setup(70);
    try {
      let writes = 0;
      let value = fixture.far.isVisible;
      Object.defineProperty(fixture.far, 'isVisible', {
        configurable: true,
        get: () => value,
        set: next => {
          writes++;
          value = next;
        },
      });
      const culling = createOutdoorCulling(fixture.scene, () => fixture.world);
      culling.update();
      expect(writes).toBe(1);
      culling.update();
      expect(writes).toBe(1);
      // Less than a metre of movement must not trigger a scan or a write.
      fixture.camera.position.set(0, 0, 0.5);
      culling.update();
      expect(writes).toBe(1);
      fixture.camera.position.set(0, 0, 150);
      culling.update();
      expect(writes).toBe(2);
    } finally {
      fixture.dispose();
    }
  });

  test('the cutoff grows with camera altitude so the fly view keeps the streamed ring', () => {
    expect(cullAltitudeFactor(0)).toBe(1);
    expect(cullAltitudeFactor(2)).toBeCloseTo(1.002);
    expect(cullAltitudeFactor(500)).toBe(1.5);
    expect(cullAltitudeFactor(5000)).toBe(2);
    expect(cullAltitudeFactor(-10)).toBe(1);

    // City-scale scenario: fogEnd 2000 m, mesh 3000 m out. At ground level the 2400 m limit
    // hides it; at 1500 m up the limit doubles and the 3354 m slant distance stays inside it.
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.fogEnd = 2000;
    const camera = new UniversalCamera('free', Vector3.Zero(), scene);
    scene.activeCamera = camera;
    const far = box(scene, 'static/vegetation/c0_0/far', 3000);
    const world = { outdoorMeshes: [far], outdoorRevision: 0 } as unknown as LoadedWorld;
    try {
      const culling = createOutdoorCulling(scene, () => world);
      culling.update();
      expect(far.isVisible).toBe(false);
      camera.position.set(0, 1500, 0);
      culling.update();
      expect(far.isVisible).toBe(true);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  test('cull limits bucket to the step so a micro-climb cannot defeat the recompute gate', () => {
    expect(CULL_LIMIT_STEP_M).toBe(25);
    expect(quantizeCullLimit(2400)).toBe(2400);
    expect(quantizeCullLimit(2401)).toBe(2400);
    expect(quantizeCullLimit(2412)).toBe(2400);
    expect(quantizeCullLimit(2413)).toBe(2425);
    // The gate compares the bucketed limit: sub-metre climbs at city scale (each changing
    // the raw limit by metres) stay in one bucket until the climb crosses it.
    const ground = quantizeCullLimit(2000 * OUTDOOR_CULL_FOG_FACTOR * cullAltitudeFactor(0.5));
    expect(quantizeCullLimit(2000 * OUTDOOR_CULL_FOG_FACTOR * cullAltitudeFactor(0.9))).toBe(
      ground,
    );
  });

  test('a bumped outdoorRevision rebuilds centres for replaced meshes', () => {
    const fixture = setup(70);
    try {
      const culling = createOutdoorCulling(fixture.scene, () => fixture.world);
      culling.update();
      expect(fixture.far.isVisible).toBe(false);

      const replacement = box(fixture.scene, 'outdoor/batch/c0_0/merged', 10);
      fixture.world.outdoorMeshes = [fixture.near, replacement];
      fixture.world.outdoorRevision++;
      culling.update();

      expect(replacement.isVisible).toBe(true);
    } finally {
      fixture.dispose();
    }
  });

  test('a revision bump while far away does not turn a cull into a permanent hide', () => {
    const fixture = setup(70);
    try {
      const culling = createOutdoorCulling(fixture.scene, () => fixture.world);
      culling.update();

      // Teleport cover: the camera waits 3 km away while the streamer publishes tiles.
      fixture.camera.position.set(0, 0, 3000);
      culling.update();
      expect(fixture.near.isVisible).toBe(false);
      fixture.world.outdoorRevision++;
      culling.update();
      expect(fixture.near.isVisible).toBe(false);
      fixture.world.outdoorRevision++;
      culling.update();

      fixture.camera.position.set(0, 0, 0);
      culling.update();
      expect(fixture.near.isVisible).toBe(true);
      expect(fixture.clump.isVisible).toBe(false);
      expect(fixture.far.isVisible).toBe(false);
    } finally {
      fixture.dispose();
    }
  });

  test('restores culled survivors when the revision bumps and the camera returns together', () => {
    const fixture = setup(70);
    try {
      const culling = createOutdoorCulling(fixture.scene, () => fixture.world);
      culling.update();
      fixture.camera.position.set(0, 0, 3000);
      culling.update();

      fixture.camera.position.set(0, 0, 0);
      fixture.world.outdoorRevision++;
      culling.update();

      expect(fixture.near.isVisible).toBe(true);
      expect(fixture.clump.isVisible).toBe(false);
      expect(fixture.far.isVisible).toBe(false);
    } finally {
      fixture.dispose();
    }
  });

  test('a replacement keeps survivors restorable and leaves removed meshes alone', () => {
    const fixture = setup(70);
    try {
      const culling = createOutdoorCulling(fixture.scene, () => fixture.world);
      culling.update();
      fixture.camera.position.set(0, 0, 3000);
      culling.update();

      const replacement = box(fixture.scene, 'outdoor/batch/c0_0/merged', 10);
      fixture.world.outdoorMeshes = [fixture.far, fixture.clump, replacement];
      fixture.world.outdoorRevision++;
      culling.update();
      expect(replacement.isVisible).toBe(false);
      // `near` left the list: whoever removed it owns its visibility now.
      expect(fixture.near.isVisible).toBe(false);

      fixture.camera.position.set(0, 0, 0);
      culling.update();
      expect(replacement.isVisible).toBe(true);
      expect(fixture.near.isVisible).toBe(false);
      expect(fixture.clump.isVisible).toBe(false);
      fixture.camera.position.set(0, 0, 150);
      culling.update();
      expect(fixture.far.isVisible).toBe(true);
    } finally {
      fixture.dispose();
    }
  });
});
