import { describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import type { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import {
  createHeadlights,
  HEADLIGHT_INTENSITY,
  HEADLIGHTS_NAME,
  type HeadlightPose,
} from '../../src/render/okh-art/headlights';

describe('okh headlights', () => {
  test('follows the driven car, goes dark on exit and cleans up', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    for (let i = 0; i < 4; i++) new HemisphericLight(`other-${i}`, Vector3.Up(), scene);
    let car: HeadlightPose | null = null;
    const headlights = createHeadlights(scene, 'night', () => car);
    const light = scene.getLightByName(HEADLIGHTS_NAME) as SpotLight;
    const frame = (): void => void scene.onBeforeRenderObservable.notifyObservers(scene);

    expect(scene.lights[0]).toBe(light);
    frame();
    expect(light.intensity).toBe(0);

    car = { x: 10, y: 5, z: 20, yaw: Math.PI / 2 };
    frame();
    expect(light.intensity).toBe(HEADLIGHT_INTENSITY.night);
    expect(light.position.x).toBeLessThan(10);
    expect(light.position.z).toBeCloseTo(20);
    expect(light.direction.x).toBeLessThan(-0.9);
    expect(light.direction.y).toBeLessThan(0);

    car = null;
    frame();
    expect(light.intensity).toBe(0);
    expect(light.isEnabled()).toBe(true);

    headlights.dispose();
    expect(scene.getLightByName(HEADLIGHTS_NAME)).toBeNull();
    scene.dispose();
    engine.dispose();
  });
});
