// Okhtyrka summer sky (realism gap 6): gradient + drifting procedural clouds from the shared
// noise tile, and the display palette the city fog / clear colour match so distant terrain
// melts into the horizon instead of sitting on a white sheet. Works on every quality preset:
// graded presets paint the tone-mapped fog colour as the horizon, `low` paints the raw palette.
import { fragmentUniforms } from './fragment-uniforms';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Scene } from '@babylonjs/core/scene';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { CITY_FULL_SUN, CITY_SKY, toneMapDisplay, type Rgb } from './sky-palette';
import { SKY_SHADER_DEFINE, SKY_STARS_DEFINE, skyCustomCode } from './sky-shader';
import { skyNoiseTexture } from './sky-noise';
import { sunMapState } from './sun/sun-map';

export { CITY_FULL_SUN, CITY_SKY, toneMapDisplay, type Rgb } from './sky-palette';

export const SKY_PLUGIN_NAME = 'BellCitySky';
export const SKY_DEFINE = SKY_SHADER_DEFINE;
export const SKY_RADIUS_M = 9000;
/** Below the default index of transparent meshes. */
const FIRST_TRANSPARENT = -1;

export interface CitySkyState {
  graded: boolean;
  night: boolean;
  /** display-space horizon colour, also the scene clear colour and sky horizon */
  horizon: Rgb;
  zenith: Rgb;
  cloudLight: Rgb;
  cloudShadow: Rgb;
  coverage: number;
  /** display-space glow of the horizon on the sun's side, of the sky around the sun, and its disc */
  sunHaze: Rgb;
  sunGlow: Rgb;
  sunDisc: number;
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
      sunHaze: CITY_SKY.day.sunHaze,
      sunGlow: CITY_SKY.day.sunGlow,
      sunDisc: CITY_SKY.day.sunDisc,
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

/** `low` keeps its cheap sky. */
const starsVisible = (state: CitySkyState): boolean => state.night && state.graded;

/** Recomputes palette, display horizon and water working colours for a look change. */
export function configureCitySky(scene: Scene, look: CitySkyLook): CitySkyState {
  const state = stateFor(scene);
  const palette = look.night ? CITY_SKY.night : CITY_SKY.day;
  const water = look.graded ? CITY_SKY.waterGraded : CITY_SKY.waterDisplay;
  const stars = starsVisible(state);
  state.graded = look.graded;
  state.night = look.night;
  if (stars !== starsVisible(state)) state.sky?.material?.markDirty(true);
  state.horizon = look.graded
    ? toneMapDisplay(palette.hazeInput, look.exposure, look.contrast)
    : palette.hazeInput;
  // The ungraded look writes display values directly: fog and horizon are the same colour.
  state.fogColor = look.graded ? palette.hazeInput : state.horizon;
  state.zenith = palette.zenith;
  state.cloudLight = palette.cloudLight;
  state.cloudShadow = palette.cloudShadow;
  state.coverage = palette.coverage;
  state.sunHaze = palette.sunHaze;
  state.sunGlow = palette.sunGlow;
  state.sunDisc = palette.sunDisc;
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
    super(material, SKY_PLUGIN_NAME, 240, {
      [SKY_DEFINE]: false,
      [SKY_STARS_DEFINE]: false,
    });
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[SKY_DEFINE] = true;
    const state = states.get(this._material.getScene());
    defines[SKY_STARS_DEFINE] = state !== undefined && starsVisible(state);
  }

  override getClassName(): string {
    return 'CitySkyPlugin';
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bellSkyTex');
  }

  override getUniforms() {
    return fragmentUniforms([
      { name: 'bellSkyA', size: 4, type: 'vec4' },
      { name: 'bellSkyB', size: 4, type: 'vec4' },
      { name: 'bellSkyC', size: 4, type: 'vec4' },
      { name: 'bellSkyD', size: 4, type: 'vec4' },
      { name: 'bellSkyE', size: 4, type: 'vec4' },
      { name: 'bellSkyF', size: 4, type: 'vec4' },
      { name: 'bellSkyG', size: 4, type: 'vec4' },
    ]);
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
  const { sunHaze, sunGlow } = state;
  // The fogged city has the haze of the sun's side only together with the sun map.
  const haze = sunMapState(scene)?.retired === false ? 1 : 0;
  ubo.updateFloat4(
    'bellSkyF',
    sunHaze[0] * haze,
    sunHaze[1] * haze,
    sunHaze[2] * haze,
    state.graded ? 1 : 0,
  );
  ubo.updateFloat4('bellSkyG', sunGlow[0], sunGlow[1], sunGlow[2], state.sunDisc);
  const sun = scene.lights.find(light => light.name === 'sun') as DirectionalLight | undefined;
  if (sun) {
    const d = sun.direction;
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    ubo.updateFloat4(
      'bellSkyE',
      -d.x / len,
      -d.y / len,
      -d.z / len,
      Math.min(sun.intensity / CITY_FULL_SUN, 1),
    );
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
  // Opaque, but drawn with the transparent things, first of them: the clouds are then painted only
  // where no house or road covers them.
  material.transparencyMode = Material.MATERIAL_ALPHABLEND;
  material.alphaMode = Constants.ALPHA_DISABLE;
  material.imageProcessingConfiguration = new ImageProcessingConfiguration();
  material.imageProcessingConfiguration.isEnabled = false;
  new CitySkyPlugin(material);
  sky.material = material;
  sky.infiniteDistance = true;
  sky.alphaIndex = FIRST_TRANSPARENT;
  sky.isPickable = false;
  sky.alwaysSelectAsActiveMesh = true;
  sky.doNotSyncBoundingInfo = true;
  state.sky = sky;
  return sky;
}
