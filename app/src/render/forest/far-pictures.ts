// Takes pictures of the tree models at the start: from eight sides at eye level and from 45 degrees
// above, and one from the top. Red, green = normal as the camera saw it, blue = wood or how open the
// place inside the crown is, alpha = how much of the place is covered. The colour is one per tree, in a small table.
import type { CityContext } from '../city/city-layer';
import { createProgram, FULLSCREEN_VERTEX } from '../city/gl-program';
import { CAMERA_FRAGMENT, CAMERA_VERTEX, COPY, MEAN } from './far-camera';
import type { TreeGeometry } from './tree-geometry';
import { SPECIES } from './species';
import type { TreeLibrary } from './tree-library';
import type { TreeTextures } from './tree-textures';

export const SIDES = 8;
export const TILE_COLUMNS = 6;
export const TILE_ROWS = 3;
const TILES = SIDES * 2 + 1;
/** Pixels of a tree in the scratch picture per pixel of the tile. */
const FINE = 4;
/** Half the width of a tile over the largest reach of the model. */
const MARGIN = 1.04;

export interface FarPictures {
  readonly pictures: WebGLTexture;
  /** Row 0: colour of the leaves, row 1: colour of the wood, by picture. */
  readonly colours: WebGLTexture;
  /** Picture of a species. */
  readonly pictureOf: readonly number[];
  /** Per picture: half width over height, height of the lowest leaves over height, 0, 0. */
  readonly shapes: Float32Array;
  readonly tile: readonly [number, number];
  readonly bytes: number;
  dispose(): void;
}

const levelsOf = (width: number, height: number): number => {
  let levels = 1;
  for (; width % 2 === 0 && height % 2 === 0 && width > 4; width /= 2, height /= 2) levels++;
  return levels;
};

/** Pictures are taken one model per call of `raw`, between frames. */
export async function takeFarPictures(
  { gl, raw }: CityContext,
  library: TreeLibrary,
  geometry: TreeGeometry,
  textures: TreeTextures,
  tile: readonly [number, number],
  closed: () => boolean,
): Promise<FarPictures | null> {
  const models: number[] = [];
  const pictureOf = SPECIES.map((_, species) => {
    const model = library.species[species]!.wild[0]!;
    const known = models.indexOf(model);
    return known >= 0 ? known : models.push(model) - 1;
  });
  const [width, height] = [tile[0] * TILE_COLUMNS, tile[1] * TILE_ROWS];
  const levels = levelsOf(...tile);
  const shapes = new Float32Array(models.length * 4);
  const [wide, tall] = [tile[0] * FINE, tile[1] * FINE];
  const scratchLevels = Math.floor(Math.log2(Math.max(wide, tall))) + 1;

  const make = (name: string, vertex: string, fragment: string, units: Record<string, number>) =>
    raw(() => createProgram(gl, { name, vertex, fragment, units }));
  const camera = make('tree camera', CAMERA_VERTEX, CAMERA_FRAGMENT, { uLeaves: 0, uBarks: 1 });
  const copy = make('tree copy', FULLSCREEN_VERTEX, COPY, { uFrom: 0 });
  const mean = make('tree mean', FULLSCREEN_VERTEX, MEAN, { uFrom: 0 });
  const programs = [camera, copy, mean];
  while (!programs.map(p => raw(() => p.ready())).every(Boolean)) {
    await new Promise(done => setTimeout(done, 5));
    if (closed()) {
      raw(() => programs.forEach(program => program.dispose()));
      return null;
    }
  }

  const made = raw(() => {
    const array = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, array);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, width, height, models.length);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, side, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    const flat = (w: number, h: number, count: number, min: number): WebGLTexture => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, count, gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      return texture;
    };
    const near = gl.LINEAR_MIPMAP_NEAREST;
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, wide, tall);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    return {
      array,
      colours: flat(models.length, 2, 1, gl.NEAREST),
      scratch: [flat(wide, tall, scratchLevels, near), flat(wide, tall, scratchLevels, near)],
      depth,
      target: gl.createFramebuffer(),
      into: gl.createFramebuffer(),
      empty: gl.createVertexArray(),
    };
  });

  /** One picture of model `m` into the scratch. `up45`: 0, 1 or 2 steps of 45 degrees. */
  function shoot(m: number, side: number, up45: number, part: 'all' | 'wood' | 'leaves'): void {
    const model = library.models[models[m]!]!;
    const level = model.levels[1]!;
    const turn = (side / SIDES) * Math.PI * 2;
    const rise = (up45 * Math.PI) / 4;
    const [c, s] = [Math.cos(rise), Math.sin(rise)];
    const back = [Math.cos(turn) * c, s, Math.sin(turn) * c];
    const right = [Math.sin(turn), 0, -Math.cos(turn)];
    const up = [-Math.cos(turn) * s, c, -Math.sin(turn) * s];
    const half = model.reach * MARGIN;
    shapes.set([half / model.height, 0, 0, 0], m * 4);
    const halfTall = (model.height / 2) * c + half * s;
    gl.bindFramebuffer(gl.FRAMEBUFFER, made.target);
    made.scratch.forEach((texture, i) =>
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0),
    );
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, made.depth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, wide, tall);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(camera.program);
    const vector = (name: string, v: number[]): void =>
      gl.uniform3f(camera.uniform(name), v[0]!, v[1]!, v[2]!);
    vector('uRight', right);
    vector('uUp', up);
    vector('uBack', back);
    const depth = Math.max(half, model.height) * 1.5;
    const middle = model.height / 2;
    gl.uniform4f(camera.uniform('uScale'), 1 / half, 1 / halfTall, middle, 1 / depth);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, textures.barks);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, textures.leaves);
    gl.bindVertexArray(geometry.vertices);
    const from = part === 'leaves' ? level.bark : 0;
    const count = (part === 'wood' ? level.bark : level.count) - from;
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, (level.first + from) * 4);
    gl.bindVertexArray(null);
    for (const texture of made.scratch) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
  }

  function paste(from: WebGLTexture, level: number, x: number, y: number, w: number, h: number) {
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x, y, w, h);
    gl.viewport(x, y, w, h);
    gl.useProgram(copy.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.uniform4f(copy.uniform('uTile'), x, y, 1 / w, 1 / h);
    gl.uniform1f(copy.uniform('uLevel'), level);
    gl.bindVertexArray(made.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }

  function pasteMean(from: WebGLTexture, x: number, y: number): void {
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x, y, 1, 1);
    gl.viewport(x, y, 1, 1);
    gl.useProgram(mean.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.bindVertexArray(made.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }

  function takeModel(m: number): void {
    for (const state of [gl.BLEND, gl.CULL_FACE, gl.STENCIL_TEST, gl.SCISSOR_TEST])
      gl.disable(state);
    gl.colorMask(true, true, true, true);
    for (let t = 0; t < TILES; t++) {
      shoot(m, t % SIDES, Math.floor(t / SIDES), 'all');
      gl.bindFramebuffer(gl.FRAMEBUFFER, made.into);
      for (let level = 0; level < levels; level++) {
        const at = gl.COLOR_ATTACHMENT0;
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, at, made.array, level, m);
        const [w, h] = [tile[0] >> level, tile[1] >> level];
        const [column, row] = [t % TILE_COLUMNS, Math.floor(t / TILE_COLUMNS)];
        paste(made.scratch[0]!, level + Math.log2(FINE), column * w, row * h, w, h);
      }
    }
    (['leaves', 'wood'] as const).forEach((part, row) => {
      shoot(m, 0, 0, part);
      gl.bindFramebuffer(gl.FRAMEBUFFER, made.into);
      const at = gl.COLOR_ATTACHMENT0;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, made.colours, 0);
      pasteMean(made.scratch[1]!, m, row);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.enable(gl.DEPTH_TEST);
  }

  for (let m = 0; m < models.length; m++) {
    await new Promise(done => requestAnimationFrame(done));
    if (closed()) break;
    raw(() => takeModel(m));
  }
  raw(() => {
    for (const texture of made.scratch) gl.deleteTexture(texture);
    gl.deleteRenderbuffer(made.depth);
    gl.deleteFramebuffer(made.target);
    gl.deleteFramebuffer(made.into);
    gl.deleteVertexArray(made.empty);
    for (const program of programs) program.dispose();
  });
  return {
    pictures: made.array,
    colours: made.colours,
    pictureOf,
    shapes,
    tile,
    bytes: (width * height * models.length * 4 * 4) / 3,
    dispose() {
      gl.deleteTexture(made.array);
      gl.deleteTexture(made.colours);
    },
  };
}
