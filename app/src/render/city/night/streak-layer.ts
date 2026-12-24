// Draws the ribbons of streaks.ts on the road, added to the picture after everything solid.
import type { Scene } from '@babylonjs/core/scene';
import { FRAME_GLSL } from '../../light/frame-block';
import { createCityProgram, type CityContext } from '../city-layer';
import { MOST_STREAKS, STREAK_FLOATS, STREAK_PLACES } from './streaks';

/** Drawn nearer than it lies, or bumps of the road would cut it: m, and share of the distance. */
const PULL_M = 0.12;
const PULL_SHARE = 0.012;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPlace;
layout(location = 1) in vec3 aShine;
${FRAME_GLSL}
out float vAcross;
out vec3 vShine;
void main() {
  vec3 v = aPlace.xyz - uEye.xyz;
  float away = max(length(v), 0.1);
  gl_Position = uViewProjection * vec4(v, 1.0);
  vec4 nearer = uViewProjection * vec4(v * (1.0 - min(${PULL_M} / away + ${PULL_SHARE}, 0.5)), 1.0);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  vAcross = aPlace.w;
  vShine = aShine;
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in float vAcross;
in vec3 vShine;
out vec4 colour;
void main() {
  float rim = 1.0 - vAcross * vAcross;
  colour = vec4(vShine * rim * rim, 0.0);
}`;

export interface StreakLayer {
  ready(): boolean;
  /** Ribbons as `writeStreaks` writes them. Call inside `context.raw`. */
  set(corners: Float32Array, count: number): void;
  dispose(): void;
}

export function createStreakLayer(scene: Scene, context: CityContext): StreakLayer {
  const { gl, raw, frame } = context;
  const program = createCityProgram(context, {
    name: 'streaks',
    vertex: VERTEX,
    fragment: FRAGMENT,
  });
  const vertices = gl.createVertexArray();
  const buffer = gl.createBuffer();
  const order = gl.createBuffer();
  const corners = STREAK_PLACES * 2;
  const indices = new Uint16Array(MOST_STREAKS * (STREAK_PLACES - 1) * 6);
  for (let ribbon = 0, at = 0; ribbon < MOST_STREAKS; ribbon++)
    for (let k = 0; k < STREAK_PLACES - 1; k++)
      for (const corner of [0, 1, 2, 2, 1, 3]) indices[at++] = ribbon * corners + k * 2 + corner;
  let shown = 0;
  raw(() => {
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, MOST_STREAKS * corners * STREAK_FLOATS * 4, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, STREAK_FLOATS * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STREAK_FLOATS * 4, 16);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
  });

  const draw = (): void => {
    frame.bind();
    gl.useProgram(program.program);
    gl.bindVertexArray(vertices);
    for (const state of [gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(state);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.colorMask(true, true, true, false);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawElements(gl.TRIANGLES, shown * (STREAK_PLACES - 1) * 6, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    gl.bindVertexArray(null);
  };
  const observer = scene.onAfterDrawPhaseObservable.add(() => {
    if (!shown || !program.ready()) return;
    raw(draw);
    scene.resetCachedMaterial();
  });

  return {
    ready: program.ready,
    set(numbers, count) {
      shown = count;
      if (!count) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, numbers, 0, count * corners * STREAK_FLOATS);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    dispose() {
      scene.onAfterDrawPhaseObservable.remove(observer);
      gl.deleteBuffer(buffer);
      gl.deleteBuffer(order);
      gl.deleteVertexArray(vertices);
      gl.deleteProgram(program.program);
    },
  };
}
