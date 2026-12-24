import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';

/**
 * Whether shaders written for this game can read a depth buffer: WebGL 2 only. The experimental
 * WebGPU backend wants other sampler types and goes without shadow map and post-processing.
 */
export const canSampleDepth = (engine: AbstractEngine): boolean =>
  (engine as { webGLVersion?: number }).webGLVersion === 2;
