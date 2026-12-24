// Draws the hedges of the map around the player.
import { createCityProgram, type CityContext, type CityLayer } from '../city/city-layer';
import type { CullView } from '../city/page-cull';
import { BUSH_DEPTH_FRAGMENT } from './bush-shader';
import { PLANT_FRAGMENT, PLANT_VERTEX_HEAD } from './cover-glsl';
import type { GroundWindow } from './ground-window';
import { HEDGE_VERTEX_BYTES, hedgeMesh, type HedgeRow } from './hedge-mesh';
import type { PlantPictures } from './plant-pictures';
import { PLANT_UNITS } from './tuft-layer';

/** Hedges sink into the ground at this distance: the survey ends there, m. */
const REACH_M = 118;

const VERTEX = `${PLANT_VERTEX_HEAD}
layout(location = 0) in vec3 aPlace;   // x, z, height above the ground
layout(location = 1) in vec2 aPicture;
layout(location = 2) in ivec4 aNormal; // and the layer
layout(location = 3) in vec4 aTint;
void main() {
  nowhere();
  vec2 from = aPlace.xy - uEye.xz;
  float distance = length(from);
#ifndef DEPTH_ONLY
  if (distance > ${REACH_M.toFixed(1)}) return;
#endif
  Ground g = groundAt(aPlace.xy);
  if (g.kind == 0) return;
  float up = aPlace.z;
#ifndef DEPTH_ONLY
  up *= 1.0 - smoothstep(${(REACH_M - 14).toFixed(1)}, ${REACH_M.toFixed(1)}, distance);
#endif
  vec3 v = vec3(from.x, g.height + up - 0.03 - uEye.y, from.y);
  vec3 N = normalize(vec3(aNormal.xyz));
  gl_Position = uViewProjection * vec4(v, 1.0);
  vUv = vec3(aPicture, float(aNormal.w));
  vFoot = vec4(vec3(0.05, 0.1, 0.03), 1.0);
#ifndef DEPTH_ONLY
  shine(aTint.rgb, v + N * 0.3, N, mix(0.5, 1.0, clamp(aPlace.z / 0.9, 0.0, 1.0)), 0.3);
#endif
}`;

export function createHedgeLayer(
  context: CityContext,
  window: GroundWindow,
  plants: PlantPictures,
  rows: readonly HedgeRow[],
): CityLayer {
  const { gl } = context;
  const program = (name: string, fragment: string, define: string) =>
    createCityProgram(context, {
      name,
      vertex: VERTEX,
      fragment,
      defines: [define],
      units: PLANT_UNITS,
    });
  const colour = program('hedges', PLANT_FRAGMENT, 'SUN_MAP');
  const depth = program('hedge shadows', BUSH_DEPTH_FRAGMENT, 'DEPTH_ONLY');
  const { vertices, indices, squares } = hedgeMesh(rows, plants.pictures);
  const array = gl.createVertexArray();
  const buffers = [gl.createBuffer(), gl.createBuffer()] as const;
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  for (const place of [0, 1, 2, 3]) gl.enableVertexAttribArray(place);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, HEDGE_VERTEX_BYTES, 0);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, HEDGE_VERTEX_BYTES, 12);
  gl.vertexAttribIPointer(2, 4, gl.BYTE, HEDGE_VERTEX_BYTES, 20);
  gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, HEDGE_VERTEX_BYTES, 24);
  gl.bindVertexArray(null);

  /** `flat`: the view of the sun, which sees every square in reach. */
  function draw({ planes, eye }: CullView, flat: boolean): void {
    const reach = flat ? 2 * REACH_M : REACH_M;
    gl.activeTexture(gl.TEXTURE0 + PLANT_UNITS.uWindow);
    gl.bindTexture(gl.TEXTURE_2D, window.texture);
    gl.activeTexture(gl.TEXTURE0 + PLANT_UNITS.uPlants);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, plants.texture);
    gl.bindVertexArray(array);
    for (const { x, z, radius, firstIndex, indices: count } of squares) {
      if (Math.hypot(x - eye[0]!, z - eye[2]!) > reach + radius) continue;
      let seen = true;
      for (let o = 0; o < 16 && seen && !flat; o += 4) {
        const scale = Math.hypot(planes[o]!, planes[o + 1]!, planes[o + 2]!);
        // Heights are only known on the GPU: the eye stands about as high as the hedges.
        const side =
          planes[o]! * x + planes[o + 1]! * eye[1]! + planes[o + 2]! * z + planes[o + 3]!;
        seen = side > -(radius + 10) * scale;
      }
      if (seen) gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, firstIndex * 4);
    }
  }

  return {
    ready: () => [colour, depth].map(one => one.ready()).every(Boolean),
    draw(view) {
      gl.useProgram(colour.program);
      draw(view, false);
    },
    drawDepth(view) {
      gl.useProgram(depth.program);
      draw(view, true);
    },
    dispose() {
      gl.deleteVertexArray(array);
      for (const buffer of buffers) gl.deleteBuffer(buffer);
      gl.deleteProgram(colour.program);
      gl.deleteProgram(depth.program);
    },
  };
}
