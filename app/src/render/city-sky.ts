// Okhtyrka summer sky (realism gap 6): gradient + drifting procedural clouds from the shared
// noise tile, and the display palette the city fog / clear colour match so distant terrain
// melts into the horizon instead of sitting on a white sheet. Works on every quality preset:
// graded presets paint the tone-mapped fog colour as the horizon, `low` paints the raw palette.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Scene } from '@babylonjs/core/scene';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { SKY_SHADER_DEFINE, skyCustomCode } from './sky-shader';
import { skyNoiseTexture } from './sky-noise';

export type Rgb = readonly [number, number, number];

export const SKY_PLUGIN_NAME = 'BellCitySky';
export const SKY_DEFINE = SKY_SHADER_DEFINE;
export const SKY_RADIUS_M = 9000;

/** Sky / haze palette: working-space fog input plus display colours (sRGB 0..1). */
export const CITY_SKY = {
  day: {
    hazeInput: [0.66, 0.75, 0.84] as Rgb,
    zenith: [0.3, 0.52, 0.84] as Rgb,
    cloudLight: [0.98, 0.97, 0.94] as Rgb,
    cloudShadow: [0.69, 0.76, 0.84] as Rgb,
    coverage: 0.86,
  },
  night: {
    hazeInput: [0.05, 0.065, 0.11] as Rgb,
    zenith: [0.012, 0.02, 0.06] as Rgb,
    cloudLight: [0.16, 0.18, 0.25] as Rgb,
    cloudShadow: [0.04, 0.05, 0.08] as Rgb,
    coverage: 0.6,
  },
  /** Working-space water colours for the graded look (chosen so ACES lands on natural tones). */
  waterGraded: {
    dayZenith: [0.35, 0.55, 0.86] as Rgb,
    dayDeepGreen: [0.37, 0.43, 0.32] as Rgb,
    dayDeepBlue: [0.3, 0.39, 0.45] as Rgb,
    nightZenith: [0.03, 0.04, 0.09] as Rgb,
    nightDeepGreen: [0.05, 0.06, 0.055] as Rgb,
    nightDeepBlue: [0.04, 0.055, 0.07] as Rgb,
  },
  /** Display-space water colours for `low` (no tone mapping). */
  waterDisplay: {
    dayZenith: [0.3, 0.52, 0.84] as Rgb,
    dayDeepGreen: [0.24, 0.29, 0.22] as Rgb,
    dayDeepBlue: [0.21, 0.27, 0.31] as Rgb,
    nightZenith: [0.012, 0.02, 0.06] as Rgb,
    nightDeepGreen: [0.025, 0.032, 0.028] as Rgb,
    nightDeepBlue: [0.024, 0.032, 0.042] as Rgb,
  },
} as const;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const toLinear = (c: number): number => Math.pow(clamp01(c), 2.2);
const toGamma = (c: number): number => Math.pow(clamp01(c), 1 / 2.2);

/** Babylon's ACESFilmicToneMapping matrices, row-major (same as imageProcessingFunctions). */
function acesFitted(v: [number, number, number]): [number, number, number] {
  const r = 0.59719 * v[0] + 0.35458 * v[1] + 0.04823 * v[2];
  const g = 0.076 * v[0] + 0.90834 * v[1] + 0.01566 * v[2];
  const b = 0.0284 * v[0] + 0.13383 * v[1] + 0.83777 * v[2];
  const fit = (x: number): number =>
    (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
  const f = [fit(r), fit(g), fit(b)] as const;
  return [
    clamp01(1.60475 * f[0] - 0.53108 * f[1] - 0.07367 * f[2]),
    clamp01(-0.10208 * f[0] + 1.10813 * f[1] - 0.00605 * f[2]),
    clamp01(-0.00327 * f[0] - 0.07276 * f[1] + 1.07602 * f[2]),
  ];
}

/**
 * Display colour of a working-space value after the city grade (linearise, exposure, ACES,
 * gamma, contrast), exactly as StandardMaterial's image processing writes it.
 */
export function toneMapDisplay(rgb: Rgb, exposure: number, contrast: number): Rgb {
  const tm = acesFitted([
    toLinear(rgb[0]) * exposure,
    toLinear(rgb[1]) * exposure,
    toLinear(rgb[2]) * exposure,
  ]);
  const out = tm.map(value => {
    const v = toGamma(value);
    const high = v * v * (3 - 2 * v);
    return clamp01(
      contrast < 1 ? 0.5 + (v - 0.5) * contrast : v * (2 - contrast) + high * (contrast - 1),
    );
  });
  return [out[0]!, out[1]!, out[2]!];
}

export interface CitySkyState {
  graded: boolean;
  night: boolean;
  /** display-space horizon colour, also the scene clear colour and sky horizon */
  horizon: Rgb;
  zenith: Rgb;
  cloudLight: Rgb;
  cloudShadow: Rgb;
  coverage: number;
  /** working-space fog colour written into scene.fogColor */
  fogColor: Rgb;
  /** working-space water palette for the active grade */
  waterHorizon: Rgb;
  waterZenith: Rgb;
  waterDeepGreen: Rgb;
  waterDeepBlue: Rgb;
  time: number;
  sky: Mesh | null;
}

const states = new WeakMap<Scene, CitySkyState>();

export function getCitySkyState(scene: Scene): CitySkyState | undefined {
  return states.get(scene);
}

function stateFor(scene: Scene): CitySkyState {
  let state = states.get(scene);
  if (!state) {
    state = {
      graded: true,
      night: false,
      horizon: CITY_SKY.day.hazeInput,
      zenith: CITY_SKY.day.zenith,
      cloudLight: CITY_SKY.day.cloudLight,
      cloudShadow: CITY_SKY.day.cloudShadow,
      coverage: CITY_SKY.day.coverage,
      fogColor: CITY_SKY.day.hazeInput,
      waterHorizon: CITY_SKY.day.hazeInput,
      waterZenith: CITY_SKY.waterGraded.dayZenith,
      waterDeepGreen: CITY_SKY.waterGraded.dayDeepGreen,
      waterDeepBlue: CITY_SKY.waterGraded.dayDeepBlue,
      time: 0,
      sky: null,
    };
    states.set(scene, state);
  }
  return state;
}

export interface CitySkyLook {
  graded: boolean;
  night: boolean;
  exposure: number;
  contrast: number;
}

/** Recomputes palette, display horizon and water working colours for a look change. */
export function configureCitySky(scene: Scene, look: CitySkyLook): CitySkyState {
  const state = stateFor(scene);
  const palette = look.night ? CITY_SKY.night : CITY_SKY.day;
  const water = look.graded ? CITY_SKY.waterGraded : CITY_SKY.waterDisplay;
  state.graded = look.graded;
  state.night = look.night;
  state.horizon = look.graded
    ? toneMapDisplay(palette.hazeInput, look.exposure, look.contrast)
    : palette.hazeInput;
  // The ungraded look writes display values directly: fog and horizon are the same colour.
  state.fogColor = look.graded ? palette.hazeInput : state.horizon;
  state.zenith = palette.zenith;
  state.cloudLight = palette.cloudLight;
  state.cloudShadow = palette.cloudShadow;
  state.coverage = palette.coverage;
  state.waterHorizon = state.fogColor;
  state.waterZenith = look.night ? water.nightZenith : water.dayZenith;
  state.waterDeepGreen = look.night ? water.nightDeepGreen : water.dayDeepGreen;
  state.waterDeepBlue = look.night ? water.nightDeepBlue : water.dayDeepBlue;
  return state;
}

/** Drifting-cloud clock (seconds); the city render loop advances it each frame. */
export function advanceCitySky(scene: Scene): void {
  const state = states.get(scene);
  if (state) state.time = performance.now() / 1000;
}

export class CitySkyPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, SKY_PLUGIN_NAME, 240, { [SKY_DEFINE]: false });
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[SKY_DEFINE] = true;
  }

  override getClassName(): string {
    return 'CitySkyPlugin';
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bellSkyTex');
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'bellSkyA', size: 4, type: 'vec4' },
        { name: 'bellSkyB', size: 4, type: 'vec4' },
        { name: 'bellSkyC', size: 4, type: 'vec4' },
        { name: 'bellSkyD', size: 4, type: 'vec4' },
        { name: 'bellSkyE', size: 4, type: 'vec4' },
      ],
    };
  }

  override bindForSubMesh(ubo: UniformBuffer, scene: Scene): void {
    bindSkyUniforms(ubo, scene);
  }

  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    _subMesh: SubMesh,
  ): void {
    bindSkyUniforms(ubo, scene);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    return skyCustomCode(shaderType);
  }
}

function bindSkyUniforms(ubo: UniformBuffer, scene: Scene): void {
  const state = states.get(scene);
  if (!state) return;
  ubo.setTexture('bellSkyTex', skyNoiseTexture(scene));
  ubo.updateFloat4(
    'bellSkyA',
    state.horizon[0],
    state.horizon[1],
    state.horizon[2],
    state.night ? 1 : 0,
  );
  ubo.updateFloat4('bellSkyB', state.zenith[0], state.zenith[1], state.zenith[2], state.coverage);
  ubo.updateFloat4(
    'bellSkyC',
    state.cloudLight[0],
    state.cloudLight[1],
    state.cloudLight[2],
    state.time,
  );
  ubo.updateFloat4('bellSkyD', state.cloudShadow[0], state.cloudShadow[1], state.cloudShadow[2], 1);
  const sun = scene.lights.find(light => light.name === 'sun') as DirectionalLight | undefined;
  if (sun) {
    const d = sun.direction;
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    ubo.updateFloat4('bellSkyE', -d.x / len, -d.y / len, -d.z / len, clamp01(sun.intensity / 1.6));
  } else {
    ubo.updateFloat4('bellSkyE', 0.45, 0.56, 0.36, 0.5);
  }
}

/** Creates (once) the 9 km sky dome with its cloud plugin; enabled for every city preset. */
export function ensureCitySky(scene: Scene): Mesh {
  const state = stateFor(scene);
  if (state.sky && !state.sky.isDisposed()) return state.sky;
  const sky = MeshBuilder.CreateSphere(
    'city-sky',
    { diameter: SKY_RADIUS_M * 2, segments: 24 },
    scene,
  );
  const material = new StandardMaterial('city-sky-mat', scene);
  material.disableLighting = true;
  material.emissiveColor = Color3.White();
  material.backFaceCulling = false;
  material.disableDepthWrite = true;
  material.fogEnabled = false;
  material.imageProcessingConfiguration = new ImageProcessingConfiguration();
  material.imageProcessingConfiguration.isEnabled = false;
  new CitySkyPlugin(material);
  sky.material = material;
  sky.infiniteDistance = true;
  sky.isPickable = false;
  sky.alwaysSelectAsActiveMesh = true;
  sky.doNotSyncBoundingInfo = true;
  state.sky = sky;
  return sky;
}
