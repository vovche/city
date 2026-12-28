// Draws all shown pages: one multi-draw per page and program, nearest page first.
import { DEPTH_FRAGMENT, PAGE_VERTEX } from './shaders/page-vertex';
import { SKY_FRAGMENT, SKY_VERTEX } from './shaders/sky-shader';
import { GROUND_FRAGMENT } from './shaders/ground-fragment';
import { WATER_FRAGMENT } from './shaders/water-fragment';
import { WALL_FRAGMENT } from './shaders/wall-fragment';
import { createCityProgram, type CityContext, type CityLayer, type SunView } from './city-layer';
import type { GlProgram } from './gl-program';
import type { CoverView } from './ground/edge-map';
import { COVER_FRAGMENT, GROUND_UNITS, type GroundMaps } from './ground/ground-maps';
import { createDrawRuns, selectRuns, type CullView } from './page-cull';
import { BUCKET, GROUND_PASS, type Bucket } from './page-format';
import type { PageStore, StoredPage } from './page-store';
import type { PageView } from './page-view';
import { bindStreet, STREET_UNITS } from './street-sampling';
import { STREET_REACH_M } from './street-reflection';
import { ARRAY_MAPS, UNIT, type SharedMap } from './texture-units';

export type PassTextures = Record<SharedMap, WebGLTexture>;

export interface PassStats {
  draws: number;
  runs: number;
  triangles: number;
  pages: number;
}

export interface CityPass {
  /** All programs are linked; throws when one was refused. */
  ready(): boolean;
  draw(view: PageView, textures: PassTextures): void;
  drawReflection(view: PageView, textures: PassTextures): void;
  drawRear(view: PageView, textures: PassTextures): void;
  /** Depth only, for the near sun map. */
  drawDepth(view: SunView): void;
  /** Kinds of ground from above, for the edge map. */
  drawCover(view: CoverView, looks: WebGLTexture): void;
  /** Whatever else belongs to the town; drawn in the order of the list. */
  readonly layers: CityLayer[];
  readonly stats: PassStats;
}

interface NearPage {
  page: StoredPage | null;
  distance: number;
}

/**
 * `?debug=colour|layer|ambient|normal|open|shade|sun`: one ingredient of the picture instead of it;
 * `grey|white`: the light on matte 18 % grey or white plaster.
 */
export const SHOW_MODES = [
  'colour',
  'layer',
  'ambient',
  'normal',
  'open',
  'shade',
  'sun',
  'grey',
  'white',
] as const;
export type ShowMode = (typeof SHOW_MODES)[number];

const bits = (...buckets: Bucket[]): number =>
  buckets.reduce<number>((sum, bucket) => sum | (1 << bucket), 0);
const STANDING = bits(BUCKET.solid, BUCKET.detail);
const GROUND = bits(BUCKET.ground);
const WATER = bits(BUCKET.water);
const HOLED = bits(BUCKET.masked);

interface MultiDraw {
  multiDrawElementsWEBGL(
    mode: number,
    counts: Int32Array,
    countsOffset: number,
    type: number,
    offsets: Int32Array,
    offsetsOffset: number,
    drawCount: number,
  ): void;
}

export interface PassParts {
  ground: GroundMaps;
  onProblem(message: string): void;
  show?: ShowMode | undefined;
}

export function createCityPass(
  context: CityContext,
  store: PageStore,
  { ground: groundMaps, onProblem, show }: PassParts,
): CityPass {
  const { gl, frame } = context;
  const multi = (gl as { getExtension(name: string): unknown }).getExtension(
    'WEBGL_multi_draw',
  ) as MultiDraw | null;
  const make = (
    name: string,
    fragment: string,
    defines: readonly string[],
    units = {},
  ): GlProgram =>
    createCityProgram(context, { name, vertex: PAGE_VERTEX, fragment, defines, units });
  const lit = ['SUN_MAP', ...(show ? [`SHOW_${show.toUpperCase()}`] : [])];
  const wall = make('wall', WALL_FRAGMENT, lit, STREET_UNITS);
  // What covers comes first: asphalt and paving, then soil and lawns.
  const grounds = ['ONLY_SEALED', 'ONLY_SOIL'].map(part =>
    make(`ground ${part}`, GROUND_FRAGMENT, [...lit, part], { ...GROUND_UNITS, ...STREET_UNITS }),
  );
  const water = make('water', WATER_FRAGMENT, lit);
  const cut = make('cut', WALL_FRAGMENT, [...lit, 'CUT']);
  const depth = make('depth', DEPTH_FRAGMENT, ['DEPTH_ONLY']);
  const cover = make('cover', COVER_FRAGMENT, []);
  const sky = createCityProgram(context, {
    name: 'sky',
    vertex: SKY_VERTEX,
    fragment: SKY_FRAGMENT,
  });
  const programs = [wall, ...grounds, water, cut, depth, cover, sky];
  const empty = gl.createVertexArray();
  const runs = createDrawRuns();
  const stats: PassStats = { draws: 0, runs: 0, triangles: 0, pages: 0 };
  // Filled anew every frame; the entries are used again.
  const pages: NearPage[] = [];
  let pageCount = 0;
  const layers: CityLayer[] = [];
  /** Whether the screen has several samples per pixel; asked once, asking stalls. */
  let softEdges: boolean | undefined;
  const present: CityLayer[] = [];
  const shared = Object.entries(UNIT).map(([name, unit]) => ({
    name: name as SharedMap,
    unit: gl.TEXTURE0 + unit,
    target: ARRAY_MAPS.has(name as SharedMap) ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D,
  }));
  const calm = [
    gl.BLEND,
    gl.CULL_FACE,
    gl.SCISSOR_TEST,
    gl.STENCIL_TEST,
    gl.POLYGON_OFFSET_FILL,
  ] as const;
  let linked = false;

  /** Nearest first, so that near walls hide far ones before those are shaded. */
  function sortPages(eye: Float64Array, reach = Infinity): void {
    pageCount = 0;
    for (const page of store.shown.values()) {
      const { bounds } = page;
      const dx = Math.max(bounds[0] - eye[0]!, 0, eye[0]! - bounds[2]);
      const dz = Math.max(bounds[1] - eye[2]!, 0, eye[2]! - bounds[3]);
      const distance = dx * dx + dz * dz;
      if (distance > reach * reach) continue;
      if (pageCount === pages.length) pages.push({ page: null, distance: 0 });
      const entry = pages[pageCount]!;
      // Insertion: the order hardly changes from frame to frame, and `sort` would make garbage.
      let at = pageCount++;
      for (; at > 0 && pages[at - 1]!.distance > distance; at--) pages[at] = pages[at - 1]!;
      entry.page = page;
      entry.distance = distance;
      pages[at] = entry;
    }
  }

  /** The layers that take part in this frame. One that breaks is taken out, the town goes on. */
  function gatherLayers(): void {
    present.length = 0;
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i]!;
      try {
        if (layer.ready()) present.unshift(layer);
      } catch (error) {
        dropLayer(layer, error);
      }
    }
  }
  function dropLayer(layer: CityLayer, error: unknown): void {
    layers.splice(layers.indexOf(layer), 1);
    onProblem(`Шар міста вимкнено: ${String(error)}`);
  }
  function runLayers(
    step: 'prepare' | 'draw' | 'drawLate' | 'drawReflection' | 'drawRear',
    view: PageView,
  ): void {
    for (let i = 0; i < present.length; i++) {
      const layer = present[i]!;
      try {
        layer[step]?.(view);
      } catch (error) {
        present.splice(i--, 1);
        dropLayer(layer, error);
      }
    }
  }

  function drawPages(program: GlProgram, buckets: number, view: CullView, capturing = false): void {
    gl.useProgram(program.program);
    if (program === wall && context.street) bindStreet(gl, wall, context.street, capturing);
    const place = program.uniform('uPage');
    const cells = program.uniform('uCells');
    const frames = program.uniform('uFrames');
    for (let p = 0; p < pageCount; p++) {
      const page = pages[p]!.page!;
      selectRuns(page, buckets, view, runs);
      if (!runs.length) continue;
      gl.bindVertexArray(page.vertices);
      gl.uniform4f(
        place,
        page.middleX - view.eye[0]!,
        -view.eye[1]!,
        page.middleZ - view.eye[2]!,
        page.firstLook,
      );
      gl.uniform4f(cells, page.cellSize, page.fineStep, page.middleX, page.middleZ);
      gl.uniform4fv(frames, page.frames);
      if (multi)
        multi.multiDrawElementsWEBGL(
          gl.TRIANGLES,
          runs.count,
          0,
          page.indexType,
          runs.first,
          0,
          runs.length,
        );
      else
        for (let i = 0; i < runs.length; i++)
          gl.drawElements(gl.TRIANGLES, runs.count[i]!, page.indexType, runs.first[i]!);
      stats.draws++;
      stats.runs += runs.length;
      stats.triangles += runs.indices / 3;
    }
  }

  function setState(): void {
    for (const state of calm) gl.disable(state);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    // Walls tell their outer side by the winding, and Babylon leaves that of its last mesh behind.
    gl.frontFace(gl.CCW);
  }

  function bind(textures: PassTextures) {
    setState();
    for (const { name, unit, target } of shared) {
      gl.activeTexture(unit);
      gl.bindTexture(target, textures[name]);
    }
    frame.bind();
    gatherLayers();
  }
  function drawGround(view: PageView) {
    for (const ground of grounds) {
      gl.useProgram(ground.program);
      groundMaps.bind(ground);
      if (context.street && ground === grounds[0]) bindStreet(gl, ground, context.street);
      drawPages(ground, ground === grounds[0] ? GROUND_PASS.sealed : GROUND_PASS.soil, view);
    }
    drawPages(water, WATER, view);
  }

  function drawSky(view: PageView) {
    gl.useProgram(sky.program);
    gl.uniformMatrix4fv(sky.uniform('uFromClip'), false, view.fromClip);
    gl.bindVertexArray(empty);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.bindVertexArray(null);
    stats.draws++;
  }

  return {
    stats,
    drawRear(view, textures) {
      sortPages(view.eye, STREET_REACH_M);
      bind(textures);
      drawPages(wall, STANDING, view, true);
      runLayers('drawReflection', view);
      drawGround(view);
      runLayers('drawRear', view);
      drawSky(view);
    },
    drawReflection(view, textures) {
      sortPages(view.eye, STREET_REACH_M);
      bind(textures);
      // The cubemap looks down each face with a flipped vertical axis.
      gl.frontFace(gl.CW);
      drawPages(wall, STANDING, view, true);
      runLayers('drawReflection', view);
      gl.frontFace(gl.CCW);
      gl.bindVertexArray(null);
    },
    layers,
    ready() {
      if (linked) return true;
      // Every program is asked, so that all of them link at the same time.
      linked = programs.map(program => program.ready()).every(Boolean);
      return linked;
    },
    draw(view, textures) {
      stats.draws = stats.runs = stats.triangles = 0;
      stats.pages = store.shown.size;
      sortPages(view.eye);
      bind(textures);
      runLayers('prepare', view);
      drawPages(wall, STANDING, view);
      runLayers('draw', view);
      drawGround(view);
      // Holes smaller than a pixel become a share of its samples; the page keeps its own alpha.
      softEdges ??= (gl.getParameter(gl.SAMPLES) as number) > 1;
      gl.useProgram(cut.program);
      gl.uniform1f(cut.uniform('uSoftEdges'), Number(softEdges));
      if (softEdges) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.colorMask(true, true, true, false);
      drawPages(cut, HOLED, view);
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.colorMask(true, true, true, true);
      runLayers('drawLate', view);
      drawSky(view);
    },
    drawCover(view, looks) {
      frame.bind();
      gl.activeTexture(gl.TEXTURE0 + UNIT.uLooks);
      gl.bindTexture(gl.TEXTURE_2D, looks);
      sortPages(view.eye);
      drawPages(cover, GROUND, view);
      gl.bindVertexArray(null);
    },
    drawDepth(view) {
      frame.bind();
      sortPages(view.eye);
      drawPages(depth, STANDING | HOLED, view);
      gatherLayers();
      for (const layer of present) layer.drawDepth?.(view);
      gl.bindVertexArray(null);
    },
  };
}
