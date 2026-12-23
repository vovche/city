// Window look for the Okhtyrka city: interior mapping
// with an analytic ray-box reveal, white frames/sashes for the kit-atlas windows (block windows
// and doors), curtains/tulle/blinds and warm daytime-lit rooms chosen per window by a world-space
// hash, plus a restrained sky reflection. Injected into StandardMaterial next to the facade
// plugin. No new meshes, no textures: the glass is found by the kit-atlas cell slot (robust for
// block windows), by `height < WINDOW_GLASS_HEIGHT` of an atlas `-nha` texture (OKH-W3-B1), or by
// the dark navy colour key when there is no relief companion. GLSL chunks live in window-shader.ts.
import { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { Scene } from '@babylonjs/core/scene';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { StandardMaterial as StandardMaterialType } from '@babylonjs/core/Materials/standardMaterial';
import { isFacadeMaterial } from './facade-plugin';
import { getAtlasRelief } from './shared-textures';
import {
  windowBeforeFog,
  windowDefinitions,
  windowUpdateDiffuse,
  type WindowShaderOptions,
} from './window-shader';
import { compiledWith } from './fast-draws';

export const WINDOW_PLUGIN_NAME = 'BellWindow';
export const WINDOW_DEFINE = 'BELL_WINDOW_LOOK';
/** Defined for the kit atlas: windows are recognised by their atlas cell slot. */
export const KIT_DEFINE = 'BELL_KIT_WINDOWS';
/** Defined when the material's atlas has a ready relief texture (sampler `bellNha`, texel `bellNhaT`). */
export const NHA_DEFINE = 'BELL_NHA';
/** Defined when the ZP window room atlas is bound to the scene (strength is a uniform). */
export const WINDOW_ROOM_ATLAS_DEFINE = 'BELL_ROOM_ATLAS';

/** Glass is where the relief height is below this (facade_relief.GLASS_HEIGHT_MAX in map/generator). */
export const WINDOW_GLASS_HEIGHT = 0.35;
/** Kit atlas layout (build_kit_atlas.py): 8 x 8 cells of 256 px, window glass inside an 8.5 px gutter. */
export const KIT_ATLAS_GRID = 8;
export const KIT_CELL_INNER_START = 8.5 / 256;
export const KIT_CELL_INNER_SIZE = 239 / 256;

/** Room cell on the wall plane: width along the wall and height (m); depth behind the glass (m). */
export const WINDOW_ROOM_WIDTH_M = 3;
export const WINDOW_ROOM_HEIGHT_M = 2.8;
export const WINDOW_ROOM_DEPTH_M = 4.5;
/** Share of rooms with the light on at night. */
export const WINDOW_LIT_PROBABILITY = 0.45;
/** Glass is only keyed on (near-)vertical surfaces: |normal.y| below this. */
export const WINDOW_MAX_NORMAL_Y = 0.5;

const SHADER_OPTIONS: WindowShaderOptions = {
  define: WINDOW_DEFINE,
  nhaDefine: NHA_DEFINE,
  kitDefine: KIT_DEFINE,
  glassHeight: WINDOW_GLASS_HEIGHT,
  maxNormalY: WINDOW_MAX_NORMAL_Y,
  kitCellStart: KIT_CELL_INNER_START,
  kitCellSize: KIT_CELL_INNER_SIZE,
};

/** Scene-level night flag; read by the plugin on every draw (frozen materials included). */
const nightByScene = new WeakMap<Scene, boolean>();
const roomAtlasByScene = new WeakMap<Scene, BaseTexture>();
const roomAtlasMixByScene = new WeakMap<Scene, number>();

/** Binds the shared ZP window room atlas (call before materials compile; mix is live). */
export function setWindowRoomAtlas(scene: Scene, atlas: BaseTexture): void {
  roomAtlasByScene.set(scene, atlas);
}

/** 0 keeps the procedural room, 1 uses the atlas rooms. Uniform, so no recompile. */
export function setWindowRoomAtlasMix(scene: Scene, mix: number): void {
  const next = Math.min(1, Math.max(0, mix));
  if ((roomAtlasMixByScene.get(scene) ?? 0) === next) return;
  roomAtlasMixByScene.set(scene, next);
  for (const material of scene.materials) {
    if (material.pluginManager?.getPlugin(WINDOW_PLUGIN_NAME)) {
      material.markAsDirty(Material.MiscDirtyFlag);
    }
  }
}

export function isWindowNight(scene: Scene): boolean {
  return nightByScene.get(scene) ?? false;
}

/**
 * Switches the window rooms between day and night. The value is a uniform, so nothing recompiles;
 * the one `markAsDirty` per window material only makes the frozen ones rebind once. Returns whether
 * anything changed (a repeated call is free).
 */
export function setWindowNight(scene: Scene, night: boolean): boolean {
  if (isWindowNight(scene) === night) return false;
  nightByScene.set(scene, night);
  for (const material of scene.materials) {
    if (material.pluginManager?.getPlugin(WINDOW_PLUGIN_NAME)) {
      material.markAsDirty(Material.MiscDirtyFlag);
    }
  }
  return true;
}

const KIT_ATLAS = /kit[-_]atlas/i;

function diffuseOf(material: Material) {
  return (material as StandardMaterialType).diffuseTexture ?? null;
}

/** The ready relief texture of a material's atlas, or undefined (none, still loading, or failed). */
function readyRelief(material: Material) {
  const relief = getAtlasRelief(diffuseOf(material));
  return relief?.state === 'ready' ? relief.texture : undefined;
}

/** Whether the atlas is the kit atlas, whose window cells are bound to rooms (name or texture url). */
function isKitAtlas(material: Material): boolean {
  if (KIT_ATLAS.test(material.name ?? '')) return true;
  const texture = diffuseOf(material) as { url?: string | null; name?: string } | null;
  return KIT_ATLAS.test(texture?.url ?? texture?.name ?? '');
}

export class WindowPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, WINDOW_PLUGIN_NAME, 210, {
      [WINDOW_DEFINE]: false,
      [KIT_DEFINE]: false,
      [NHA_DEFINE]: false,
      [WINDOW_ROOM_ATLAS_DEFINE]: false,
    });
    this.registerForExtraEvents = true; // hardBindForSubMesh
    this._enable(true);
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    defines[WINDOW_DEFINE] = isFacadeMaterial(this._material);
    defines[KIT_DEFINE] = this._material.name ? isKitAtlas(this._material) : false;
    defines[NHA_DEFINE] =
      defines[WINDOW_DEFINE] === true && readyRelief(this._material) !== undefined;
    defines[WINDOW_ROOM_ATLAS_DEFINE] =
      defines[WINDOW_DEFINE] === true && roomAtlasByScene.has(this._material.getScene());
  }

  /** A relief that is still downloading holds the material back: it compiles once, with the final look. */
  override isReadyForSubMesh(): boolean {
    if (!isFacadeMaterial(this._material)) return true;
    return getAtlasRelief(diffuseOf(this._material))?.state !== 'loading';
  }

  override getSamplers(samplers: string[]): void {
    samplers.push('bellNha', 'bellRoomAtlas');
  }

  override getClassName(): string {
    return 'WindowPlugin';
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'bellWindow', size: 4, type: 'vec4' },
        { name: 'bellRoomMix', size: 4, type: 'vec4' },
      ],
      fragment: 'uniform vec4 bellWindow;\nuniform vec4 bellRoomMix;',
    };
  }

  /**
   * x: night (0/1), y: room depth (m), z: lit-room probability, w: kit-atlas grid (rooms follow the
   * window cell) or 0 (rooms are world-space bays). Bound on every draw (frozen), with the relief.
   */
  override hardBindForSubMesh(
    ubo: UniformBuffer,
    scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
    if (!compiledWith(subMesh, WINDOW_DEFINE)) return;
    const relief = readyRelief(this._material);
    if (relief) ubo.setTexture('bellNha', relief);
    const atlas = roomAtlasByScene.get(scene);
    if (atlas) ubo.setTexture('bellRoomAtlas', atlas);
    ubo.updateFloat4('bellRoomMix', roomAtlasMixByScene.get(scene) ?? 0, 0, 0, 0);
    ubo.updateFloat4(
      'bellWindow',
      isWindowNight(scene) ? 1 : 0,
      WINDOW_ROOM_DEPTH_M,
      WINDOW_LIT_PROBABILITY,
      isKitAtlas(this._material) ? KIT_ATLAS_GRID : 0,
    );
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: windowDefinitions(SHADER_OPTIONS),
      // Before the facade plugin (priority 215): the key needs the raw texel.
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: windowUpdateDiffuse(SHADER_OPTIONS),
      CUSTOM_FRAGMENT_BEFORE_FOG: windowBeforeFog(SHADER_OPTIONS),
    };
  }
}

/** Registers the plugin for every StandardMaterial created from now on (see registerFacadePlugin). */
export function registerWindowPlugin(): void {
  RegisterMaterialPlugin(WINDOW_PLUGIN_NAME, material =>
    material instanceof StandardMaterial ? new WindowPlugin(material) : null,
  );
}
