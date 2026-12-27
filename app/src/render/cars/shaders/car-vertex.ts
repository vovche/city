// Places a vertex of a car: wheels roll and steer, blows press the sheet in, the body leans on its
// springs. DEPTH_ONLY leaves it at that, for the sun map.
import { BRAKE_STEPS, SIGNAL_UNIT } from '../../../traffic/car-instances';
import {
  RAIL_RISE,
  RAIL_REACH,
  COLUMN_TILT_RAD,
  WHEEL_TURN_LIMIT,
  STEER_RATIO,
} from '../../../traffic/car-cabin';
import { DIAL_LIMIT_KMH, GEAR_IDLE_MPS } from '../../../drive/engine-speed';
import { DIAL_START, DIAL_TRAVEL, TICK_M, STRIP_LIMIT_KMH } from '../cabin-instruments';
import { PART_CLASS } from '../../../traffic/car-parts';
import { FRAME_GLSL } from '../../light/frame-block';
import { SKY_GLSL } from '../../light/light-glsl';
import {
  CAR_ATTRIBUTE,
  CAR_TEXEL,
  COLUMN_RANGE_M,
  MODEL_TEXEL,
  MAX_CAR_MODELS,
  PLACE_STEPS,
  DRIVER_SEAT,
  PLAIN_TINT,
  PICTURE_ROW,
  PICTURE_TEXEL,
  WHEEL_SHIFT,
  PLATE_COUNT,
  WHEEL_CODE,
} from '../car-format';
import { LIFT_SCALE_M } from '../car-wipers';
import { CAR_PHASE_GLSL, SPINDLE_M } from '../../wiper-motion';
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
#if !defined(LEAN) && !defined(SEE_THROUGH) && !defined(DEPTH_ONLY)
${CAR_PHASE_GLSL}
// Rotate along the local pane, then follow its crown. No scene nodes or per-frame CPU uploads.
void wipe(inout vec3 p, inout vec3 n, int model, float seed) {
  int slot = model + ${MAX_CAR_MODELS};
  vec4 glass = rowTexel(slot, 0), shape = rowTexel(slot, 1);
  vec2 up = glass.zw, outwards = vec2(up.y, -up.x);
  float phase = bladePhase(uEye.w,seed);
  float angle = -bladeSweep(shape.w, uHalo.w) * 0.5 * (1.0 - cos(phase));
  vec2 pivot = vec2((aUv.x - 0.5) * 4.0, ${SPINDLE_M});
  vec2 q = pivot + turned(vec2(p.x, dot(p.yz - glass.xy, up)) - pivot, angle);
  vec2 cell = clamp(vec2(abs(q.x), q.y) / shape.xy, 0.0, 1.0) * vec2(3.0, 5.0);
  ivec2 at = min(ivec2(cell), ivec2(2, 4));
  vec4 depths = mix(rowTexel(slot, 2 + at.y), rowTexel(slot, 3 + at.y), cell.y - float(at.y));
  float d = mix(depths[at.x], depths[at.x+1], cell.x - float(at.x)) + q.x * shape.z;
  p = vec3(q.x, glass.xy + q.y * up + (d + ${LIFT_SCALE_M} * aUv.y) * outwards);
  vec2 along = turned(vec2(n.x, dot(n.yz, up)), angle);
  n = vec3(along.x, along.y * up + dot(n.yz, outwards) * outwards);
}
#endif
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
#if !defined(LEAN) && !defined(SEE_THROUGH) && !defined(DEPTH_ONLY)
  if (part == ${PART_CLASS.wiper}) {
    part = ${PART_CLASS.trim};
    if (uHalo.w > 0.0 && mod(who.y, 2.0) > 0.5) wipe(p, n, model, who.x);
  }
#endif
#if !defined(SEE_THROUGH) && !defined(DEPTH_ONLY)
  if ((code & ${DRIVER_SEAT}) != 0 && who.w == 0.0) {
    p.yz += vec2(${RAIL_RISE}, -${RAIL_REACH}) * rowTexel(row,${CAR_TEXEL.door}).w;
  }
  if (part == ${PART_CLASS.panel} && (code & ${PLAIN_TINT}) != 0) {
    // When the door is shut the hinge slots hold signed km/h and load or revs.
    vec2 dials = who.w == 0.0 ? rowTexel(row,${CAR_TEXEL.door}).xy : vec2(0.0);
    float band = aUv.x * 4.0;
    if (band < 2.0) {
      vec2 pivot = vec2(fract(band)*2.0-1.0, aUv.y*2.0);
      float t = band < 1.0 ? dials.y : abs(dials.x) / ${DIAL_LIMIT_KMH}.0;
      p.xy = pivot + turned(p.xy-pivot, ${DIAL_START} + ${DIAL_TRAVEL}*clamp(t,0.0,1.0));
    } else if (band < 3.0) {
      p.x += min(1.0,abs(dials.x)/${STRIP_LIMIT_KMH}.0)*${172 * TICK_M};
    } else if (abs(dials.x) > ${GEAR_IDLE_MPS * 3.6}) {
      p.x += sign(dials.x)*${12 * TICK_M};
    }
  }
  if (part == ${PART_CLASS.column}) {
    // The pivot needs only two coordinates: the rim turns in its own inclined plane.
    vec2 up = vec2(${Math.cos(COLUMN_TILT_RAD).toFixed(7)}, -${Math.sin(COLUMN_TILT_RAD).toFixed(7)});
    vec2 axis = vec2(-up.y, up.x);
    vec2 pivot = vec2((aUv.x-0.5)*4.0, aUv.y*${COLUMN_RANGE_M}.0);
    float turn = -clamp(look.z * ${STEER_RATIO}, -${WHEEL_TURN_LIMIT}, ${WHEEL_TURN_LIMIT});
    vec2 q = pivot + turned(vec2(p.x, dot(p.yz, up))-pivot, turn);
    vec2 dir = turned(vec2(n.x, dot(n.yz, up)), turn);
    p = vec3(q.x, q.y * up + dot(p.yz, axis) * axis);
    n = vec3(dir.x, dir.y * up + dot(n.yz, axis) * axis);
    part = ${PART_CLASS.interior};
  }
#endif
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
    int flats = int(fract(who.z) * 16.0);
    if ((flats & (1 << (wheel - 1))) != 0) {
      // The hub drops. Rubber flattens against the road and bulges at
      // the contact patch even as the tyre rotates and the wheel turns.
      p.y = max(0.002, p.y - centre.y * 0.18);
      if (part == ${PART_CLASS.tyre}) p.x += spoke.x * 0.26 * (1.0-smoothstep(0.0,0.12,p.y));
    }
  } else {
    if (dent.z > 0.0 && part < ${PART_CLASS.interior}) {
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
      float hand = vDoor.z < 0.0 ? 1.0 : -1.0;
      vec2 hinge = vec2(hand * (side - 0.03), vDoor.x);
      p.xz = hinge + turned(p.xz - hinge, hand * who.w);
      n.xz = turned(n.xz, hand * who.w);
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
    vec4 all = rowTexel(${PICTURE_ROW}, ${PICTURE_TEXEL.plates});
    vPicture.xyz = vec3(all.xy + (cell + clamp(aUv, 0.01, 0.99)) / vec2(${PLATE_COLUMNS}.0, ${PLATE_ROWS}.0) * all.zw, rowTexel(${PICTURE_ROW}, ${PICTURE_TEXEL.layers}).x);
  } else if (part == ${PART_CLASS.panel} && plain) {
    vPicture.z = -1.0;
  } else if (part == ${PART_CLASS.panel} || part == ${PART_CLASS.cloth}) {
    if (part == ${PART_CLASS.cloth}) vPlace.w = ${PART_CLASS.interior}.0;
    vec4 panels = rowTexel(${PICTURE_ROW}, ${PICTURE_TEXEL.panels});
    vPicture.xyz = vec3(panels.xy + aUv*panels.zw, rowTexel(${PICTURE_ROW}, ${PICTURE_TEXEL.layers}).y);
  } else if (plain) {
    // Coloured fittings have no atlas. The lenses have their own centre and radius.
    if(aUv.x > 0.0) vPicture.z = -2.0;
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
