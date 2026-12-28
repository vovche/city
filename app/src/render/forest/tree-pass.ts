// Draws lists of trees with their models: all trunks in one call, all leaves in another.
import { createCityProgram, type CityContext } from '../city/city-layer';
import type { GlProgram } from '../city/gl-program';
import { DEPTH_FRAGMENT } from '../city/shaders/page-vertex';
import { FIRST_LAYER_UNIT } from '../city/texture-units';
import { INSTANCE_FLOATS, LEVELS, MOST_INSTANCES, type TreeList } from './tree-choice';
import type { TreeGeometry } from './tree-geometry';
import type { TreeLibrary } from './tree-library';
import {
  BASE_ROW,
  INSTANCE_ROWS,
  LEAF_DEPTH_FRAGMENT,
  LEAF_FRAGMENT,
  TREE_VERTEX,
  WOOD_FRAGMENT,
} from './tree-shaders';
import type { TreeTextures } from './tree-textures';

const TREE_UNIT = {
  uInstances: FIRST_LAYER_UNIT,
  uLeaves: FIRST_LAYER_UNIT + 1,
  uLeafNormals: FIRST_LAYER_UNIT + 2,
  uBarks: FIRST_LAYER_UNIT + 3,
} as const;
/** Two pictures in flight must not wait for each other's list. */
const FLIGHTS = 3;

interface MultiDraw {
  multiDrawElementsInstancedWEBGL(
    mode: number,
    counts: Int32Array,
    countsAt: number,
    type: number,
    offsets: Int32Array,
    offsetsAt: number,
    instances: Int32Array,
    instancesAt: number,
    draws: number,
  ): void;
}

export const TREE_PART = { wood: 0, leaves: 1 } as const;
export type TreePart = (typeof TREE_PART)[keyof typeof TREE_PART];

/** The list on the GPU, ready to be drawn in parts. */
export interface TreeBatch {
  upload(list: TreeList): void;
  readonly instances: number;
}

export interface TreePass {
  ready(): boolean;
  createBatch(): TreeBatch;
  draw(batch: TreeBatch, part: TreePart): void;
  drawDepth(batch: TreeBatch): void;
  /** One tree of the batch that leans by an angle around a horizontal axis. */
  drawFalling(batch: TreeBatch, axisX: number, axisZ: number, angle: number): void;
  readonly stats: { draws: number; triangles: number };
  readonly bytes: number;
  dispose(): void;
}

export function createTreePass(
  context: CityContext,
  library: TreeLibrary,
  geometry: TreeGeometry,
  textures: TreeTextures,
): TreePass {
  const { gl, lean } = context;
  const multi = (gl as { getExtension(name: string): unknown }).getExtension(
    'WEBGL_multi_draw',
  ) as MultiDraw | null;
  const smooth = (gl.getParameter(gl.SAMPLES) as number) > 1;
  const make = (name: string, fragment: string, defines: readonly string[]): GlProgram =>
    createCityProgram(context, {
      name,
      vertex: TREE_VERTEX,
      fragment,
      defines: [...(multi && !defines.includes('FALLING') ? ['MULTI'] : []), ...defines],
      units: TREE_UNIT,
    });
  const leafLooks = [
    ...(lean ? [] : ['SUN_MAP']),
    ...(smooth ? ['SMOOTH_EDGE'] : []),
    ...(textures.leafNormals ? ['LEAF_RELIEF'] : []),
  ];
  const woodLooks = ['WOOD', ...(lean ? [] : ['SUN_MAP'])];
  const programs = {
    wood: make('wood', WOOD_FRAGMENT, woodLooks),
    leaves: make('leaves', LEAF_FRAGMENT, leafLooks),
    woodDepth: make('wood depth', DEPTH_FRAGMENT, ['WOOD', 'DEPTH_ONLY']),
    leafDepth: make('leaf depth', LEAF_DEPTH_FRAGMENT, ['DEPTH_ONLY']),
    fallingWood: make('falling wood', WOOD_FRAGMENT, [...woodLooks, 'FALLING']),
    fallingLeaves: make('falling leaves', LEAF_FRAGMENT, [...leafLooks, 'FALLING']),
  };

  const { vertices } = geometry;
  const most = library.models.length * LEVELS;
  const firsts = [new Int32Array(most), new Int32Array(most)];
  const counts = [new Int32Array(most), new Int32Array(most)];
  const instanceCounts = new Int32Array(most);
  const stats = { draws: 0, triangles: 0 };
  const owned: WebGLTexture[] = [];
  /** Which list the arrays above describe. */
  let described: Batch | null = null;

  class Batch implements TreeBatch {
    instances = 0;
    groups = 0;
    private readonly planes: Float32Array;
    private readonly table: Int32Array;
    private readonly flights: WebGLTexture[];
    private flight = 0;
    private uploaded?: TreeList;
    private revision = 0;

    constructor() {
      this.planes = new Float32Array(MOST_INSTANCES * 4 * INSTANCE_ROWS);
      this.table = new Int32Array(most * 3);
      this.flights = Array.from({ length: FLIGHTS }, () => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + TREE_UNIT.uInstances);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, MOST_INSTANCES, INSTANCE_ROWS);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        owned.push(texture);
        return texture;
      });
    }

    get texture(): WebGLTexture {
      return this.flights[this.flight]!;
    }

    upload(list: TreeList): void {
      if (this.uploaded === list && this.revision === list.revision) return;
      this.uploaded = list;
      this.revision = list.revision;
      this.instances = list.count;
      this.groups = list.groupCount;
      described = null;
      if (!list.count) return;
      const { planes, table } = this;
      const row = MOST_INSTANCES * 4;
      for (let i = 0; i < list.count; i++)
        for (let k = 0; k < INSTANCE_FLOATS; k++)
          planes[(k >> 2) * row + i * 4 + (k & 3)] = list.instances[i * INSTANCE_FLOATS + k]!;
      for (let g = 0; g < list.groupCount; g++) {
        for (let k = 0; k < 3; k++) table[g * 3 + k] = list.groups[g * 3 + k]!;
        planes[BASE_ROW * row + g * 4] = table[g * 3 + 1]!;
      }
      this.flight = (this.flight + 1) % FLIGHTS;
      gl.activeTexture(gl.TEXTURE0 + TREE_UNIT.uInstances);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, MOST_INSTANCES);
      const width = Math.max(list.count, list.groupCount);
      const format = [gl.RGBA, gl.FLOAT] as const;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, INSTANCE_ROWS, ...format, planes);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    }

    /** Fills the arguments of the calls, for both parts at once. */
    describe(): void {
      if (described === this) return;
      described = this;
      for (let g = 0; g < this.groups; g++) {
        const group = this.table[g * 3]!;
        const level = library.models[(group / LEVELS) | 0]!.levels[group % LEVELS]!;
        firsts[0]![g] = level.first * 4;
        counts[0]![g] = level.bark;
        firsts[1]![g] = (level.first + level.bark) * 4;
        counts[1]![g] = level.count - level.bark;
        instanceCounts[g] = this.table[g * 3 + 2]!;
      }
    }
  }

  function bind(program: GlProgram, batch: Batch): void {
    batch.describe();
    gl.useProgram(program.program);
    gl.bindVertexArray(vertices);
    gl.activeTexture(gl.TEXTURE0 + TREE_UNIT.uInstances);
    gl.bindTexture(gl.TEXTURE_2D, batch.texture);
    for (const [unit, texture] of [
      [TREE_UNIT.uLeaves, textures.leaves],
      [TREE_UNIT.uLeafNormals, textures.leafNormals],
      [TREE_UNIT.uBarks, textures.barks],
    ] as const) {
      if (!texture) continue;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    }
  }

  function submit(program: GlProgram, batch: Batch, part: TreePart, one = false): void {
    if (!batch.groups) return;
    bind(program, batch);
    if (multi && !one) {
      const [first, count] = [firsts[part]!, counts[part]!];
      const type = gl.UNSIGNED_INT;
      const { groups } = batch;
      multi.multiDrawElementsInstancedWEBGL(
        ...([gl.TRIANGLES, count, 0, type, first, 0, instanceCounts, 0, groups] as const),
      );
      stats.draws++;
    } else {
      const group = program.uniform('uGroup');
      for (let g = 0; g < batch.groups; g++) {
        gl.uniform1i(group, g);
        const [count, first] = [counts[part]![g]!, firsts[part]![g]!];
        gl.drawElementsInstanced(
          ...([gl.TRIANGLES, count, gl.UNSIGNED_INT, first, instanceCounts[g]!] as const),
        );
        stats.draws++;
      }
    }
    for (let g = 0; g < batch.groups; g++)
      stats.triangles += (counts[part]![g]! / 3) * instanceCounts[g]!;
  }

  /** The samples of a pixel are covered by the alpha of a leaf; the canvas itself stays opaque. */
  function smoothEdges(on: boolean): void {
    if (!smooth) return;
    if (on) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.colorMask(true, true, true, !on);
  }

  return {
    stats,
    bytes: 3 * FLIGHTS * MOST_INSTANCES * INSTANCE_ROWS * 16 + textures.bytes,
    ready: () =>
      Object.values(programs)
        .map(program => program.ready())
        .every(Boolean),
    createBatch: () => new Batch(),
    draw(batch, part) {
      const leaves = part === TREE_PART.leaves;
      if (leaves) smoothEdges(true);
      submit(leaves ? programs.leaves : programs.wood, batch as Batch, part);
      if (leaves) smoothEdges(false);
    },
    drawDepth(batch) {
      submit(programs.woodDepth, batch as Batch, TREE_PART.wood);
      submit(programs.leafDepth, batch as Batch, TREE_PART.leaves);
    },
    drawFalling(batch, axisX, axisZ, angle) {
      const { fallingWood, fallingLeaves } = programs;
      for (const program of [fallingWood, fallingLeaves]) {
        gl.useProgram(program.program);
        const tilt = program.uniform('uTilt');
        gl.uniform4f(tilt, axisX, axisZ, Math.sin(angle), Math.cos(angle));
      }
      submit(fallingWood, batch as Batch, TREE_PART.wood, true);
      smoothEdges(true);
      submit(fallingLeaves, batch as Batch, TREE_PART.leaves, true);
      smoothEdges(false);
    },
    dispose() {
      for (const { program } of Object.values(programs)) gl.deleteProgram(program);
      for (const texture of owned) gl.deleteTexture(texture);
    },
  };
}
