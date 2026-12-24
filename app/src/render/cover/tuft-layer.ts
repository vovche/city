// Grass and herbs around the player as three rings of instanced tufts, one draw each.
import { createCityProgram, type CityContext, type CityLayer } from '../city/city-layer';
import { FIRST_LAYER_UNIT } from '../city/texture-units';
import { createCellRing, type CellRing } from './cell-ring';
import { PLANT_FRAGMENT } from './cover-glsl';
import type { GroundWindow } from './ground-window';
import type { PlantPictures } from './plant-pictures';
import type { PressedGrass } from './pressed-grass';
import { mixWords, RINGS, speciesFloats, type Ring } from './species';
import { tuftMesh } from './tuft-mesh';
import { TUFT_ATTRIBUTE, TUFT_VERTEX } from './tuft-shader';

const SPREAD_SECONDS = 1.5;

/** Texture units of the plant layers. */
export const PLANT_UNITS = {
  uWindow: FIRST_LAYER_UNIT,
  uPlants: FIRST_LAYER_UNIT + 1,
  uPressed: FIRST_LAYER_UNIT + 2,
} as const;

interface RingPlan {
  /** Side of a cell, m; blocks of the ground window are whole numbers of cells. */
  cellM: 4 | 8;
  /** Places along the side of a cell; one tuft each at most. */
  places: number;
  /** The first tuft ends at `from`, the last one at `to`, m. */
  from: number;
  to: number;
  storeys: 1 | 2;
}

export const RING_PLANS: Readonly<Record<'full' | 'lean', Partial<Record<Ring, RingPlan>>>> = {
  full: {
    near: { cellM: 4, places: 15, from: 5, to: 16, storeys: 1 },
    wide: { cellM: 8, places: 9, from: 30, to: 58, storeys: 1 },
    plants: { cellM: 8, places: 6, from: 24, to: 46, storeys: 2 },
  },
  lean: {
    near: { cellM: 4, places: 7, from: 5, to: 10, storeys: 1 },
    wide: { cellM: 8, places: 7, from: 9, to: 18, storeys: 1 },
    plants: { cellM: 8, places: 4, from: 10, to: 18, storeys: 1 },
  },
};

export interface TuftLayer extends CityLayer {
  /** 1 = as planned, 0 = no grass; the governor lowers it when the machine is too slow. */
  strength: number;
}

export function createTuftLayer(
  context: CityContext,
  window: GroundWindow,
  plants: PlantPictures,
  pressed: PressedGrass,
): TuftLayer {
  const { gl, lean } = context;
  const soft = !lean && (gl.getParameter(gl.SAMPLES) as number) > 1;
  const program = createCityProgram(context, {
    name: 'tufts',
    vertex: TUFT_VERTEX,
    fragment: PLANT_FRAGMENT,
    defines: ['SUN_MAP', ...(soft ? ['SOFT'] : [])],
    units: PLANT_UNITS,
  });
  const plans = RING_PLANS[lean ? 'lean' : 'full'];
  const rings = RINGS.flatMap((name, number) => {
    const plan = plans[name];
    if (!plan) return [];
    const mesh = tuftMesh(plan.storeys);
    const ring: CellRing = createCellRing(plan.cellM, plan.to);
    const vertices = gl.createVertexArray();
    const [corners, indices, cells] = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.corners, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(TUFT_ATTRIBUTE.corner);
    gl.vertexAttribIPointer(TUFT_ATTRIBUTE.corner, 4, gl.BYTE, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, cells);
    gl.bufferData(gl.ARRAY_BUFFER, ring.cells.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(TUFT_ATTRIBUTE.cell);
    gl.vertexAttribIPointer(TUFT_ATTRIBUTE.cell, 2, gl.SHORT, 0, 0);
    gl.vertexAttribDivisor(TUFT_ATTRIBUTE.cell, plan.places ** 2);
    gl.bindVertexArray(null);
    return [{ number, plan, ring, vertices, buffers: [corners, indices, cells], cells, mesh }];
  });
  const species = speciesFloats(plants.pictures);
  const mixes = mixWords();
  let tables = false;
  // Grass spreads from the player outwards when the first survey is there.
  let spread = 0;
  let last = 0;
  let reach = 0;

  const layer: TuftLayer = {
    strength: 1,
    ready: program.ready,
    prepare(view) {
      window.update(view.eye[0]!, view.eye[2]!, PLANT_UNITS.uWindow);
      const now = performance.now() / 1000;
      const seconds = Math.min(0.1, now - last);
      last = now;
      pressed.update(now, PLANT_UNITS.uPressed);
      if (window.known) spread = Math.min(1, spread + seconds / SPREAD_SECONDS);
      else spread = 0;
      reach = layer.strength * spread;
      for (const { ring, plan, cells } of rings) {
        ring.choose(view, window, plan.to * reach);
        if (!ring.count) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, cells);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, ring.cells, 0, ring.count * 2);
      }
    },
    drawLate() {
      gl.useProgram(program.program);
      if (!tables) {
        tables = true;
        gl.uniform4fv(program.uniform('uSpecies'), species);
        gl.uniform4uiv(program.uniform('uMixes'), mixes);
      }
      gl.activeTexture(gl.TEXTURE0 + PLANT_UNITS.uWindow);
      gl.bindTexture(gl.TEXTURE_2D, window.texture);
      gl.activeTexture(gl.TEXTURE0 + PLANT_UNITS.uPlants);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, plants.texture);
      gl.activeTexture(gl.TEXTURE0 + PLANT_UNITS.uPressed);
      gl.bindTexture(gl.TEXTURE_2D, pressed.texture);
      if (soft) {
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true, true, true, false);
      }
      for (const { number, plan, ring, vertices, mesh } of rings) {
        if (!ring.count) continue;
        gl.uniform4i(program.uniform('uRing'), number, plan.cellM, plan.places, plan.storeys);
        gl.uniform4f(program.uniform('uReach'), plan.from * reach, plan.to * reach, 0, 0);
        gl.bindVertexArray(vertices);
        gl.drawElementsInstanced(
          gl.TRIANGLES,
          mesh.indices.length,
          gl.UNSIGNED_BYTE,
          0,
          ring.count * plan.places ** 2,
        );
      }
      if (soft) {
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.colorMask(true, true, true, true);
      }
    },
    dispose() {
      for (const { vertices, buffers } of rings) {
        gl.deleteVertexArray(vertices);
        for (const buffer of buffers) gl.deleteBuffer(buffer);
      }
      gl.deleteProgram(program.program);
    },
  };
  return layer;
}
