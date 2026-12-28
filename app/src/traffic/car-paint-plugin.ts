// The look shared by every car: a StandardMaterial plus the shader of car-paint-shader.ts. The sky
// colours come from the city sky each time the material is bound, so day and night just change.
import { reflectionLod } from '../render/webgl1-fragment';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import { getCitySkyState, type Rgb } from '../render/city-sky';
import { hasPageLight } from '../render/light/page-light-state';
import { isWindowNight } from '../render/window-plugin';
import { DENT_ATTRIBUTE, LOOK_ATTRIBUTE } from './car-instances';
import { WHEEL_ATTRIBUTE } from './car-parts';
import {
  CAR_FRAGMENT_DEFINITIONS,
  CAR_FRAGMENT_DIFFUSE,
  CAR_FRAGMENT_REFLECTION,
  CAR_PAINT_DEFINE,
  CAR_VERTEX_DEFINITIONS,
  CAR_VERTEX_POSITION,
} from './car-paint-shader';
import { acquireCarSky, releaseCarSky } from './car-sky';

/** Listed in render/shader-guard.ts, which takes a broken plugin off its material. */
export const CAR_PAINT_PLUGIN_NAME = 'BellCarPaint';
/** Body roll, pitch and height over the wheels; only the player's cars have it. */
export const LEAN_ATTRIBUTE = 'carLean';

const PLUGIN_PRIORITY = 180;
const SAMPLER = 'bellCarSky';
const COLOURS = ['bellCarHorizon', 'bellCarZenith', 'bellCarSun', 'bellCarSunColour'] as const;
/** Sky of a scene without the city (editor previews, tests). */
const PLAIN_HORIZON: Rgb = [0.7, 0.78, 0.86];
const PLAIN_ZENITH: Rgb = [0.3, 0.52, 0.84];

export class CarPaintPlugin extends MaterialPluginBase {
  private readonly sky: BaseTexture;

  constructor(material: Material) {
    super(material, CAR_PAINT_PLUGIN_NAME, PLUGIN_PRIORITY, { [CAR_PAINT_DEFINE]: false });
    this.sky = acquireCarSky(material.getScene());
    this._enable(true);
  }

  override getClassName(): string {
    return 'CarPaintPlugin';
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[CAR_PAINT_DEFINE] = true;
  }

  override getAttributes(attributes: string[]): void {
    attributes.push(WHEEL_ATTRIBUTE, LOOK_ATTRIBUTE, DENT_ATTRIBUTE, LEAN_ATTRIBUTE);
  }

  override getSamplers(samplers: string[]): void {
    samplers.push(SAMPLER);
  }

  override getActiveTextures(textures: BaseTexture[]): void {
    textures.push(this.sky);
  }

  override hasTexture(texture: BaseTexture): boolean {
    return texture === this.sky;
  }

  override dispose(): void {
    releaseCarSky(this._material.getScene());
  }

  override isReadyForSubMesh(): boolean {
    return this.sky.isReadyOrNotBlocking();
  }

  override getUniforms() {
    return {
      ubo: COLOURS.map(name => ({ name, size: 4, type: 'vec4' })),
      fragment: COLOURS.map(name => `uniform vec4 ${name};`).join('\n'),
    };
  }

  override bindForSubMesh(ubo: UniformBuffer, scene: Scene): void {
    const sky = getCitySkyState(scene);
    const night = isWindowNight(scene) ? 1 : 0;
    const [hr, hg, hb] = sky?.waterHorizon ?? PLAIN_HORIZON;
    const [zr, zg, zb] = sky?.waterZenith ?? PLAIN_ZENITH;
    ubo.updateFloat4('bellCarHorizon', hr, hg, hb, night);
    ubo.updateFloat4('bellCarZenith', zr, zg, zb, 0);
    const sun = sunOf(scene);
    const length = sun ? sun.direction.length() || 1 : 1;
    const { x, y, z } = sun?.direction ?? { x: 0, y: -1, z: 0 };
    ubo.updateFloat4('bellCarSun', -x / length, -y / length, -z / length, 0);
    const strength = sun && sun.isEnabled() ? sun.intensity * (night ? 0.25 : 1) : 0;
    const { r, g, b } = sun?.diffuse ?? Color3.White();
    ubo.updateFloat4('bellCarSunColour', r * strength, g * strength, b * strength, 0);
    ubo.setTexture(SAMPLER, this.sky);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex')
      return {
        CUSTOM_VERTEX_DEFINITIONS: CAR_VERTEX_DEFINITIONS,
        CUSTOM_VERTEX_UPDATE_POSITION: CAR_VERTEX_POSITION,
      };
    if (shaderType !== 'fragment') return null;
    return {
      ...reflectionLod(this._material),
      CUSTOM_FRAGMENT_DEFINITIONS: `uniform sampler2D ${SAMPLER};\n${CAR_FRAGMENT_DEFINITIONS}`,
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: CAR_FRAGMENT_DIFFUSE,
      // On pages the light plugin ends the shader, with its own reflections.
      ...(!hasPageLight(this._material.getScene()) && {
        CUSTOM_FRAGMENT_BEFORE_FOG: CAR_FRAGMENT_REFLECTION,
      }),
    };
  }
}

/** The one directional light of the city. */
export function sunOf(scene: Scene): DirectionalLight | null {
  for (const light of scene.lights) if (light instanceof DirectionalLight) return light;
  return null;
}

/** Lit like the city (gamma-space StandardMaterial), with the car shader on top. */
export function createCarMaterial(scene: Scene, name: string): StandardMaterial {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.White();
  // The shader draws its own reflections and sun; Babylon's highlight would double them.
  material.specularColor = Color3.Black();
  material.ambientColor = Color3.Black();
  material.emissiveColor = Color3.Black();
  new CarPaintPlugin(material);
  return material;
}

const plainMaterials = new WeakMap<Scene, StandardMaterial>();

/** Material of cars without an atlas: the far silhouettes and the player's car. */
export function plainCarMaterial(scene: Scene): StandardMaterial {
  let material = plainMaterials.get(scene);
  if (!material) {
    material = createCarMaterial(scene, 'cars/plain');
    plainMaterials.set(scene, material);
  }
  return material;
}

export function disposePlainCarMaterial(scene: Scene): void {
  plainMaterials.get(scene)?.dispose();
  plainMaterials.delete(scene);
}
