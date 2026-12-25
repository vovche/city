// The GL side of the car layer: programs, the texture with the rows, and the draw calls.
import { createCityProgram, type CityContext } from '../city/city-layer';
import type { GlProgram } from '../city/gl-program';
import { resetUnpacking } from '../city/gl-program';
import { FIRST_LAYER_UNIT } from '../city/texture-units';
import { MODEL_ROWS, ROW_FLOATS, ROW_TEXELS } from './car-format';
import { ROW_COUNT, type CarRows, type Section } from './car-rows';
import type { CarStock } from './car-stock';
import { CAR_DEPTH_FRAGMENT, carFragment } from './shaders/car-fragment';
import { GLOW_FRAGMENT, GLOW_VERTEX, MARK_FRAGMENT, MARK_VERTEX } from './shaders/car-marks-shader';
import { CAR_VERTEX } from './shaders/car-vertex';

const UNITS = {
  uCars: FIRST_LAYER_UNIT,
  uCarPictures: FIRST_LAYER_UNIT + 1,
  uHeights: FIRST_LAYER_UNIT + 2,
} as const;
/** Corners of the four lamps of a car. */
const GLOW_CORNERS = 24;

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

/** Everything that draws returns the number of its draw calls. */
export interface CarPrograms {
  ready(): boolean;
  setPictures(texture: WebGLTexture): void;
  setPlates(layer: number, place: readonly [number, number, number, number]): void;
  /** Sends the used rows of a section. */
  upload(rows: CarRows, section: Section): void;
  drawCars(section: Section, fading: boolean): number;
  /** Cars with an open door: both faces of the sheet, with the program of the cross-fade. */
  drawDoors(section: Section): number;
  drawGlass(section: Section): number;
  drawShadows(section: Section): number;
  drawMarks(section: Section): number;
  dispose(): void;
}

export interface CarProgramOptions {
  stock: CarStock;
  heights: WebGLTexture;
  metresOfRed: number;
}

export function createCarPrograms(
  context: CityContext,
  { stock, heights, metresOfRed }: CarProgramOptions,
): CarPrograms {
  const { gl } = context;
  const multi = (gl as { getExtension(name: string): unknown }).getExtension(
    'WEBGL_multi_draw',
  ) as MultiDraw | null;
  const make = (name: string, vertex: string, fragment: string, define?: string): GlProgram =>
    createCityProgram(context, {
      name,
      vertex,
      fragment,
      defines: ['SUN_MAP', ...(multi ? ['MULTI_DRAW'] : []), ...(define ? [define] : [])],
      units: UNITS,
    });
  const lit = carFragment(metresOfRed);
  const solid = make('car', CAR_VERTEX, lit);
  const fade = make('car-fade', CAR_VERTEX, lit, 'FADE');
  const glass = make('car-glass', CAR_VERTEX, lit, 'SEE_THROUGH');
  const depth = make('car-depth', CAR_VERTEX, CAR_DEPTH_FRAGMENT, 'DEPTH_ONLY');
  const marks = make('car-marks', MARK_VERTEX, MARK_FRAGMENT);
  const glows = make('car-glows', GLOW_VERTEX, GLOW_FRAGMENT);
  const programs = [solid, fade, glass, depth, marks, glows];
  const nothing = gl.createVertexArray();

  /** Until the pictures of the models are there: one layer nobody reads. */
  let pictures = gl.createTexture();
  let plates: readonly number[] = [0, 0, 1, 1];
  let plateLayer = -1;
  let modelsSent = -1;
  const rowTexture = context.raw(() => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, ROW_TEXELS, ROW_COUNT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, pictures);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1);
    return made;
  });

  function bindTextures(): void {
    gl.activeTexture(gl.TEXTURE0 + UNITS.uCars);
    gl.bindTexture(gl.TEXTURE_2D, rowTexture);
    gl.activeTexture(gl.TEXTURE0 + UNITS.uCarPictures);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, pictures);
    gl.activeTexture(gl.TEXTURE0 + UNITS.uHeights);
    gl.bindTexture(gl.TEXTURE_2D, heights);
  }

  /** Rows `first` … of the texture, from the same rows of `data`. */
  function send(data: Float32Array, first: number, count: number): void {
    gl.activeTexture(gl.TEXTURE0 + UNITS.uCars);
    gl.bindTexture(gl.TEXTURE_2D, rowTexture);
    resetUnpacking(gl);
    const [target, format, type] = [gl.TEXTURE_2D, gl.RGBA, gl.FLOAT];
    const from = first * ROW_FLOATS;
    gl.texSubImage2D(target, 0, 0, first, ROW_TEXELS, count, format, type, data, from);
  }

  function run(
    program: GlProgram,
    { first, used }: Section,
    counts: Int32Array,
    offsets: Int32Array,
  ): number {
    gl.useProgram(program.program);
    gl.uniform1i(program.uniform('uFirst'), first);
    gl.uniform4f(program.uniform('uPlates'), plates[0]!, plates[1]!, plates[2]!, plates[3]!);
    gl.uniform1f(program.uniform('uPlateLayer'), plateLayer);
    bindTextures();
    gl.bindVertexArray(stock.vertices);
    if (multi) {
      multi.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 0, gl.UNSIGNED_INT, offsets, 0, used);
    } else {
      const place = program.uniform('uDraw');
      for (let i = 0; i < used; i++) {
        gl.uniform1i(place, i);
        gl.drawElements(gl.TRIANGLES, counts[i]!, gl.UNSIGNED_INT, offsets[i]!);
      }
    }
    // Whoever binds an index buffer next must not hang it into this array.
    gl.bindVertexArray(null);
    return multi ? 1 : used;
  }

  /** Cars are closed and wound clockwise. */
  function outside(program: GlProgram, section: Section, counts: Int32Array, offsets: Int32Array) {
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CW);
    const draws = run(program, section, counts, offsets);
    gl.frontFace(gl.CCW);
    gl.disable(gl.CULL_FACE);
    return draws;
  }

  function blended(work: () => number): number {
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.depthMask(false);
    const draws = work();
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    return draws;
  }

  return {
    ready: () => stock.revision > 0 && programs.map(program => program.ready()).every(Boolean),
    setPictures(texture) {
      gl.deleteTexture(pictures);
      pictures = texture;
    },
    setPlates(layer, place) {
      plateLayer = layer;
      plates = place;
    },
    upload({ data }, { first, used }) {
      if (modelsSent !== stock.revision) {
        modelsSent = stock.revision;
        send(stock.rows, 0, MODEL_ROWS);
      }
      if (used) send(data, first, used);
    },
    drawCars: (section, fading) =>
      section.used ? outside(fading ? fade : solid, section, section.counts, section.offsets) : 0,
    drawDoors(section) {
      if (!section.used) return 0;
      // The sheets of a car are clockwise; the shader tells their two faces apart.
      gl.frontFace(gl.CW);
      const draws = run(fade, section, section.counts, section.offsets);
      gl.frontFace(gl.CCW);
      return draws;
    },
    drawShadows: section =>
      section.used ? run(depth, section, section.counts, section.offsets) : 0,
    drawGlass(section) {
      if (!section.used) return 0;
      return blended(() => {
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        return outside(glass, section, section.glassCounts, section.glassOffsets);
      });
    },
    drawMarks({ first, used }) {
      if (!used) return 0;
      return blended(() => {
        gl.bindVertexArray(nothing);
        // Light on top of the ground, times what is left of it. The canvas stays opaque.
        gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.ONE);
        gl.useProgram(marks.program);
        bindTextures();
        gl.uniform1i(marks.uniform('uFirst'), first);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, used);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(glows.program);
        gl.uniform1i(glows.uniform('uFirst'), first);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, GLOW_CORNERS, used);
        gl.bindVertexArray(null);
        return 2;
      });
    },
    dispose() {
      for (const { program } of programs) gl.deleteProgram(program);
      gl.deleteVertexArray(nothing);
      gl.deleteTexture(rowTexture);
      gl.deleteTexture(pictures);
    },
  };
}
