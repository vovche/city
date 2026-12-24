// Bushes up to 120 m around the player: near ones with all their cards, far ones with a few.
import { createCityProgram, type CityContext, type CityLayer } from '../city/city-layer';
import type { CullView } from '../city/page-cull';
import { BUSH_CARDS, BUSH_CORNER_BYTES, bushMesh } from './bush-mesh';
import { BUSHES } from './bush-plan';
import {
  BUSH_ATTRIBUTE,
  BUSH_DEPTH_FRAGMENT,
  BUSH_FULL_M,
  BUSH_REACH_M,
  BUSH_VERTEX,
} from './bush-shader';
import { PLANT_FRAGMENT } from './cover-glsl';
import { BUSH_FLOATS, type GroundWindow } from './ground-window';
import type { PlantPictures } from './plant-pictures';
import type { PressedGrass } from './pressed-grass';
import { PLANT_UNITS } from './tuft-layer';

const MOST_NEAR = 256;
const MOST_FAR = 1024;
const TALL_M = 2.8;
const LEAN_REACH_M = 55;

/** Bushes of one draw. */
interface BushList {
  readonly data: Float32Array;
  count: number;
}

export interface BushLayer extends CityLayer {
  /** 1 = as planned, 0 = none. */
  strength: number;
}

export function createBushLayer(
  context: CityContext,
  window: GroundWindow,
  plants: PlantPictures,
  pressed: PressedGrass,
): BushLayer {
  const { gl, lean } = context;
  const soft = !lean && (gl.getParameter(gl.SAMPLES) as number) > 1;
  const colour = createCityProgram(context, {
    name: 'bushes',
    vertex: BUSH_VERTEX,
    fragment: PLANT_FRAGMENT,
    defines: ['SUN_MAP', ...(soft ? ['SOFT'] : [])],
    units: PLANT_UNITS,
  });
  const depth = createCityProgram(context, {
    name: 'bush shadows',
    vertex: BUSH_VERTEX,
    fragment: BUSH_DEPTH_FRAGMENT,
    defines: ['DEPTH_ONLY'],
    units: PLANT_UNITS,
  });
  const table = Float32Array.from(
    BUSHES.flatMap(({ picture, height, half, own }) => {
      const found = plants.pictures[picture];
      if (!found) throw new Error(`No picture «${picture}» of a bush`);
      return [
        ...found.rect,
        found.layer,
        own,
        height[0],
        height[1] - height[0],
        half[0],
        half[1] - half[0],
        0,
        0,
      ];
    }),
  );
  const mesh = bushMesh();
  const corners = gl.createBuffer();
  const indices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.corners, gl.STATIC_DRAW);

  function createDraw(most: number, cards: number) {
    const list: BushList = { data: new Float32Array(most * BUSH_FLOATS), count: 0 };
    const vertices = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    for (const [place, offset] of [
      [BUSH_ATTRIBUTE.card, 0],
      [BUSH_ATTRIBUTE.corner, 4],
    ] as const) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribIPointer(place, 4, gl.BYTE, BUSH_CORNER_BYTES, offset);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, list.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(BUSH_ATTRIBUTE.bush);
    gl.vertexAttribPointer(BUSH_ATTRIBUTE.bush, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(BUSH_ATTRIBUTE.bush, 1);
    gl.bindVertexArray(null);
    return {
      list,
      upload(): void {
        if (!list.count) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, list.data, 0, list.count * BUSH_FLOATS);
      },
      draw(): void {
        if (!list.count) return;
        gl.bindVertexArray(vertices);
        gl.drawElementsInstanced(gl.TRIANGLES, cards * 6, gl.UNSIGNED_SHORT, 0, list.count);
      },
      dispose(): void {
        gl.deleteVertexArray(vertices);
        gl.deleteBuffer(buffer);
      },
    };
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  const near = createDraw(MOST_NEAR, BUSH_CARDS.near);
  const far = createDraw(MOST_FAR, BUSH_CARDS.far);
  const cast = createDraw(MOST_FAR, BUSH_CARDS.near);

  const lengths = new Float64Array(4);
  function choose({ planes }: CullView, visit: (at: number) => void): void {
    for (let p = 0; p < 4; p++)
      lengths[p] = Math.hypot(planes[p * 4]!, planes[p * 4 + 1]!, planes[p * 4 + 2]!);
    const { bushes, bushBlocks } = window;
    for (let b = 0; b < bushBlocks.count; b++) {
      const slot = bushBlocks.slots[b]!;
      const first = slot * window.bushesPerBlock * BUSH_FLOATS;
      for (let k = 0; k < window.bushesPerBlock; k++) {
        const at = first + k * BUSH_FLOATS;
        if (bushes[at + 3]! < 0) continue;
        let seen = true;
        for (let p = 0; p < 4 && seen; p++) {
          const o = p * 4;
          const side =
            planes[o]! * bushes[at]! +
            planes[o + 1]! * (bushes[at + 1]! + TALL_M / 2) +
            planes[o + 2]! * bushes[at + 2]! +
            planes[o + 3]!;
          seen = side > -TALL_M * lengths[p]!;
        }
        if (seen) visit(at);
      }
    }
  }
  function push(list: BushList, at: number): void {
    const o = list.count * BUSH_FLOATS;
    if (o === list.data.length) return;
    for (let k = 0; k < BUSH_FLOATS; k++) list.data[o + k] = window.bushes[at + k]!;
    list.count++;
  }
  let eye: ArrayLike<number> = [0, 0, 0];
  let reach = 0;
  const addSeen = (at: number): void => {
    const distance = Math.hypot(
      window.bushes[at]! - eye[0]!,
      window.bushes[at + 1]! - eye[1]!,
      window.bushes[at + 2]! - eye[2]!,
    );
    if (distance < reach) push(distance < BUSH_FULL_M[1] && !lean ? near.list : far.list, at);
  };
  const addCast = (at: number): void => push(cast.list, at);
  const bind = (): void => {
    gl.activeTexture(gl.TEXTURE0 + PLANT_UNITS.uPlants);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, plants.texture);
    gl.activeTexture(gl.TEXTURE0 + PLANT_UNITS.uPressed);
    gl.bindTexture(gl.TEXTURE_2D, pressed.texture);
  };
  const fill = (program: typeof colour, farthest: number): void => {
    gl.useProgram(program.program);
    gl.uniform4fv(program.uniform('uBushes'), table);
    gl.uniform1f(program.uniform('uReach'), farthest);
  };

  const layer: BushLayer = {
    strength: 1,
    ready: () => [colour, depth].map(program => program.ready()).every(Boolean),
    prepare(view) {
      near.list.count = far.list.count = 0;
      eye = view.eye;
      reach = (lean ? LEAN_REACH_M : BUSH_REACH_M) * layer.strength;
      choose(view, addSeen);
      near.upload();
      far.upload();
    },
    draw() {
      if (!near.list.count && !far.list.count) return;
      bind();
      fill(colour, reach);
      if (soft) {
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true, true, true, false);
      }
      near.draw();
      far.draw();
      if (soft) {
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true, true, true, true);
      }
    },
    drawDepth(view) {
      if (lean) return;
      cast.list.count = 0;
      choose(view, addCast);
      cast.upload();
      bind();
      // Every bush of the map casts its shadow, wherever the player is.
      fill(depth, 1e4);
      cast.draw();
    },
    dispose() {
      for (const draw of [near, far, cast]) draw.dispose();
      gl.deleteBuffer(corners);
      gl.deleteBuffer(indices);
      gl.deleteProgram(colour.program);
      gl.deleteProgram(depth.program);
    },
  };
  return layer;
}
