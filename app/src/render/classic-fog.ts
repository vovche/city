// Fog like three.js r128 `Fog`.
//
// three computes `smoothstep(near, far, depth)` where `depth` is the distance along the camera
// view axis. Babylon's linear fog is a straight ramp over the Euclidean distance, so the shader
// include is replaced before any material compiles. Exponential modes keep Babylon behaviour.
import '@babylonjs/core/Shaders/ShadersInclude/fogFragmentDeclaration';
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';

const FOG_INCLUDE_NAME = 'fogFragmentDeclaration';
/** Scene.FOGMODE_* encodings; the include must know them before Babylon's own enum lands here. */
const FOG_MODE_NONE = 0;
const FOG_MODE_EXP = 1;
const FOG_MODE_EXP2 = 2;
const FOG_MODE_LINEAR = 3;
/** Euler's number for the exponential branches, as in Babylon's original include. */
const EULER = 2.71828;

const CLASSIC_FOG_INCLUDE = `#ifdef FOG
#define FOGMODE_NONE ${FOG_MODE_NONE}.
#define FOGMODE_EXP ${FOG_MODE_EXP}.
#define FOGMODE_EXP2 ${FOG_MODE_EXP2}.
#define FOGMODE_LINEAR ${FOG_MODE_LINEAR}.
#define E ${EULER}
uniform vec4 vFogInfos;
uniform vec3 vFogColor;
varying vec3 vFogDistance;
float CalcFogFactor()
{
  float fogCoeff = 1.0;
  float fogStart = vFogInfos.y;
  float fogEnd = vFogInfos.z;
  float fogDensity = vFogInfos.w;
  if (FOGMODE_LINEAR == vFogInfos.x)
  {
    // three Fog: smoothstep over view-axis depth, 0 at near and 1 at far.
    float t = clamp((abs(vFogDistance.z) - fogStart) / (fogEnd - fogStart), 0.0, 1.0);
    fogCoeff = 1.0 - t * t * (3.0 - 2.0 * t);
  }
  else if (FOGMODE_EXP == vFogInfos.x)
  {
    fogCoeff = 1.0 / pow(E, length(vFogDistance) * fogDensity);
  }
  else if (FOGMODE_EXP2 == vFogInfos.x)
  {
    float d = length(vFogDistance);
    fogCoeff = 1.0 / pow(E, d * d * fogDensity * fogDensity);
  }
  return clamp(fogCoeff, 0.0, 1.0);
}
#endif
`;

/** Replaces Babylon's linear fog ramp with classic's view-axis smoothstep. Call before Scene. */
export function installClassicFog(): void {
  ShaderStore.IncludesShadersStore[FOG_INCLUDE_NAME] = CLASSIC_FOG_INCLUDE;
}
