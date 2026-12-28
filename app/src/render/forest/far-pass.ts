// Draws the far trees of the whole map from one texture of plants.
import { createCityProgram, type CityContext } from '../city/city-layer';
import type { GlProgram } from '../city/gl-program';
import type { PageView } from '../city/page-view';
import { FIRST_LAYER_UNIT } from '../city/texture-units';
import { createFarChoice, type FarReach } from './far-choice';
import type { ForestLight } from './far-light';
import type { FarPictures } from './far-pictures';
import { RECORD_WORDS, RECORDS_WIDE, type FarRecords } from './far-records';
import { FAR_FRAGMENT, FAR_VERTEX } from './far-shaders';
import { SPECIES } from './species';
import { MOST_PICTURES, type TreeList } from './tree-choice';

const FAR_UNIT = {
  uPlants: FIRST_LAYER_UNIT,
  uPlantLight: FIRST_LAYER_UNIT + 1,
  uFarColours: FIRST_LAYER_UNIT + 2,
  uFarPictures: FIRST_LAYER_UNIT + 3,
  uList: FIRST_LAYER_UNIT + 4,
} as const;
const INDICES = 6;
/** Lists in flight, so that no frame waits for the one before. */
const FLIGHTS = 3;

interface MultiDraw {
  multiDrawElementsWEBGL(
    mode: number,
    counts: Int32Array,
    countsAt: number,
    type: number,
    offsets: Int32Array,
    offsetsAt: number,
    draws: number,
  ): void;
}

export interface FarPass {
  ready(): boolean;
  /** The static forest from `begin` on, and before it the pictures of the list. */
  draw(
    view: PageView,
    begin: number,
    list: TreeList | null,
    area?: FarReach,
    height?: number,
  ): void;
  reach: FarReach;
  /** Takes a plant away for good or gives it back. */
  setHidden(plant: number, on: boolean): void;
  readonly stats: { draws: number; triangles: number };
  readonly bytes: number;
  dispose(): void;
}

/** The records as a texture of whole numbers. */
export function uploadPlants(gl: WebGL2RenderingContext, { words }: FarRecords): WebGLTexture {
  const texture = gl.createTexture();
  const rows = words.length / RECORD_WORDS / RECORDS_WIDE;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, RECORDS_WIDE, rows);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  const format = [gl.RGBA_INTEGER, gl.UNSIGNED_INT] as const;
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RECORDS_WIDE, rows, ...format, words);
  return texture;
}

export function createFarPass(
  context: CityContext,
  far: FarRecords,
  plants: WebGLTexture,
  plantLight: Pick<ForestLight, 'texture' | 'dispose'>,
  pictures: FarPictures,
  reach: FarReach,
): FarPass {
  const { gl } = context;
  const multi = (gl as { getExtension(name: string): unknown }).getExtension(
    'WEBGL_multi_draw',
  ) as MultiDraw | null;
  const smooth = context.canvasSamples > 1;
  const make = (defines: readonly string[]): GlProgram =>
    createCityProgram(context, {
      name: 'far trees',
      vertex: FAR_VERTEX,
      fragment: FAR_FRAGMENT,
      defines: [...(smooth ? ['SMOOTH_EDGE'] : []), ...defines],
      units: FAR_UNIT,
    });
  const [program, listed] = [make([]), make(['LISTED'])];
  const lists = Array.from({ length: FLIGHTS }, () => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32F, MOST_PICTURES, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return texture;
  });
  const entries = new Float32Array(MOST_PICTURES * 2);
  let flight = 0;
  let uploaded: TreeList | undefined;
  let revision = 0;
  const vertices = gl.createVertexArray();
  const indexBuffer = gl.createBuffer();
  const indices = new Uint32Array(far.count * INDICES);
  for (let i = 0; i < far.count; i++)
    for (let k = 0; k < INDICES; k++) indices[i * INDICES + k] = i * 4 + [0, 1, 2, 2, 1, 3][k]!;
  gl.bindVertexArray(vertices);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const kinds = new Float32Array(SPECIES.length * 4);
  pictures.pictureOf.forEach((picture, species) => {
    kinds.set([picture, pictures.shapes[picture * 4]!, 0, 0], species * 4);
  });
  const choose = createFarChoice(far);
  const stats = { draws: 0, triangles: 0 };
  const wired = new Set<GlProgram>();

  function use(
    user: GlProgram,
    view: PageView,
    begin: number,
    reach: FarReach,
    heightPx: number,
  ): void {
    gl.useProgram(user.program);
    if (!wired.has(user)) {
      wired.add(user);
      gl.uniform4fv(user.uniform('uKinds'), kinds);
      const [width, height] = pictures.tile;
      gl.uniform2f(user.uniform('uTile'), 0.5 / width, 0.5 / height);
    }
    const { eye, viewProjection: m } = view;
    gl.uniform4f(user.uniform('uOrigin'), far.x0 - eye[0]!, -eye[1]!, far.z0 - eye[2]!, begin);
    // How many pixels a metre spans at distance 1: the length of the row that makes clip y.
    const pixels = Math.hypot(m[1]!, m[5]!, m[9]!) * heightPx * 0.5;
    gl.uniform4f(user.uniform('uReach'), reach.thin, reach.end, pixels, pictures.tile[1]);
  }

  /** Uploads the pictures of the list, with the places of the plants among the records. */
  function uploadList(list: TreeList): void {
    const changed = uploaded !== list || revision !== list.revision;
    if (changed) flight = (flight + 1) % FLIGHTS;
    gl.activeTexture(gl.TEXTURE0 + FAR_UNIT.uList);
    gl.bindTexture(gl.TEXTURE_2D, lists[flight]!);
    if (!changed) return;
    uploaded = list;
    revision = list.revision;
    const { pictures: from, pictureCount } = list;
    for (let k = 0; k < pictureCount; k++) {
      entries[k * 2] = far.slotOf[from[k * 2]!]!;
      entries[k * 2 + 1] = from[k * 2 + 1]!;
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, pictureCount, 1, gl.RG, gl.FLOAT, entries);
  }

  return {
    stats,
    reach,
    bytes: indices.byteLength + far.words.byteLength + far.words.length + pictures.bytes,
    ready: () => [program.ready(), listed.ready()].every(Boolean),
    draw(view, begin, list, area, height = gl.drawingBufferHeight) {
      area ??= this.reach;
      const runs = choose(view, area);
      stats.draws = 0;
      stats.triangles = (runs.trees + (list?.pictureCount ?? 0)) * 2;
      for (const [unit, target, texture] of [
        [FAR_UNIT.uPlants, gl.TEXTURE_2D, plants],
        [FAR_UNIT.uPlantLight, gl.TEXTURE_2D, plantLight.texture],
        [FAR_UNIT.uFarColours, gl.TEXTURE_2D, pictures.colours],
        [FAR_UNIT.uFarPictures, gl.TEXTURE_2D_ARRAY, pictures.pictures],
      ] as const) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(target, texture);
      }
      gl.bindVertexArray(vertices);
      if (smooth && list) {
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true, true, true, false);
      }
      if (list?.pictureCount) {
        uploadList(list);
        use(listed, view, begin, area, height);
        gl.drawElements(gl.TRIANGLES, list.pictureCount * INDICES, gl.UNSIGNED_INT, 0);
        stats.draws++;
      }
      use(program, view, begin, area, height);
      if (multi) {
        const { count, first, length } = runs;
        const type = gl.UNSIGNED_INT;
        multi.multiDrawElementsWEBGL(gl.TRIANGLES, count, 0, type, first, 0, length);
        stats.draws++;
      } else
        for (let k = 0; k < runs.length; k++, stats.draws++)
          gl.drawElements(gl.TRIANGLES, runs.count[k]!, gl.UNSIGNED_INT, runs.first[k]!);
      if (smooth && list) {
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true, true, true, true);
      }
    },
    setHidden(plant, on) {
      const slot = far.slotOf[plant]!;
      const record = far.words.slice(slot * RECORD_WORDS, (slot + 1) * RECORD_WORDS);
      if (on) record[2] = record[2]! & 0xffff;
      context.raw(() => {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, plants);
        const place = [slot % RECORDS_WIDE, Math.floor(slot / RECORDS_WIDE), 1, 1] as const;
        const format = [gl.RGBA_INTEGER, gl.UNSIGNED_INT] as const;
        gl.texSubImage2D(gl.TEXTURE_2D, 0, ...place, ...format, record);
      });
    },
    dispose() {
      for (const user of [program, listed]) user.dispose();
      for (const texture of lists) gl.deleteTexture(texture);
      gl.deleteVertexArray(vertices);
      gl.deleteBuffer(indexBuffer);
      gl.deleteTexture(plants);
      plantLight.dispose();
      pictures.dispose();
    },
  };
}
