// Material sharing regression: a 30-pedestrian wave must stay under a fixed
// shared-material cap and a second 30-pedestrian wave must create zero new
// scene materials; per-person colours come from vertex colours on shared stock.
import { afterEach, describe, expect, test } from 'bun:test';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildHumanoid, type Humanoid } from '../../src/render/avatars/avatar';
import { appearanceFromIndices, DEFAULT_APPEARANCE } from '../../src/render/avatars/appearance';
import {
  configurePeopleAssetLoader,
  preloadBodyVariants,
} from '../../src/render/avatars/people-assets';
import { PEOPLE_VARIANTS } from '../../src/render/avatars/people-variants';

const PUBLIC_PEOPLE = resolve(import.meta.dirname, '../../public/people');
configurePeopleAssetLoader(async rel => new Uint8Array(readFileSync(resolve(PUBLIC_PEOPLE, rel))));

const MATERIAL_CAP = 64;
const engines: NullEngine[] = [];
const scenes: Scene[] = [];

function sceneFor(): Scene {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  new FreeCamera('cam', new Vector3(0, 2, 5), scene);
  engines.push(engine);
  scenes.push(scene);
  return scene;
}

afterEach(() => {
  for (const scene of scenes) scene.dispose();
  for (const engine of engines) engine.dispose();
  scenes.length = 0;
  engines.length = 0;
});

function spawnWave(scene: Scene, start: number, count: number): Humanoid[] {
  const bodies: Humanoid[] = [];
  for (let i = start; i < start + count; i++) {
    const variantId = i % PEOPLE_VARIANTS.length;
    bodies.push(
      buildHumanoid(
        scene,
        `ped-${i}`,
        1.6,
        appearanceFromIndices(DEFAULT_APPEARANCE),
        i % 8,
        variantId,
      ),
    );
  }
  return bodies;
}

describe('shared pedestrian materials', () => {
  test('30 spawns stay under the cap; 30 more create no materials', async () => {
    const scene = sceneFor();
    await preloadBodyVariants(
      scene,
      Array.from({ length: PEOPLE_VARIANTS.length }, (_, i) => i),
    );
    const first = spawnWave(scene, 0, 30);
    const waveOne = scene.materials.length;
    expect(waveOne).toBeGreaterThan(0);
    expect(waveOne).toBeLessThanOrEqual(MATERIAL_CAP);
    const second = spawnWave(scene, 30, 30);
    expect(scene.materials.length).toBe(waveOne);
    // Disposing avatars keeps the shared stock alive for the next wave.
    for (const body of [...first, ...second]) body.dispose();
    expect(scene.materials.length).toBe(waveOne);
  });

  test('per-person shirt colours differ via vertex colours on shared material', async () => {
    const scene = sceneFor();
    await preloadBodyVariants(scene, [0]);
    const red = buildHumanoid(
      scene,
      'red',
      1.6,
      appearanceFromIndices({ shirt: 8, pants: 0, skin: 0, hair: 0 }),
      0,
      0,
    );
    const blue = buildHumanoid(
      scene,
      'blue',
      1.6,
      appearanceFromIndices({ shirt: 0, pants: 0, skin: 0, hair: 0 }),
      0,
      0,
    );
    expect(scene.materials.length).toBeLessThanOrEqual(MATERIAL_CAP);
    const shirtMesh = (prefix: string): Mesh => {
      const mesh = scene.meshes.find(
        (m): m is Mesh =>
          m instanceof Mesh &&
          m.name.startsWith(`${prefix}-body-`) &&
          (m.material?.name ?? '').includes('-shirt:'),
      );
      if (!mesh) throw new Error(`no shirt on ${prefix}`);
      return mesh;
    };
    const a = shirtMesh('red');
    const b = shirtMesh('blue');
    expect(a.material).toBe(b.material);
    const ca = a.getVerticesData(VertexBuffer.ColorKind)!;
    const cb = b.getVerticesData(VertexBuffer.ColorKind)!;
    expect([ca[0], ca[1], ca[2]]).not.toEqual([cb[0], cb[1], cb[2]]);
    red.dispose();
    blue.dispose();
  });
});
