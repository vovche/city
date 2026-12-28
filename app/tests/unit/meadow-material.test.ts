import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import type { Effect } from '@babylonjs/core/Materials/effect';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Scene } from '@babylonjs/core/scene';
import { applyTuft, createMeadowMaterial } from '../../src/render/okh-art/meadow-material';

test('classic grass can read the eye position without a scene uniform block', async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    expect(engine.supportsUniformBuffers).toBe(false);
    const mesh = new Mesh('tuft', scene);
    applyTuft(mesh);
    const { material } = createMeadowMaterial(scene);
    mesh.material = material;
    let compiled: Effect | undefined;
    material.onEffectCreatedObservable.add(({ effect }) => {
      compiled = effect;
    });
    await material.forceCompilationAsync(mesh, { useInstances: true });
    const vertex = compiled!.vertexSourceCode;
    expect(vertex).toContain('root - vEyePosition.xyz');
    expect(vertex).toContain('uniform vec4 vEyePosition;');
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
