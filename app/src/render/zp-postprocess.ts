// Unified Zaporizhzhia-style post-process (U31): depth SSAO, sky-animated water SSR,
// night bloom, a gentle vignette and anti-banding dither in one full-screen pass.
// Adapted to Babylon 9 right-handed view space (forward is -Z) and deep imports only.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import type { DepthRenderer } from '@babylonjs/core/Rendering/depthRenderer';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import type { Scene } from '@babylonjs/core/scene';
import { usesHighQuality, type Quality } from './quality-levels';
import { skyNoiseTexture } from './sky-noise';
import { limitDepthRenderer } from './zp-depth-range';

/** Alpha the shared water material writes to tag its pixels for the SSR pass. */
export const WATER_MASK_ALPHA = 0.25;

export interface ZpPostProcess {
  setQuality(q: Quality): void;
  setNight(night: boolean): void;
  setWaterSsrEnabled(enabled: boolean): void;
  attachCamera(camera: Camera | null): void;
  isEnabled(): boolean;
  dispose(): void;
}

const ZP_NAME = 'zpPost';
const ZP_FRAGMENT_KEY = 'zpPostFragmentShader';
const ZP_UNIFORMS = [
  'invProjection',
  'projection',
  'eyeWorld',
  'viewMat',
  'screenSize',
  'zpParams',
  'zpCounts',
];
const ZP_SAMPLERS = ['depthSampler', 'waveSampler'];
const ZP_SSAO_SAMPLES_MEDIUM = 10;
const ZP_SSAO_SAMPLES_HIGH = 4;
const ZP_SSR_STEPS_MEDIUM = 16;
const ZP_SSR_STEPS_HIGH = 8;
const ZP_SSAO_STRENGTH = 1;

const ZP_POST_FRAGMENT = `varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D depthSampler;
uniform sampler2D waveSampler;
uniform mat4 invProjection;
uniform mat4 projection;
uniform mat4 eyeWorld;
uniform mat4 viewMat;
uniform vec2 screenSize;
uniform vec4 zpParams;
uniform vec2 zpCounts;

vec3 reconstruct(vec2 uv, float d) {
  vec4 v = invProjection * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / max(v.w, 1e-5);
}

float shade(vec3 p, float d) {
  vec3 dx = dFdx(p);
  vec3 dy = dFdy(p);
  if (d >= 0.9999) return 1.0;
  vec3 nor = normalize(cross(dx, dy));
  float fall = smoothstep(0.6, 1.6, -p.z) * (1.0 - smoothstep(28.0, 88.0, -p.z));
  if (fall <= 0.001) return 1.0;
  float noiseA = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.005837)))) * 6.28318;
  vec2 radius = vec2(min(36.0, screenSize.y * 0.45 / max(-p.z, 0.35))) / screenSize;
  float samples = max(zpCounts.x, 1.0);
  float ao = 0.0;
  for (int i = 0; i < 14; i++) {
    if (float(i) >= samples) break;
    float fi = float(i);
    float t = (fi + 0.5) / samples;
    float ang = noiseA + fi * 2.39996;
    vec2 suv = vUV + vec2(cos(ang), sin(ang)) * radius * sqrt(t);
    float sd = texture2D(depthSampler, suv).r;
    if (sd < 0.9999) {
      vec3 sp = reconstruct(suv, sd);
      vec3 diff = sp - p;
      float dist = length(diff);
      float range = 1.0 - smoothstep(0.0, 1.0, dist / max(-p.z * 0.35, 0.5));
      ao += clamp(max(0.0, dot(nor, diff) / max(dist, 0.001) - 0.08) * range, 0.0, 1.0);
    }
  }
  ao /= samples;
  return 1.0 - min(0.42, ao * 1.15) * fall * zpParams.w;
}

float ssrSample(
  vec3 p,
  vec3 reflView,
  vec3 upView,
  float dist,
  out vec2 hitUv,
  out vec3 hitColor
) {
  vec3 rp = p + reflView * dist;
  if (-rp.z < 0.2) return -1.0;
  vec4 clip = projection * vec4(rp, 1.0);
  if (clip.w <= 0.001) return -1.0;
  vec2 suv = (clip.xy / clip.w) * 0.5 + 0.5;
  if (suv.x < 0.001 || suv.x > 0.999 || suv.y < 0.001 || suv.y > 0.999) return -1.0;
  float sd = texture2D(depthSampler, suv).r;
  if (sd >= 0.9999) return -1.0;
  vec3 sp = reconstruct(suv, sd);
  float rayInvZ = 1.0 / max(-rp.z, 0.05);
  float sceneInvZ = 1.0 / max(-sp.z, 0.05);
  if (rayInvZ > sceneInvZ) return -1.0;
  if (-rp.z - (-sp.z) > 8.0) return -1.0;
  if (dot(sp - p, upView) <= 0.01) return -1.0;
  vec4 sc = texture2D(textureSampler, suv);
  if (sc.a < 0.75) return -1.0;
  hitUv = suv;
  hitColor = sc.rgb;
  return 1.0;
}

vec3 waterMirror(vec3 p, vec3 color) {
  vec3 upView = normalize(viewMat[1].xyz);
  vec2 wuv = vUV * vec2(3.0, 5.0);
  float wt = zpParams.x;
  vec2 wind =
    (texture2D(waveSampler, wuv + vec2(wt * 0.03, wt * 0.02)).ba - 0.5) +
    (texture2D(waveSampler, wuv * 2.0 + vec2(-wt * 0.02, wt * 0.035)).ba - 0.5) * 0.5;
  vec3 reflView = reflect(normalize(p), upView);
  reflView.xy += wind * 0.16;
  reflView = normalize(reflView);

  float maxDist = 60.0;
  float steps = max(zpCounts.y, 1.0);
  float prevT = 0.0;
  float hitT = -1.0;
  vec2 hitUv = vUV;
  vec3 hitColor = color;
  for (int i = 1; i <= 22; i++) {
    if (float(i) > steps) break;
    float fi = float(i) / steps;
    float t = fi * fi;
    vec2 suv;
    vec3 sc;
    if (ssrSample(p, reflView, upView, maxDist * t, suv, sc) > 0.0) {
      hitT = t;
      hitUv = suv;
      hitColor = sc;
      break;
    }
    prevT = t;
  }
  if (hitT >= 0.0) {
    float lo = prevT;
    float hi = hitT;
    for (int i = 0; i < 4; i++) {
      float mid = (lo + hi) * 0.5;
      vec2 suv;
      vec3 sc;
      if (ssrSample(p, reflView, upView, maxDist * mid, suv, sc) > 0.0) {
        hi = mid;
        hitUv = suv;
        hitColor = sc;
      } else {
        lo = mid;
      }
    }
    float ndv = clamp(-dot(upView, normalize(p)), 0.0, 1.0);
    float fres = 0.14 + 0.52 * pow(1.0 - ndv, 3.0);
    float edge = min(hitUv.x, min(1.0 - hitUv.x, min(hitUv.y, 1.0 - hitUv.y)));
    float fade = smoothstep(0.0, 0.09, edge);
    color = mix(color, hitColor, clamp(fres * fade, 0.0, 0.85));
  }
  return color;
}

void main() {
  vec2 uv = vUV;
  vec4 pixel = texture2D(textureSampler, uv);
  vec3 color = pixel.rgb;
  float d = texture2D(depthSampler, uv).r;
  vec3 p = reconstruct(uv, d);
  color *= shade(p, d);
  if (d < 0.99995 && zpParams.z > 0.5 && pixel.a < 0.75 && pixel.a > 0.05) {
    color = waterMirror(p, color);
  }
  if (zpParams.y > 0.01) {
    vec3 bloom = vec3(0.0);
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float ang = fi * 2.39996;
      float radPx = 2.0 + fi * 2.4;
      vec2 buv = uv + vec2(cos(ang), sin(ang)) * radPx / screenSize;
      vec3 sc = texture2D(textureSampler, buv).rgb;
      float mx = max(sc.r, max(sc.g, sc.b));
      bloom += sc * smoothstep(0.65, 1.5, mx) * (0.022 * zpParams.y);
    }
    color += bloom;
  }
  vec2 q = uv - 0.5;
  float vig = clamp(1.0 - dot(q, q) * 0.9, 0.0, 1.0);
  color *= mix(0.86, 1.0, vig);
  float dither =
    (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.008;
  color += vec3(dither);
  color = clamp(color, 0.0, 1.0);
  gl_FragColor = vec4(color, 1.0);
}
`;

let shaderInstalled = false;

function ensureShader(): void {
  if (shaderInstalled && Effect.ShadersStore[ZP_FRAGMENT_KEY]) return;
  Effect.ShadersStore[ZP_FRAGMENT_KEY] = ZP_POST_FRAGMENT;
  shaderInstalled = true;
}

ensureShader();

interface EngineCaps {
  textureHalfFloatRender: boolean;
  textureFloatRender: boolean;
}

function readCaps(engine: AbstractEngine): EngineCaps {
  try {
    const caps = engine.getCaps();
    return {
      textureHalfFloatRender: !!caps?.textureHalfFloatRender,
      textureFloatRender: !!caps?.textureFloatRender,
    };
  } catch {
    return { textureHalfFloatRender: false, textureFloatRender: false };
  }
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function createZpPostProcess(
  scene: Scene,
  initialCamera: Camera | null,
  initialQuality?: Quality,
): ZpPostProcess {
  const engine = scene.getEngine();
  const startedAt = nowMs();
  const inverseProjection = new Matrix();
  let quality: Quality = initialQuality ?? 'medium';
  let currentCamera: Camera | null = initialCamera;
  let night = false;
  let waterSsrEnabled = true;
  let disposed = false;

  let postProcess: PostProcess | null = null;
  let builtCamera: Camera | null = null;
  let builtQuality: Quality | null = null;
  let depthRendererCamera: Camera | null = null;

  function destroyActive(): void {
    const oldPostProcess = postProcess;
    postProcess = null;
    if (oldPostProcess) {
      try {
        oldPostProcess.dispose(builtCamera ?? undefined);
      } catch {
        try {
          oldPostProcess.dispose();
        } catch {
          // Already disposed with the camera or engine.
        }
      }
    }
    builtCamera = null;
    builtQuality = null;
    if (depthRendererCamera !== null) {
      const previous = depthRendererCamera;
      depthRendererCamera = null;
      try {
        scene.disableDepthRenderer(previous);
      } catch {
        // NullEngine / already disposed scene.
      }
    }
  }

  function applyUniforms(
    effect: Effect,
    camera: Camera,
    level: Quality,
    renderer: DepthRenderer | null,
  ): void {
    try {
      const projection = camera.getProjectionMatrix();
      projection.invertToRef(inverseProjection);
      const view = camera.getViewMatrix();
      const world = camera.getWorldMatrix();
      effect.setMatrix('invProjection', inverseProjection);
      effect.setMatrix('projection', projection);
      effect.setMatrix('eyeWorld', world);
      effect.setMatrix('viewMat', view);
      const width = Math.max(1, engine.getRenderWidth());
      const height = Math.max(1, engine.getRenderHeight());
      effect.setFloat2('screenSize', width, height);
      const waterTime = ((nowMs() - startedAt) * 0.001) % 3600;
      effect.setFloat4(
        'zpParams',
        waterTime,
        night ? 1 : 0,
        waterSsrEnabled ? 1 : 0,
        ZP_SSAO_STRENGTH,
      );
      const samples = usesHighQuality(level) ? ZP_SSAO_SAMPLES_HIGH : ZP_SSAO_SAMPLES_MEDIUM;
      const steps = usesHighQuality(level) ? ZP_SSR_STEPS_HIGH : ZP_SSR_STEPS_MEDIUM;
      effect.setFloat2('zpCounts', samples, steps);
      const depthMap = renderer?.getDepthMap();
      if (depthMap) effect.setTexture('depthSampler', depthMap);
      effect.setTexture('waveSampler', skyNoiseTexture(scene));
    } catch {
      // NullEngine and disposed camera state cannot bind GPU uniforms; skip cleanly.
    }
  }

  function buildActive(camera: Camera, level: Quality): void {
    let renderer: DepthRenderer | null = null;
    try {
      renderer = scene.enableDepthRenderer(camera, true, true, Texture.NEAREST_SAMPLINGMODE);
      limitDepthRenderer(renderer, camera);
      depthRendererCamera = camera;
    } catch {
      renderer = null;
      depthRendererCamera = null;
    }
    const caps = readCaps(engine);
    const textureType = caps.textureHalfFloatRender
      ? Constants.TEXTURETYPE_HALF_FLOAT
      : Constants.TEXTURETYPE_UNSIGNED_BYTE;
    try {
      const created = new PostProcess(
        ZP_NAME,
        ZP_NAME,
        [...ZP_UNIFORMS],
        [...ZP_SAMPLERS],
        1.0,
        camera,
        Texture.BILINEAR_SAMPLINGMODE,
        engine,
        false,
        usesHighQuality(level) ? '#define ZP_HIGH 1' : '',
        textureType,
      );
      created.onApply = effect => applyUniforms(effect, camera, level, renderer);
      postProcess = created;
      builtCamera = camera;
      builtQuality = level;
    } catch {
      postProcess = null;
      builtCamera = null;
      builtQuality = null;
      if (depthRendererCamera === camera) {
        const failed = depthRendererCamera;
        depthRendererCamera = null;
        try {
          scene.disableDepthRenderer(failed);
        } catch {
          // Nothing was allocated on this engine.
        }
      }
    }
  }

  function syncActive(): void {
    if (disposed || currentCamera === null || quality === 'low') {
      destroyActive();
      return;
    }
    if (postProcess && builtCamera === currentCamera && builtQuality === quality) return;
    destroyActive();
    buildActive(currentCamera, quality);
  }

  syncActive();

  return {
    setQuality(q: Quality): void {
      quality = q;
      if (!disposed) syncActive();
    },
    setNight(nextNight: boolean): void {
      night = nextNight;
    },
    setWaterSsrEnabled(enabled: boolean): void {
      waterSsrEnabled = enabled;
    },
    attachCamera(camera: Camera | null): void {
      currentCamera = camera;
      if (!disposed) syncActive();
    },
    isEnabled(): boolean {
      return !disposed && postProcess !== null;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      currentCamera = null;
      destroyActive();
    },
  };
}
