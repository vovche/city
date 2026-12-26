// Draws the ducks and the boats: one instanced draw per model. Ducks swim their rounds in the shader.
import { seasonNow } from '../../../season/state';
import { FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { createCityProgram, type CityContext, type CityLayer } from '../city-layer';
import { floaterModels, MODEL_FLOATS } from './floater-models';
import { FLOATER, FLOATER_FLOATS } from './floater-planner';
import type { PlantPatch } from './plant-planner';

const ATTRIBUTE = { position: 0, normal: 1, colour: 2, place: 3, more: 4 } as const;
const MODELS = Object.keys(FLOATER).length;
/** Most of one model that are drawn at once. */
const MOST = 64;
const DUCKS_M = 160;
const BOATS_M = 500;
const REFILL_M = 12;

const VARYINGS = (way: 'in' | 'out'): string => `
${way} highp vec3 vPlace;
${way} vec3 vNormal;
${way} vec3 vColour;
${way} vec3 vSky;
`;

const VERTEX = `#version 300 es
precision highp float;
layout(location = ${ATTRIBUTE.position}) in vec3 aPosition;
layout(location = ${ATTRIBUTE.normal}) in vec3 aNormal;
layout(location = ${ATTRIBUTE.colour}) in vec3 aColour;
layout(location = ${ATTRIBUTE.place}) in vec3 aPlace;
layout(location = ${ATTRIBUTE.more}) in vec3 aMore; // kind, turn, seed
${FRAME_GLSL}
${SKY_GLSL}
${VARYINGS('out')}
void main() {
  bool boat = aMore.x > ${FLOATER.boat - 0.5};
  float seed = aMore.z * 6.2832;
  vec3 home = aPlace;
  float turn = aMore.y;
  float size = 1.0;
  if (boat) {
    turn += 0.05 * sin(uEye.w * 0.23 + seed);
    home.y += 0.015 * sin(uEye.w * 1.1 + seed);
  } else {
    // A round of its own, now and then faster; the path stays inside 1.7 m.
    float round = uEye.w * (0.12 + 0.08 * aMore.z) * (aMore.z > 0.5 ? 1.0 : -1.0) + 0.7 * sin(uEye.w * 0.11 + seed) + seed;
    vec2 path = vec2(1.6 * cos(round), 0.9 * sin(round));
    vec2 ahead = vec2(-1.6 * sin(round), 0.9 * cos(round)) * (aMore.z > 0.5 ? 1.0 : -1.0);
    home.xz += path;
    home.y += 0.008 * sin(uEye.w * 2.6 + seed);
    turn = atan(ahead.y, ahead.x);
    size = 1.0 + 0.15 * aMore.z;
  }
  vec2 way = vec2(cos(turn), sin(turn));
  vec3 p = aPosition * size;
  vec3 v = home - uEye.xyz + vec3(p.x * way.x - p.z * way.y, p.y, p.x * way.y + p.z * way.x);
  vNormal = vec3(aNormal.x * way.x - aNormal.z * way.y, aNormal.y, aNormal.x * way.y + aNormal.z * way.x);
  gl_Position = uViewProjection * vec4(v, 1.0);
  vPlace = v;
  vColour = aColour;
  vSky = ambientLight(vNormal);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
${VARYINGS('in')}
out vec4 colour;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${LIGHT_GLSL}
void main() {
  vec3 N = normalize(vNormal);
  if (dot(N, vPlace) > 0.0) N = -N;
  Site site = siteAt(vPlace + uEye.xyz, vec3(0.0, 1.0, 0.0));
  vec3 light = litSurface(vColour, 0.6, vec3(0.04), vPlace, N, vSky, site, 1.0);
  colour = vec4(display(throughAir(light, vPlace)), 1.0);
}`;

export interface Floaters extends CityLayer {
  set(patches: readonly PlantPatch[]): void;
}

export function createFloaters(context: CityContext): Floaters {
  const { gl, raw } = context;
  const program = createCityProgram(context, {
    name: 'floaters',
    vertex: VERTEX,
    fragment: FRAGMENT,
  });
  const { vertices, ranges } = floaterModels();
  const patches = new Map<number, Float32Array>();
  const chosen = ranges.map(() => new Float32Array(MOST * FLOATER_FLOATS));
  const counts = ranges.map(() => 0);
  const stride = FLOATER_FLOATS * 4;
  let stale = true;
  let lastX = Infinity;
  let lastZ = Infinity;

  const model = gl.createBuffer();
  const instances = gl.createBuffer();
  const arrays = raw(() => {
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    gl.bufferData(gl.ARRAY_BUFFER, MODELS * MOST * stride, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, model);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    const vaos = ranges.map((_, kind) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, model);
      for (const [k, at] of [ATTRIBUTE.position, ATTRIBUTE.normal, ATTRIBUTE.colour].entries()) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 3, gl.FLOAT, false, MODEL_FLOATS * 4, k * 12);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      for (const [k, at] of [ATTRIBUTE.place, ATTRIBUTE.more].entries()) {
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 3, gl.FLOAT, false, stride, kind * MOST * stride + k * 12);
        gl.vertexAttribDivisor(at, 1);
      }
      return vao;
    });
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return vaos;
  });

  function fill(x: number, z: number): void {
    counts.fill(0);
    for (const floaters of patches.values())
      for (let i = 0; i < floaters.length; i += FLOATER_FLOATS) {
        const kind = floaters[i + 3]!;
        const reach = kind === FLOATER.boat ? BOATS_M : DUCKS_M;
        if (Math.hypot(floaters[i]! - x, floaters[i + 2]! - z) > reach) continue;
        if (counts[kind]! >= MOST) continue;
        chosen[kind]!.set(floaters.subarray(i, i + FLOATER_FLOATS), counts[kind]! * FLOATER_FLOATS);
        counts[kind]!++;
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    for (const [kind, data] of chosen.entries())
      if (counts[kind])
        gl.bufferSubData(
          gl.ARRAY_BUFFER,
          kind * MOST * stride,
          data,
          0,
          counts[kind]! * FLOATER_FLOATS,
        );
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  return {
    ready: program.ready,
    set(next) {
      for (const { column, row, floaters } of next) {
        const key = row * 4096 + column;
        if (floaters.length) patches.set(key, floaters);
        else patches.delete(key);
      }
      stale = true;
    },
    prepare({ eye }) {
      if (!stale && Math.hypot(eye[0]! - lastX, eye[2]! - lastZ) < REFILL_M) return;
      stale = false;
      lastX = eye[0]!;
      lastZ = eye[2]!;
      fill(lastX, lastZ);
    },
    drawLate() {
      // Ducks have left and boats are pulled out while the water is ice.
      if (seasonNow.winter) return;
      if (!counts[0] && !counts[1] && !counts[2]) return;
      gl.useProgram(program.program);
      for (let kind = 0; kind < MODELS; kind++) {
        if (!counts[kind]) continue;
        gl.bindVertexArray(arrays[kind]!);
        gl.drawArraysInstanced(
          gl.TRIANGLES,
          ranges[kind]!.first,
          ranges[kind]!.count,
          counts[kind]!,
        );
      }
      gl.bindVertexArray(null);
    },
    dispose() {
      for (const array of arrays) gl.deleteVertexArray(array);
      gl.deleteBuffer(model);
      gl.deleteBuffer(instances);
      gl.deleteProgram(program.program);
    },
  };
}
