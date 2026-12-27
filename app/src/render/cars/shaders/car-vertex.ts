// Places a vertex of a car: wheels roll and steer, blows press the sheet in, the body leans on its
// springs. DEPTH_ONLY leaves it at that, for the sun map.
import { BRAKE_STEPS, SIGNAL_UNIT } from '../../../traffic/car-instances';
import { PART_CLASS } from '../../../traffic/car-parts';
import { FRAME_GLSL } from '../../light/frame-block';
import { SKY_GLSL } from '../../light/light-glsl';
import {
  CAR_ATTRIBUTE,
  CAR_TEXEL,
  MODEL_TEXEL,
  PLACE_STEPS,
  PLAIN_TINT,
  WHEEL_SHIFT,
  PLATE_COUNT,
  WHEEL_CODE,
} from '../car-format';
import { PLATE_COLUMNS, PLATE_ROWS } from '../car-plates';

/** Reads the rows of the cars; `carRow()` is the row of the sub-draw. */
export const CAR_ROWS_GLSL = `
uniform highp sampler2D uCars;
uniform int uFirst;
vec4 rowTexel(int row, int k) { return texelFetch(uCars, ivec2(k, row), 0); }
`;

export const MULTI_DRAW_GLSL = `
#ifdef MULTI_DRAW
#define CAR_DRAW gl_DrawID
#else
uniform int uDraw;
#define CAR_DRAW uDraw
#endif
`;

/** No \`flat\` here: every corner of a triangle carries the same value where it matters. */
export const carVaryings = (way: 'in' | 'out'): string => `
${way} highp vec4 vPlace;   // from the eye, m; part class
${way} highp vec4 vNormal;  // cross-fade share in w
${way} highp vec4 vPicture; // texture coordinates, layer (-1: none), how open the place is
${way} highp vec4 vTint;    // linear; seed of the car
${way} highp vec4 vPaint;   // linear; share of metal flakes
${way} highp vec4 vLamps;   // on, brake, left and right indicator
${way} highp vec4 vLocal;   // point in car axes, m; somebody drives
${way} highp vec4 vDent;    // nearness of the blow, crease, damage, seed of the creases
${way} highp vec3 vWay;     // from the eye in car axes
${way} highp vec4 vBoxMin;  // cabin, rows of seats; for lamps: middle of the lens, half width
${way} highp vec4 vBoxMax;  // cabin, half length of the car; for lamps: half height
${way} vec3 vAmbient;
#ifdef FADE
${way} highp vec4 vDoor;    // hinge, rear edge, sill, rake
${way} highp vec4 vDoorway; // belt, roof, side of the car, which half this is (CAR_TEXEL.who)
#endif
`;

const wheelCentre = `
vec3 wheelCentre(int wheel, int model) {
  vec4 at = rowTexel(model, wheel < ${WHEEL_CODE.rearRight} ? ${MODEL_TEXEL.frontWheel} : ${MODEL_TEXEL.rearWheel});
  return vec3(wheel == ${WHEEL_CODE.frontRight} || wheel == ${WHEEL_CODE.rearRight} ? at.x : -at.x, at.yz);
}`;

export const CAR_VERTEX = `#version 300 es
#ifdef MULTI_DRAW
#extension GL_ANGLE_multi_draw : require
#endif
precision highp float;
precision highp int;
layout(location = ${CAR_ATTRIBUTE.place}) in vec4 aPlace;
layout(location = ${CAR_ATTRIBUTE.normal}) in vec2 aNormal;
layout(location = ${CAR_ATTRIBUTE.uv}) in vec2 aUv;
layout(location = ${CAR_ATTRIBUTE.tint}) in vec4 aTint;
${MULTI_DRAW_GLSL}
${CAR_ROWS_GLSL}
${FRAME_GLSL}
uniform vec4 uPlates;      // place and size of the plates in their layer
uniform float uPlateLayer;
#ifndef DEPTH_ONLY
${SKY_GLSL}
${carVaryings('out')}
#endif
${wheelCentre}
float crease(vec3 p, float seed) {
  return sin(p.x * 9.0 + seed) * sin(p.y * 13.0 + seed * 1.7) * sin(p.z * 8.0 - seed)
    + 0.5 * sin(p.x * 21.0 - seed) * sin(p.y * 17.0) * sin(p.z * 23.0 + seed);
}
vec2 turned(vec2 v, float angle) {
  float s = sin(angle), c = cos(angle);
  return vec2(c * v.x + s * v.y, c * v.y - s * v.x);
}
vec3 linear(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
void main() {
  int row = uFirst + CAR_DRAW;
  vec4 X = rowTexel(row, ${CAR_TEXEL.xAxis});
  vec4 Y = rowTexel(row, ${CAR_TEXEL.yAxis});
  vec4 Z = rowTexel(row, ${CAR_TEXEL.zAxis});
  vec4 look = rowTexel(row, ${CAR_TEXEL.look});
  vec4 dent = rowTexel(row, ${CAR_TEXEL.dent});
  vec4 lean = rowTexel(row, ${CAR_TEXEL.lean});
  vec4 who = rowTexel(row, ${CAR_TEXEL.who});
  int model = int(who.z);
  int code = int(aPlace.w);
  int part = code & 15;
  int wheel = (code & ${PLAIN_TINT - 1}) >> ${WHEEL_SHIFT};
  vec3 p = aPlace.xyz * ${(1 / PLACE_STEPS).toFixed(12)};
  vec3 n = vec3(aNormal.x, 1.0 - abs(aNormal.x) - abs(aNormal.y), aNormal.y);
  if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0);
  n = normalize(n);
  vec4 blow = vec4(0.0, 0.0, dent.zw);
  vec3 still = p;
  if (wheel > 0) {
    vec3 centre = wheelCentre(wheel, model);
    vec3 spoke = p - centre;
    spoke.yz = turned(spoke.yz, look.y);
    n.yz = turned(n.yz, look.y);
    if (wheel < ${WHEEL_CODE.rearRight}) {
      spoke.xz = turned(spoke.xz, look.z);
      n.xz = turned(n.xz, look.z);
    }
    p = centre + spoke;
  } else {
    if (dent.z > 0.0) {
      vec2 away = p.xz - dent.xy;
      blow.x = exp(-dot(away, away) * 1.25) * smoothstep(0.1, 0.4, p.y);
      blow.y = crease(p, dent.w);
      vec3 inward = normalize(vec3(-dent.x, 0.0, -dent.y * 0.6 + 1e-4));
      p += inward * blow.x * dent.z * (0.3 + 0.16 * blow.y);
      p += n * blow.y * dent.z * (0.012 + 0.03 * blow.x);
      still = p;
    }
    // The body leans over its axles; the wheels stay on the road.
    p.y += lean.z + p.x * lean.y + p.z * lean.x;
    p.xz -= (p.y - 0.35) * lean.yx;
  }
#ifdef FADE
  vDoor = rowTexel(row, ${CAR_TEXEL.door});
  float side = rowTexel(model, ${MODEL_TEXEL.frontWheel}).w;
  vDoorway = vec4(rowTexel(model, ${MODEL_TEXEL.cabinMin}).y, rowTexel(model, ${MODEL_TEXEL.cabinMax}).y, side, who.w);
  if (who.w > 0.0) {
    if (vDoor.w <= -2.0) {
      vec2 pivot = vec2(-vDoor.x, -1.12);
      p.xz = pivot + turned(p.xz - pivot, -who.w);
      n.xz = turned(n.xz, -who.w);
    } else if (vDoor.w <= -1.0) {
      vec2 pivot = vec2(-0.55 * side, vDoorway.y);
      p.xy = pivot + turned(p.xy - pivot, who.w);
      n.xy = turned(n.xy, who.w);
    } else {
      vec2 hinge = vec2(0.03 - side, vDoor.x);
      p.xz = hinge + turned(p.xz - hinge, -who.w);
      n.xz = turned(n.xz, -who.w);
    }
  }
#endif
  vec3 v = X.xyz * p.x + Y.xyz * p.y + Z.xyz * p.z + vec3(X.w, Y.w, Z.w);
#ifdef DEPTH_ONLY
  // The model that casts is coarser than the one that is seen: it stays a little inside of it.
  gl_Position = uViewProjection * vec4(v - uSun.xyz * 0.09, 1.0);
#else
  gl_Position = uViewProjection * vec4(v, 1.0);
  vec3 stretch = vec3(dot(X.xyz, X.xyz), dot(Y.xyz, Y.xyz), dot(Z.xyz, Z.xyz));
  vec3 N = normalize(X.xyz * n.x / stretch.x + Y.xyz * n.y / stretch.y + Z.xyz * n.z / stretch.z);
  vPlace = vec4(v, float(part));
  vNormal = vec4(N, lean.w);
  vec4 cabinMax = rowTexel(model, ${MODEL_TEXEL.cabinMax});
  vec4 sizes = rowTexel(model, ${MODEL_TEXEL.sizes});
  // Wheels from the lathe have no place in the picture: all their corners say 0, 0.
  bool plain = (code & ${PLAIN_TINT}) != 0 || (wheel > 0 && aUv == vec2(0.0));
  vPicture = vec4(aUv, plain ? -1.0 : cabinMax.w, aTint.a);
  if (part == ${PART_CLASS.plate}) {
    // Every car carries one of the plates of the game.
    int plate = int(mod(who.x, ${PLATE_COUNT}.0));
    vec2 cell = vec2(plate % ${PLATE_COLUMNS}, plate / ${PLATE_COLUMNS});
    vec4 all = uPlates;
    vPicture.xyz = vec3(all.xy + (cell + clamp(aUv, 0.01, 0.99)) / vec2(${PLATE_COLUMNS}.0, ${PLATE_ROWS}.0) * all.zw, uPlateLayer);
  } else {
    vec4 cell = rowTexel(model, ${MODEL_TEXEL.picture});
    vPicture.xy = cell.xy + aUv * cell.zw;
  }
  // Untextured wheels can use the spare UV pair for a rotating radial pattern.
  if (vPicture.z < 0.0 && wheel > 0) {
    vec3 hub = wheelCentre(wheel, model);
    vPicture.xy = (still.yz - hub.yz) / max(hub.y, 0.01);
  }
  vTint = vec4(linear(aTint.rgb), who.x);
  vPaint = vec4(linear(vec3(mod(look.x, 256.0), mod(floor(look.x / 256.0), 256.0), floor(look.x / 65536.0)) / 255.0), 0.0);
  // Whites, reds and creams are plain enamel; greys and blues of later years carry flakes.
  float most = max(vPaint.r, max(vPaint.g, vPaint.b));
  float least = min(vPaint.r, min(vPaint.g, vPaint.b));
  vPaint.a = most < 0.6 && (most - least < 0.06 || vPaint.b > vPaint.r * 1.6) ? 1.0 : 0.0;
  float signal = floor(look.w / ${SIGNAL_UNIT}.0);
  float rest = look.w - signal * ${SIGNAL_UNIT}.0;
  float brake = floor(rest * 0.5);
  vLamps = vec4(rest - brake * 2.0, brake / ${BRAKE_STEPS}.0, signal == 1.0 ? 1.0 : 0.0, signal == 2.0 ? 1.0 : 0.0);
  vLocal = vec4(still, who.y);
  vDent = blow;
  vWay = vec3(dot(v, X.xyz), dot(v, Y.xyz), dot(v, Z.xyz)) / stretch;
  if (part == ${PART_CLASS.frontLamp} || part == ${PART_CLASS.rearLamp}) {
    bool rear = part == ${PART_CLASS.rearLamp};
    vBoxMin = rowTexel(model, rear ? ${MODEL_TEXEL.rearLamp} : ${MODEL_TEXEL.frontLamp});
    vBoxMin.x *= p.x < 0.0 ? -1.0 : 1.0;
    vBoxMax = vec4(rear ? sizes.y : sizes.x, 0.0, 0.0, sizes.w);
  } else {
    vBoxMin = rowTexel(model, ${MODEL_TEXEL.cabinMin});
    vBoxMax = vec4(cabinMax.xyz, sizes.w);
  }
  vAmbient = ambientLight(N);
#endif
}`;
