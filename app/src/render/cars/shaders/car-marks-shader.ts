// The ground around a car: the dark place under it and the shadow of a moving one on the sunny side;
// and the shine around its lamps after dark (their light on the road: light/lamp-glsl.ts). The ground
// is already painted: a mark multiplies it by how much darker a grey road gets there.
import { FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { CAR_TEXEL, MODEL_TEXEL } from '../car-format';
import { CAR_ROWS_GLSL } from './car-vertex';

/** Longest shadow, m per metre of height: a low sun would throw it across the street. */
const LONGEST_SHADOW = 2.2;
/** The mark is drawn this much nearer than it lies, so that an uneven road does not cut it, m. */
const PULL_M = 0.035;

/** Instance: the row of the car (`uFirst` on). */
export const MARK_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${CAR_ROWS_GLSL}
${FRAME_GLSL}
out highp vec3 vPlace;
out highp vec2 vAt;
out highp vec4 vSize;  // half width, half length, height, strength of the shadow
out highp vec3 vCabin; // front, rear, belt of the cabin
out highp vec2 vSun;   // metres of shadow per metre of height, in car axes
void main() {
  int row = uFirst + gl_InstanceID;
  vec4 X = rowTexel(row, ${CAR_TEXEL.xAxis});
  vec4 Y = rowTexel(row, ${CAR_TEXEL.yAxis});
  vec4 Z = rowTexel(row, ${CAR_TEXEL.zAxis});
  int model = int(rowTexel(row, ${CAR_TEXEL.who}).z);
  vec4 low = rowTexel(model, ${MODEL_TEXEL.cabinMin});
  vec4 high = rowTexel(model, ${MODEL_TEXEL.cabinMax});
  vec4 sizes = rowTexel(model, ${MODEL_TEXEL.sizes});
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 size = vec2(rowTexel(model, ${MODEL_TEXEL.frontWheel}).w, sizes.w);
  float down = max(uSun.y, length(uSun.xz) / ${LONGEST_SHADOW.toFixed(2)});
  vec2 sun = -uSun.xz / max(down, 1e-3);
  vSun = vec2(dot(sun, normalize(X.xz)), dot(sun, normalize(Z.xz)));
  // Stretched only towards the shadow.
  vec2 reach = vSun * sizes.z;
  vec2 at = corner * (size + 0.7) + step(0.0, corner * reach) * reach * step(0.01, rowTexel(row, ${CAR_TEXEL.lean}).w);
  vec3 v = X.xyz * at.x + Z.xyz * at.y + vec3(X.w, Y.w, Z.w);
  v += vec3(0.0, 0.02, 0.0);
  gl_Position = uViewProjection * vec4(v, 1.0);
  float r = length(v);
  vec4 nearer = uViewProjection * vec4(v * (1.0 - min((${PULL_M.toFixed(2)} + 0.008 * r) / r, 0.5)), 1.0);
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  vPlace = v;
  vAt = at;
  vSize = vec4(size, sizes.z, rowTexel(row, ${CAR_TEXEL.lean}).w);
  vCabin = vec3(low.z, high.z, low.y);
}`;

export const MARK_FRAGMENT = `#version 300 es
precision highp float;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
${SKY_GLSL}
${LIGHT_GLSL}
in highp vec3 vPlace;
in highp vec2 vAt;
in highp vec4 vSize;
in highp vec3 vCabin;
in highp vec2 vSun;
out vec4 colour;
float box(vec2 p, vec2 size, float corner) {
  vec2 q = abs(p) - size + corner;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
}
/** Shadow of an upright box between two heights: its outline dragged along the sun. */
float dragged(vec2 p, vec2 middle, vec2 size, float from, float to) {
  vec2 way = vSun * (to - from);
  vec2 q = p - middle - vSun * from;
  float t = clamp(dot(q, way) / max(dot(way, way), 1e-4), 0.0, 1.0);
  float soft = 0.05 + 0.09 * mix(from, to, t);
  return 1.0 - smoothstep(-soft, soft, box(q - way * t, size, 0.28));
}
void main() {
  const vec3 ROAD = vec3(0.15);
  vec3 up = vec3(0.0, 1.0, 0.0);
  Site s = siteAt(vPlace + uEye.xyz, up);
  vec3 ambient = ambientLight(up) * s.open + uBounce.rgb * (1.0 - s.open);
  vec3 sun = uSunLight.rgb * uSun.y * sunShare(vPlace, up, s);
  vec3 lamps = lampLight(vPlace + uEye.xyz, up);
  vec3 before = ROAD * (ambient + sun + lamps);
  float gap = box(vAt, vSize.xy, 0.4);
  // Close to the ground the car hides most of the sky, a little of it beside the car too.
  float under = 0.86 * (1.0 - smoothstep(-0.55, 0.12, gap)) + 0.14 * (1.0 - smoothstep(0.0, 0.6, gap));
  float shadow = under;
  if (vSize.w > 0.0) {
    vec2 cabin = vec2(vSize.x * 0.8, (vCabin.y - vCabin.x) * 0.4);
    float body = dragged(vAt, vec2(0.0), vSize.xy, 0.15, vCabin.z);
    float top = dragged(vAt, vec2(0.0, (vCabin.x + vCabin.y) * 0.5), cabin, vCabin.z, vSize.z);
    shadow = max(under, max(body, top) * vSize.w);
  }
  vec3 after = ROAD * ((ambient + lamps) * (1.0 - under) + sun * (1.0 - shadow));
  before = display(throughAir(before, vPlace));
  after = display(throughAir(after, vPlace));
  float keep = min(after.g / max(before.g, 1e-3), 1.0);
  // Of the hue of the shade only a part: whatever stands on the ground here is not grey road.
  colour = vec4(max(after - before * keep, 0.0) * 0.4, keep);
}`;

/** Instance: car; every four corners one lamp: right and left in front, right and left behind. */
export const GLOW_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${CAR_ROWS_GLSL}
${FRAME_GLSL}
out highp vec2 vAt;
out vec3 vShine;
void main() {
  int row = uFirst + gl_InstanceID;
  vec4 X = rowTexel(row, ${CAR_TEXEL.xAxis});
  vec4 Y = rowTexel(row, ${CAR_TEXEL.yAxis});
  vec4 Z = rowTexel(row, ${CAR_TEXEL.zAxis});
  vec4 who = rowTexel(row, ${CAR_TEXEL.who});
  vec4 look = rowTexel(row, ${CAR_TEXEL.look});
  int lamp = gl_VertexID / 6;
  int k = gl_VertexID % 6;
  vec2 corner = vec2(k == 1 || k == 2 || k == 4 ? 1.0 : -1.0, k == 2 || k == 4 || k == 5 ? 1.0 : -1.0);
  bool rear = lamp > 1;
  vec4 at = rowTexel(int(who.z), rear ? ${MODEL_TEXEL.rearLamp} : ${MODEL_TEXEL.frontLamp});
  if ((lamp & 1) == 1) at.x = -at.x;
  vec3 v = X.xyz * at.x + Y.xyz * at.y + Z.xyz * at.z + vec3(X.w, Y.w, Z.w);
  float r = length(v);
  vec3 towards = -v / r;
  float facing = dot(towards, normalize(Z.xyz)) * (rear ? 1.0 : -1.0);
  float night = smoothstep(0.05, 0.28, uSun.w);
  float brake = floor(mod(look.w, 32.0) * 0.5) / 15.0;
  vShine = rear
    ? vec3(1.0, 0.05, 0.02) * (0.22 * who.y * night + 0.75 * brake * (0.25 + night))
    : vec3(1.0, 0.88, 0.7) * who.y * night * (0.4 + 1.3 * pow(max(facing, 0.0), 6.0));
  vShine *= smoothstep(0.05, 0.4, facing) * exp(-r * 0.004);
  float size = (rear ? 0.36 : 0.6) + r * (rear ? 0.004 : 0.009);
  vAt = corner;
  // In front of the lens, so that the car does not cut its own shine in half.
  vec3 place = v + towards * min(0.35, r * 0.5) + (uRight.xyz * corner.x + uUp.xyz * corner.y) * size;
  gl_Position = max(vShine.r, vShine.g) > 0.003 ? uViewProjection * vec4(place, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const GLOW_FRAGMENT = `#version 300 es
precision highp float;
in highp vec2 vAt;
in vec3 vShine;
out vec4 colour;
void main() {
  float r = min(length(vAt), 1.0);
  float shine = (0.75 * exp(-r * r * 26.0) + 0.25 * exp(-r * 4.5)) * (1.0 - r) * (1.0 - r);
  colour = vec4(vShine * shine, 0.0);
}`;
