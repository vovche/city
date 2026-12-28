// Classic materials use screen derivatives even when the mesh has normals and no bump map.
// In GLSL ES 1.00 the extension needs to be enabled before the first declaration.
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

const NAME = 'WebGL1Footprint';
export function webGL1Derivatives(engine: AbstractEngine): string {
  if ((engine as Engine).webGLVersion !== 1) return '';
  // The paint, brick and cloth shaders all have minimum line widths.
  return engine.getCaps().standardDerivatives
    ? '#extension GL_OES_standard_derivatives : enable\n'
    : '#define fwidth(v) ((v) * 0.0)\n';
}

// Use the base mip for leaves. For an unlit StandardMaterial without normals Babylon still
// computes a face normal with cross(dFdx(position), dFdy(position)). Give it a finite up vector.
const FIXED = `
vec2 bellFixedDx(vec2 uv) { return vec2(1.0, 0.0); }
vec2 bellFixedDy(vec2 uv) { return vec2(0.0, 1.0); }
vec3 bellFixedDx(vec3 p) { return vec3(0.0, 0.0, 1.0); }
vec3 bellFixedDy(vec3 p) { return vec3(1.0, 0.0, 0.0); }
#define dFdx(v) bellFixedDx(v)
#define dFdy(v) bellFixedDy(v)
`;

class Footprint extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, NAME, 1, {});
    this._enable(true);
  }

  override getCustomCode(stage: string): Record<string, string> | null {
    if (stage !== 'fragment') return null;
    const engine = this._material.getScene().getEngine();
    return {
      CUSTOM_FRAGMENT_EXTENSION: webGL1Derivatives(engine),
      CUSTOM_FRAGMENT_DEFINITIONS: engine.getCaps().standardDerivatives ? '' : FIXED,
    };
  }
}

/** Register before any classic materials are constructed, including the unlit splash effects. */
export function registerWebGL1Footprint(engine: Engine): void {
  if (engine.webGLVersion !== 1) return;
  RegisterMaterialPlugin(NAME, material =>
    (material instanceof StandardMaterial || material instanceof PBRMaterial) &&
    (material.getScene().getEngine() as Engine).webGLVersion === 1
      ? new Footprint(material)
      : null,
  );
}

/** Car reflections use a mip bias when the driver cannot select an absolute mip level. */
export function reflectionLod(material: Material): Record<string, string> {
  const engine = material.getScene().getEngine() as Engine;
  if (engine.webGLVersion !== 1) return {};
  return {
    CUSTOM_FRAGMENT_EXTENSION: engine.getCaps().textureLOD
      ? '#extension GL_EXT_shader_texture_lod : enable'
      : '#define texture2DLodEXT(image, uv, lod) texture2D(image, uv, lod)',
  };
}
