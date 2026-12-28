// What draws together with the pages of the town: the forest, the grass, flying debris.
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { StreetReflection } from './street-reflection';
import type { FrameBlock } from '../light/frame-block';
import { createProgram, type GlProgram, type ProgramSource } from './gl-program';
import type { LookTable } from './look-table';
import type { MemoryLedger } from './memory-ledger';
import type { CullView } from './page-cull';
import type { PageView } from './page-view';
import { UNIT } from './texture-units';
import type { UploadQueue } from './upload-queue';
import type { FeatureList } from '../pace/features';

/** Runs GL calls between two frames without leaving Babylon with a wrong idea of the state. */
export type RawGl = <T>(work: () => T) => T;

export interface CityContext {
  readonly gl: WebGL2RenderingContext;
  /** Default framebuffer only. Offscreen passes can have their own sample count. */
  readonly canvasSamples: number;
  readonly engine: Engine;
  /** Light and camera of the frame; `connect` it to every program that declares FRAME_GLSL. */
  readonly frame: FrameBlock;
  readonly raw: RawGl;
  readonly street: StreetReflection | null;
  /** Rows of looks: a layer adds its own and removes them when it goes. */
  readonly looks: LookTable;
  /** Phones: every program gets the define `LEAN`. */
  readonly lean: boolean;
  /**
   * Every program gets them: places of the scanned surfaces (`SurfaceLibrary.defines`) and what the
   * wall shader knows of them (`coatDefines`).
   */
  readonly scans: readonly string[];
  /** Everything over 256 KB goes to the GPU through it, in slices. */
  readonly uploads: UploadQueue;
  /** Say here what your buffers and textures take. */
  readonly memory: MemoryLedger;
  /** Optional features: the governor turns them down when frames get late. */
  readonly features: FeatureList;
  /** Programs that must be linked before the loading screen goes; `createCityProgram` fills it. */
  readonly programs: GlProgram[];
}

/**
 * A program that reads the frame block and the shared maps. `units` names the samplers of its own,
 * from `FIRST_LAYER_UNIT` on.
 */
export const createCityProgram = (context: CityContext, source: ProgramSource): GlProgram => {
  const program = linkCityProgram(context, source);
  context.programs.push(program);
  return program;
};

/**
 * A program that the first picture can do without. It is linked from the first `ready()` on, which
 * its layer hears when the town is drawn: the loading screen does not wait for it.
 */
export function createLateProgram(context: CityContext, source: ProgramSource): GlProgram {
  let own: GlProgram | null = null;
  const made = (): GlProgram => (own ??= linkCityProgram(context, source));
  return {
    get program() {
      return made().program;
    },
    ready: () => made().ready(),
    uniform: name => made().uniform(name),
    dispose: () => own?.dispose(),
  };
}

const linkCityProgram = (
  { gl, frame, lean, scans }: CityContext,
  source: ProgramSource,
): GlProgram =>
  createProgram(
    gl,
    {
      ...source,
      defines: [...scans, ...(source.defines ?? []), ...(lean ? ['LEAN'] : [])],
      units: { ...UNIT, ...source.units },
    },
    frame.connect,
  );

/** Camera of the near sun map: everything inside `planes` may cast a shadow. */
export type SunView = CullView & { readonly projection: Float32Array };

/**
 * All calls come with the frame block uploaded, depth test and depth write on, blending and face
 * culling off, and must leave it so. A layer binds its own vertex array and program.
 */
export interface CityLayer {
  /** False until its programs are linked and its data is there: the frame goes without it. */
  ready(): boolean;
  /** Before the draws of a frame: choose what is visible, upload what changed. */
  prepare?(view: PageView): void;
  /** Depth into the near sun map, which is drawn only now and then. */
  drawDepth?(view: SunView): void;
  /** A small cached texture between frames. True if it changed GL state. */
  updateMap?(main: PageView, drawRear: (view: PageView) => void): boolean;
  /** Dynamic objects in a driving mirror. Never sample the mirror itself. */
  drawRear?(view: PageView): void;
  /** Static scenery only. Uses its own culling, independent of the main camera. */
  drawReflection?(view: PageView): void;
  /** After walls and before the ground. */
  draw?(view: PageView): void;
  /** After the ground and before the sky: what has holes or lets light through. */
  drawLate?(view: PageView): void;
  dispose(): void;
}

/** A turning car can ask for its contact shadow every frame. Resume after
 * the last successful layer so that a visible mirror still gets a turn. */
export function layerMapUpdates(
  layers: readonly CityLayer[],
  main: PageView,
  drawRear: (view: PageView) => void,
) {
  let next = 0;
  return () => {
    for (let i = 0; i < layers.length; i++) {
      const index = (next + i) % layers.length;
      const layer = layers[index]!;
      if (layer.updateMap?.(main, drawRear)) {
        next = index + 1;
        return true;
      }
    }
    return false;
  };
}
