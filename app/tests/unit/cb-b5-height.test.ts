import { expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import {
  getHeightfieldState,
  attachHeightfield,
  stageHeightfield,
} from '../../src/render/city-heightfield';

test('roof limits and shadow texture switch together, rejected maps release the candidate only', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    const map = {
      meta: {
        image: 'heightfield.png',
        size: 2,
        x0: 0,
        z0: 0,
        width: 10,
        depth: 10,
        heightScale: 1,
        groundMin: 0,
        groundRange: 10,
      },
      rgba: new Uint8Array(16),
    };
    const first = attachHeightfield(scene, map);
    const count = scene.textures.length;
    const next = { ...map, rgba: new Uint8Array(16).fill(20) };
    const cancelled = stageHeightfield(scene, next);
    expect(getHeightfieldState(scene)).toBe(first);
    cancelled.discard();
    cancelled.discard();
    expect(scene.textures.length).toBe(count);
    const ready = stageHeightfield(scene, next);
    ready.commit();
    ready.discard();
    expect(getHeightfieldState(scene)?.rgba).toBe(next.rgba);
    expect(scene.textures.includes(first.texture)).toBe(false);
    expect(scene.textures.length).toBe(count);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
