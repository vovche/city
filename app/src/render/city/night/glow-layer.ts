// Halos around everything that shines: one additive picture per light that faces the camera, all in
// one draw, after the town and all that moves. What stands in front of a light hides its halo.
import type { Scene } from '@babylonjs/core/scene';
import { FRAME_GLSL } from '../../light/frame-block';
import { createCityProgram, type CityContext } from '../city-layer';
import { HALO, HALO_FLOATS } from './town-lights';

/** Halos that move, at most: they sit in front of the others in the buffer. */
export const MOST_MOVING = 160;
/** A far light keeps at least this radius, share of its distance, so that a street is a chain. */
const SMALLEST = 0.0042;
const SMALLEST_CORE = 0.0028;
/** Drawn nearer than the light by this, m, or its own housing would cut the halo. */
const PULL_M = 0.7;
/** Haze takes the lights over this distance, m. */
const HAZE_M = 1400;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPlace;
layout(location = 1) in vec4 aShine;
${FRAME_GLSL}
out vec2 vAt;
out vec3 vShine;
out float vCore;
void main() {
  vec3 v = aPlace.xyz - uEye.xyz;
  float away = max(length(v), 0.1);
  int how = int(aShine.w + 0.5);
  float strength = exp(-away / ${HAZE_M.toFixed(1)});
  // The shade over a lamp hides the bulb from above.
  if (how == ${HALO.shaded}) strength *= mix(1.0, 0.45, smoothstep(-0.02, 0.5, -v.y / away));
  if (how == ${HALO.blinking}) strength *= smoothstep(0.42, 0.5, abs(fract(uEye.w * 0.8) - 0.5) + 0.21);
  strength *= smoothstep(0.6, 3.0, away);
  float size = max(aPlace.w, away * ${SMALLEST});
  // Share of the radius that the bright middle takes: a lamp far off is all middle. The lamps of
  // a car are drawn with the car.
  vCore = how == ${HALO.plain} ? 0.0 : clamp(away * ${SMALLEST_CORE} / size, 0.17, 0.5);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec3 place = v * (1.0 - min(${PULL_M.toFixed(2)} / away, 0.5))
    + (uRight.xyz * corner.x + uUp.xyz * corner.y) * size;
  vAt = corner;
  vShine = aShine.rgb * strength;
  gl_Position = aPlace.w > 0.0 && strength > 0.004
    ? uViewProjection * vec4(place, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
in vec3 vShine;
in float vCore;
out vec4 colour;
void main() {
  float r = length(vAt);
  float rim = max(1.0 - r, 0.0);
  float core = vCore > 0.0 ? 1.0 - smoothstep(vCore * 0.35, vCore, r) : 0.0;
  float halo = rim * rim * (0.16 + 0.55 * exp(-r * 7.0));
  // The middle is too bright for its own colour.
  vec3 hot = mix(vShine, vec3(max(vShine.r, vShine.g)), 0.55);
  colour = vec4(vShine * halo + hot * core * 0.9, 0.0);
}`;

export interface GlowLayer {
  ready(): boolean;
  /** Lights that stand still, `HALO_FLOATS` each. */
  setStill(halos: Float32Array): void;
  /** Lights that move, at most `MOST_MOVING`; for the next picture. */
  setMoving(halos: Float32Array, count: number): void;
  /** Off: nothing is drawn. */
  setOn(on: boolean): void;
  dispose(): void;
}

export function createGlowLayer(scene: Scene, context: CityContext): GlowLayer {
  const { gl, raw, frame } = context;
  const program = createCityProgram(context, {
    name: 'glow',
    vertex: VERTEX,
    fragment: FRAGMENT,
  });
  const vertices = gl.createVertexArray();
  const buffer = gl.createBuffer();
  const bytes = HALO_FLOATS * 4;
  let still = 0;
  let on = false;
  raw(() => {
    gl.bindVertexArray(vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, MOST_MOVING * bytes, gl.DYNAMIC_DRAW);
    for (const place of [0, 1]) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, 4, gl.FLOAT, false, bytes, place * 16);
      gl.vertexAttribDivisor(place, 1);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  });
  const nobody = new Float32Array(MOST_MOVING * HALO_FLOATS);

  const draw = (): void => {
    frame.bind();
    gl.useProgram(program.program);
    gl.bindVertexArray(vertices);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.colorMask(true, true, true, false);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, MOST_MOVING + still);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    gl.bindVertexArray(null);
  };
  const observer = scene.onAfterDrawPhaseObservable.add(() => {
    if (!on || !program.ready()) return;
    raw(draw);
    scene.resetCachedMaterial();
  });

  return {
    ready: program.ready,
    setOn: next => void (on = next),
    setStill(halos) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, nobody.byteLength + halos.byteLength, gl.DYNAMIC_DRAW);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, nobody);
      gl.bufferSubData(gl.ARRAY_BUFFER, nobody.byteLength, halos);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      still = halos.length / HALO_FLOATS;
    },
    setMoving(halos, count) {
      halos.fill(0, count * HALO_FLOATS);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, halos);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    dispose() {
      scene.onAfterDrawPhaseObservable.remove(observer);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vertices);
      gl.deleteProgram(program.program);
    },
  };
}
