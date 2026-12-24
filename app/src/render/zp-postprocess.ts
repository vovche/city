// Post-processing of the high preset. The scene is drawn once, into a multisampled target whose
// depth is resolved into a texture together with the colour; contact shade, water reflections and
// glow are computed from those two and joined with the grade in one full-screen pass.
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { EffectRenderer } from '@babylonjs/core/Materials/effectRenderer';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { InternalTexture } from '@babylonjs/core/Materials/Textures/internalTexture';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import type { Scene } from '@babylonjs/core/scene';
import { createAmbientOcclusion, type AmbientOcclusion } from './post/ambient-occlusion';
import { createBloom, type Bloom } from './post/bloom';
import {
  COMPOSITE_FRAGMENT,
  COMPOSITE_SAMPLERS,
  COMPOSITE_UNIFORMS,
} from './post/composite-shader';
import { lensOf, type PassTarget } from './post/pass';
import { canSampleDepth } from './depth-sampling';
import type { Quality } from './quality-levels';
import { skyNoiseTexture } from './sky-noise';

/** Alpha the shared water material writes to tag its pixels for the reflection pass. */
export const WATER_MASK_ALPHA = 0.25;

/** Edge smoothing of the scene target, samples per pixel. */
const MSAA_SAMPLES = 4;
/** Display brightness that starts to glow, and the glow added back. */
const GLOW = {
  day: { threshold: 0.95, color: [0.2, 0.18, 0.14] },
  night: { threshold: 0.62, color: [0.5, 0.42, 0.34] },
} as const;

export interface ZpPostProcess {
  setQuality(q: Quality): void;
  setNight(night: boolean): void;
  setWaterSsrEnabled(enabled: boolean): void;
  attachCamera(camera: Camera | null): void;
  isEnabled(): boolean;
  dispose(): void;
}

const ZP_NAME = 'zpPost';
Effect.ShadersStore[`${ZP_NAME}FragmentShader`] = COMPOSITE_FRAGMENT;

/**
 * Replaces the depth renderbuffer of a post-process input with a texture that shaders can read.
 * The engine then resolves the multisampled depth into it when the scene is finished.
 */
function exposeDepth(engine: AbstractEngine, post: PostProcess): void {
  const target = post.inputTexture;
  const stencil = target._generateStencilBuffer;
  target.createDepthStencilTexture(
    0,
    false,
    stencil,
    1,
    stencil ? Constants.TEXTUREFORMAT_DEPTH24_STENCIL8 : Constants.TEXTUREFORMAT_DEPTH24,
  );
  target.resolveMSAADepth = true;
  // The multisampled buffers must be made again in the format of the texture they resolve into.
  engine.updateRenderTargetTextureSampleCount(target, 1);
}

/** Everything that belongs to one camera and one picture size. */
interface Chain {
  ao: AmbientOcclusion;
  bloom: Bloom;
  depth: InternalTexture;
}

export function createZpPostProcess(
  scene: Scene,
  initialCamera: Camera | null,
  initialQuality?: Quality,
): ZpPostProcess {
  const engine = scene.getEngine();
  const startedAt = performance.now();
  let quality: Quality = initialQuality ?? 'high';
  let currentCamera: Camera | null = initialCamera;
  let night = false;
  let waterSsrEnabled = true;
  let disposed = false;

  let post: PostProcess | null = null;
  let builtCamera: Camera | null = null;
  let renderer: EffectRenderer | null = null;
  let chain: Chain | null = null;
  let shade: PassTarget | null = null;
  let glow: PassTarget | null = null;

  const dropChain = (): void => {
    chain?.ao.dispose();
    chain?.bloom.dispose();
    chain = null;
    shade = glow = null;
  };

  const buildChain = (created: PostProcess): void => {
    dropChain();
    if (!canSampleDepth(engine)) return;
    exposeDepth(engine, created);
    const depth = created.inputTexture.depthStencilTexture;
    if (!depth) return;
    renderer ??= new EffectRenderer(engine);
    const { width, height } = created;
    chain = {
      ao: createAmbientOcclusion(engine, renderer, width, height),
      bloom: createBloom(engine, renderer, width, height),
      depth,
    };
  };

  // Between the last mesh and the final pass: the scene target still is the current one.
  const prepare = scene.onAfterDrawPhaseObservable.add(() => {
    shade = glow = null;
    if (!chain || !post || !builtCamera || scene.activeCamera !== builtCamera) return;
    if (!chain.ao.ready() || !chain.bloom.ready()) return;
    const colour = post.inputTexture.texture;
    if (!colour) return;
    // Leaving the target resolves its colour and depth.
    engine.restoreDefaultFramebuffer();
    const lens = lensOf(builtCamera.getProjectionMatrix());
    shade = chain.ao.render(chain.depth, lens);
    glow = chain.bloom.render(colour, GLOW[night ? 'night' : 'day'].threshold);
  });

  const bindComposite = (effect: Effect, camera: Camera): void => {
    if (!chain) return;
    const lens = lensOf(camera.getProjectionMatrix());
    effect._bindTexture('depthSampler', chain.depth);
    effect.setFloat4('zpLens', lens[0], lens[1], lens[2], lens[3]);
    effect.setMatrix('viewMat', camera.getViewMatrix());
    effect.setTexture('waveSampler', skyNoiseTexture(scene));
    effect.setFloat4(
      'zpParams',
      ((performance.now() - startedAt) * 0.001) % 3600,
      waterSsrEnabled ? 1 : 0,
      shade ? 1 : 0,
      0,
    );
    const colour = GLOW[night ? 'night' : 'day'].color;
    const on = glow ? 1 : 0;
    effect.setFloat4('zpGlow', colour[0] * on, colour[1] * on, colour[2] * on, 0);
    effect.setFloat2('zpAoTexel', 1 / (shade?.width ?? 1), 1 / (shade?.height ?? 1));
    // Until the small passes are compiled their samplers read any valid texture at zero strength.
    const blank = skyNoiseTexture(scene).getInternalTexture();
    effect._bindTexture('aoSampler', shade?.texture ?? blank);
    effect._bindTexture('bloomSampler', glow?.texture ?? blank);
  };

  const drop = (): void => {
    dropChain();
    post?.dispose(builtCamera ?? undefined);
    post = null;
    builtCamera = null;
  };

  const sync = (): void => {
    const { colorBufferFloat, colorBufferHalfFloat } = engine.getCaps();
    // Contact shade and glow are half-float pictures; without them the city looks like medium.
    const capable = !engine.isWebGPU && (colorBufferFloat || colorBufferHalfFloat);
    const camera = quality === 'high' && !disposed && capable ? currentCamera : null;
    if (camera === builtCamera) return;
    drop();
    if (!camera) return;
    const created = new PostProcess(
      ZP_NAME,
      ZP_NAME,
      COMPOSITE_UNIFORMS,
      COMPOSITE_SAMPLERS,
      1,
      camera,
      Texture.BILINEAR_SAMPLINGMODE,
      engine,
    );
    created.samples = MSAA_SAMPLES;
    created.onSizeChangedObservable.add(() => buildChain(created));
    created.onApply = effect => bindComposite(effect, camera);
    post = created;
    builtCamera = camera;
  };
  sync();

  return {
    setQuality(q) {
      quality = q;
      sync();
    },
    setNight(next) {
      night = next;
    },
    setWaterSsrEnabled(enabled) {
      waterSsrEnabled = enabled;
    },
    attachCamera(camera) {
      currentCamera = camera;
      sync();
    },
    isEnabled: () => post !== null,
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.onAfterDrawPhaseObservable.remove(prepare);
      sync();
      renderer?.dispose();
      renderer = null;
    },
  };
}
