// Headlights of the player's car for the dusk/night city: one warm, wide, shadowless spot.
// The light stays in the scene for the whole session and only its intensity and transform change,
// so no shader variant is rebuilt while driving (frozen materials would not pick up a new one).
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Light } from '@babylonjs/core/Lights/light';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import type { Scene } from '@babylonjs/core/scene';

export const HEADLIGHTS_NAME = 'okh-headlights';
export const HEADLIGHT_INTENSITY = { dusk: 4, night: 7 } as const;
/** Just past the front bumper, so the car body stays behind the cone. */
export const HEADLIGHT_FORWARD_M = 2.3;
/** Higher than real lamps: a grazing beam barely lights a Lambert road. */
export const HEADLIGHT_HEIGHT_M = 2.6;
/** The beam axis meets a flat road this far ahead of the lamp. */
export const HEADLIGHT_AIM_M = 24;
const RANGE_M = 60;
const CONE_ANGLE_RAD = (84 * Math.PI) / 180;
/** Cosine power across the cone: fades the edge out and tames the near field. */
const EXPONENT = 14;

export interface HeadlightPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/**
 * Create before city materials compile. `pose` returns the driven car or null when the player is
 * not driving; it is read before every rendered frame.
 */
export function createHeadlights(
  scene: Scene,
  time: keyof typeof HEADLIGHT_INTENSITY,
  pose: () => HeadlightPose | null,
): { dispose(): void } {
  const light = new SpotLight(
    HEADLIGHTS_NAME,
    Vector3.Zero(),
    new Vector3(0, 0, -1),
    CONE_ANGLE_RAD,
    EXPONENT,
    scene,
  );
  light.diffuse = new Color3(1, 0.87, 0.66);
  light.specular = Color3.Black();
  light.range = RANGE_M;
  // The same falloff on Standard and PBR materials (PBR would otherwise use inverse square).
  light.falloffType = Light.FALLOFF_STANDARD;
  light.intensity = 0;
  // Sorted first, so materials limited to four lights never drop it.
  light.renderPriority = 1;

  const update = (): void => {
    const car = pose();
    if (!car) {
      light.intensity = 0;
      return;
    }
    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    light.position.set(
      car.x + fx * HEADLIGHT_FORWARD_M,
      car.y + HEADLIGHT_HEIGHT_M,
      car.z + fz * HEADLIGHT_FORWARD_M,
    );
    light.direction.set(fx, -HEADLIGHT_HEIGHT_M / HEADLIGHT_AIM_M, fz).normalize();
    light.intensity = HEADLIGHT_INTENSITY[time];
  };
  const observer = scene.onBeforeRenderObservable.add(update);

  return {
    dispose() {
      scene.onBeforeRenderObservable.remove(observer);
      light.dispose();
    },
  };
}
