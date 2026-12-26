// Rings on the water around a wading person or a car that drives in: a few squares that lie on the
// water, each with one train of waves that runs outwards and dies.
import { seasonNow } from '../../../season/state';
import { FRAME, FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { createCityProgram, type CityContext, type CityLayer } from '../city-layer';

/** Who touches the water. */
export interface Wader {
  x: number;
  /** Level of the water there. */
  level: number;
  z: number;
  /** 1 for a person, more for a car. */
  strength: number;
}

const MOST = 14;
const LIFE_S = 2.6;
/** Half of a square, m, for a person. */
const REACH_M = 2.2;
/** Looks for a wader this often, s; a new ring after this way, m, or this long standing, s. */
const LOOK_S = 0.12;
const STEP_M = 0.55;
const REST_S = 1.4;

const VERTEX = `#version 300 es
precision highp float;
uniform vec4 uRings[${MOST}]; // x, level, z, start s
uniform vec4 uForce[${(MOST + 3) >> 2}];
${FRAME_GLSL}
out highp vec3 vPlace;
out vec4 vRing; // place in the square, age 0..1, force
void main() {
  vec4 ring = uRings[gl_InstanceID];
  float force = uForce[gl_InstanceID >> 2][gl_InstanceID & 3];
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float age = (uEye.w - ring.w) / ${LIFE_S};
  vec3 v = ring.xyz - uEye.xyz + vec3(corner.x, 0.0, corner.y) * ${REACH_M} * sqrt(force);
  v.y += 0.03;
  // The triangles of a river tilt by a few centimetres: only the depth comes nearer, not the picture.
  vec4 nearer = uViewProjection * vec4(v * 0.96, 1.0);
  gl_Position = uViewProjection * vec4(v, 1.0);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  if (age >= 1.0 || force <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vPlace = v;
  vRing = vec4(corner, age, force);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in highp vec3 vPlace;
in vec4 vRing;
out vec4 colour;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${LIGHT_GLSL}
void main() {
  float r = length(vRing.xy);
  float front = 0.12 + 0.86 * vRing.z;
  float train = smoothstep(front - 0.34, front - 0.06, r) * (1.0 - smoothstep(front - 0.05, front, r));
  float wave = sin((r - front) * 46.0) * train * (1.0 - vRing.z);
  vec2 way = vRing.xy / max(r, 1e-3);
  vec3 N = normalize(vec3(-way.x * wave * 0.45, 1.0, -way.y * wave * 0.45));
  vec3 V = -normalize(vPlace);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  float share = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 seen = skyMirror(R, 0.05) * share + uSunLight.rgb * 0.02;
  // A car churns the water white.
  float foam = clamp(vRing.w - 1.5, 0.0, 1.0) * (1.0 - vRing.z) * (1.0 - smoothstep(0.1, 0.55, r)) * 0.22;
  seen = mix(seen, vec3(0.4) * (ambientLight(vec3(0.0, 1.0, 0.0)) + uSunLight.rgb * 0.4), foam);
  colour = vec4(display(throughAir(seen, vPlace)), clamp((wave > 0.0 ? 0.55 : -0.25) * wave + foam, 0.0, 0.8));
}`;

export function createRings(context: CityContext, wader: () => Wader | null): CityLayer {
  const { gl, raw } = context;
  const time = (): number => context.frame.values[FRAME.eye + 3]!;
  const program = createCityProgram(context, { name: 'rings', vertex: VERTEX, fragment: FRAGMENT });
  const rings = new Float32Array(MOST * 4).fill(-1e6);
  const force = new Float32Array(((MOST + 3) >> 2) * 4);
  const empty = raw(() => gl.createVertexArray());
  let next = 0;
  let looked = 0;
  let newest = -Infinity;
  let lastX = Infinity;
  let lastZ = Infinity;

  return {
    ready: program.ready,
    prepare() {
      const now = time();
      if (now - looked < LOOK_S && now >= looked) return;
      looked = now;
      const who = wader();
      if (!who) return;
      const way = Math.hypot(who.x - lastX, who.z - lastZ);
      if (way < STEP_M * who.strength && now - newest < REST_S) return;
      rings.set([who.x, who.level, who.z, now], next * 4);
      force[next] = who.strength;
      next = (next + 1) % MOST;
      newest = now;
      lastX = who.x;
      lastZ = who.z;
    },
    drawLate() {
      if (seasonNow.winter) return;
      if (time() - newest > LIFE_S) return;
      gl.useProgram(program.program);
      gl.uniform4fv(program.uniform('uRings'), rings);
      gl.uniform4fv(program.uniform('uForce'), force);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.bindVertexArray(empty);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, MOST);
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    },
    dispose() {
      gl.deleteVertexArray(empty);
      gl.deleteProgram(program.program);
    },
  };
}
