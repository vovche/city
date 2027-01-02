// Ends the shader of a Standard or PBR material with the light of the town. It reads no uniforms of
// its own: the frame block and the shared maps stay bound for the whole frame (babylon-light.ts).
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';
import { LIGHT_DEFINES, LIGHT_DEFINITIONS, PAGE_LIGHT_DEFINE } from './babylon-light-glsl';
import { PBR_END, STANDARD_END } from './babylon-light-glsl';
import { lightClassOf, type LightClass } from './babylon-light-kinds';

/** Listed in render/shader-guard.ts, which takes a broken plugin off its material. */
export const PAGE_LIGHT_PLUGIN = 'BellPageLight';
/** After every other plugin: it has the last word on the defines and on the colour. */
const LAST = 900;
/**
 * Babylon's own light, fog and tone curve. Without them a shader is a third as long, and a change of
 * lights, fog or quality never compiles anything again.
 */
const REPLACED =
  /^(LIGHT\d+|(DIRLIGHT|POINTLIGHT|SPOTLIGHT|HEMILIGHT|SHADOW)\w*|SPECULARTERM|FOG|IMAGEPROCESSING|REFLECTION|BELL_HEIGHTFIELD|BELL_HF_GROUND|BELL_SUN_MAP|BELL_LAMPS|BELL_ZP_GROUND)$/;

// Babylon calls the plugin even on clean submeshes. New light slots are added on dirty
// passes. Remember the names only: other plugins can switch the values back on every frame.
const switches = new WeakMap<object, readonly string[]>();

function lightSwitches(defines: Record<string, unknown>): readonly string[] {
  if (defines.isDirty === false) {
    const saved = switches.get(defines);
    if (saved) return saved;
  }
  const names = Object.keys(defines).filter(name => REPLACED.test(name));
  switches.set(defines, names);
  return names;
}

export interface ProgramBinder {
  /** Phones: shaders with `LEAN`. */
  readonly lean: boolean;
  /** Wires the frame block and the shared maps of a program Babylon has just put in use. */
  connect(program: WebGLProgram): void;
}

export class PageLightPlugin extends MaterialPluginBase {
  private lightName?: string;
  private light?: LightClass;

  constructor(
    material: Material,
    private readonly binder: ProgramBinder,
  ) {
    super(material, PAGE_LIGHT_PLUGIN, LAST, {
      [PAGE_LIGHT_DEFINE]: false,
      [LIGHT_DEFINES.dust]: false,
      [LIGHT_DEFINES.glow]: false,
      [LIGHT_DEFINES.own]: false,
      [LIGHT_DEFINES.rough]: 0,
      [LIGHT_DEFINES.f0]: 0,
      SUN_MAP: false,
      LEAN: false,
    });
    this.registerForExtraEvents = true; // hardBindForSubMesh, also for frozen materials
    this._enable(true);
  }

  override getClassName(): string {
    return 'PageLightPlugin';
  }

  override prepareDefines(defines: Record<string, unknown>): void {
    const name = this._material.name ?? '';
    if (!this.light || this.lightName !== name) {
      this.lightName = name;
      this.light = lightClassOf(name);
    }
    const { kind, rough, f0 } = this.light;
    for (const key of lightSwitches(defines)) if (defines[key] === true) defines[key] = false;
    defines[PAGE_LIGHT_DEFINE] = true;
    defines[LIGHT_DEFINES.dust] = kind === 'dust';
    defines[LIGHT_DEFINES.glow] = kind === 'glow';
    defines[LIGHT_DEFINES.own] = kind === 'lit';
    defines[LIGHT_DEFINES.rough] = rough;
    defines[LIGHT_DEFINES.f0] = f0;
    defines.SUN_MAP = true;
    defines.LEAN = this.binder.lean;
  }

  override hardBindForSubMesh(
    _ubo: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
    const context = subMesh.effect?.getPipelineContext() as { program?: WebGLProgram } | null;
    if (context?.program) this.binder.connect(context.program);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: LIGHT_DEFINITIONS,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR:
        this._material instanceof PBRMaterial ? PBR_END : STANDARD_END,
    };
  }
}
