// The materials of a car in the light of the town: lacquer with a clear coat, glass, chrome, rubber,
// steel and lamps, told apart by the part class; dust by the seed of the car, scratches by its
// damage. Define SEE_THROUGH: only the windows of models with an inside, blended over it.
import { ATLAS_SURFACE, PART_CLASS } from '../../../traffic/car-parts';
import { FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../../light/light-glsl';
import { WHEEL_FINISH_GLSL } from './car-wheel-finish';
import { CAR_LAMPS_GLSL, RUNNING_LIGHT } from './car-lamps';
import { CAR_WEATHER_GLSL } from './car-weather';
import { CAR_GLASS_GLSL } from './car-glass';
import { carMirrorGlsl } from './car-mirror';
import { carVaryings } from './car-vertex';

/** Parts of a car nearer than this along the light do not shade each other, m. */
const SELF_SHADOW_M = 0.22;

const { glass, plain, paint } = ATLAS_SURFACE;
const between = (a: number, b: number, share: number): string => (a + (b - a) * share).toFixed(4);
const isPart = (part: keyof typeof PART_CLASS): string => `part == ${PART_CLASS[part]}`;

/** `metresOfRed`: metres of height in the full red channel of the height map. */
export const carFragment = (metresOfRed: number): string => `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DArray;
${FRAME_GLSL}
${LIGHT_SAMPLERS_GLSL}
uniform highp sampler2DArray uCarPictures;
${SKY_GLSL}
${LIGHT_GLSL}
${NOISE_GLSL}
${carMirrorGlsl(metresOfRed)}
${CAR_GLASS_GLSL}
${carVaryings('in')}
out vec4 colour;
// Rougher surfaces mirror only the mean light around them.
#ifdef LEAN
#define ROUGH_LIMIT 0.3
#else
#define ROUGH_LIMIT 0.52
#endif
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
/** The mirrored sun of a surface with squared width a. */
float glint(vec3 N, vec3 V, float a) {
  vec3 H = normalize(uSun.xyz + V);
  float nh = max(dot(N, H), 0.0);
  float lh = max(dot(uSun.xyz, H), 0.0);
  float d = nh * nh * (a - 1.0) + 1.0;
  return a / (d * d * 4.0 * max(lh * lh, 0.1));
}
void main() {
  int part = int(vPlace.w + 0.5);
  bool wheel = part >= ${PART_CLASS.tyre} && part <= ${PART_CLASS.disc};
#ifdef FADE
  // Two levels share the pixels of the change between them.
  float turn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (vNormal.w > 0.0 ? turn >= vNormal.w : turn < 1.0 + vNormal.w) discard;
  bool lining = !gl_FrontFacing;
  if (vDoorway.w != 0.0) {
    // Cut one leaf out of the shell. Its opening shows the other side of the cabin.
    float up = clamp((vLocal.y - vDoorway.x) / (vDoorway.y - vDoorway.x), 0.0, 1.0);
    bool nose = vDoor.w <= -2.0;
    float rake = nose ? -2.0-vDoor.w : (vDoor.w <= -1.0 ? -1.0-vDoor.w : vDoor.w);
    float post = vDoor.x + rake * up;
    // The outer panel alone: floor and wheel arch stay. The glass leans in towards the roof.
    bool rear = vDoor.z < 0.0;
    float sill = abs(vDoor.z);
    float edge = vDoor.y;
    if (rear) {
      // The trailing lower seam follows the arch. The quarter window stays fixed.
      edge -= 0.30 * clamp(1.0 - (vLocal.y - sill) / 0.47, 0.0, 1.0) + up * 0.16;
    }
    bool door = (rear ? vLocal.x : -vLocal.x) > mix(0.74, 0.45, up) * vDoorway.z
      && vLocal.z > post && vLocal.z < edge && vLocal.y > sill && vLocal.y < vDoorway.y + 0.02;
    if (nose) {
      // Follow the curved windscreen all the way from the nose to the header.
      float screen = clamp((vLocal.y - 0.80) / 0.62, 0.0, 1.0);
      float arch = 0.11 * (1.0 - smoothstep(0.4, 0.59, vLocal.y));
      door = vLocal.z < -0.98 - arch + rake * screen && vLocal.x > -vDoor.y && vLocal.x < -vDoor.x
        && vLocal.y > vDoor.z && vLocal.y < 1.43;
    }
    // Rotating tyres can cross the sill in the original car coordinates.
    if ((door && !wheel) != (vDoorway.w > 0.0)) discard;
  }
#endif
  vec3 v = vPlace.xyz;
  vec3 V = -normalize(v);
  vec3 N = normalize(vNormal.xyz);
  vec3 P = v + uEye.xyz;
  float range = length(v);
  float seed = floor(vTint.w + 0.5);
  float open = vPicture.w;
  vec4 texel = vPicture.z < 0.0
    ? vec4(1.0, 1.0, 1.0, ${isPart('body')} ? ${paint.toFixed(2)} : ${plain.toFixed(2)})
    : texture(uCarPictures, vPicture.xyz);
  bool lamp = ${isPart('frontLamp')} || ${isPart('rearLamp')};
  float sheet = ${isPart('body')} || lamp ? smoothstep(${between(plain, paint, 0.3)}, ${between(plain, paint, 0.7)}, texel.a) : 0.0;
  bool pane = ${isPart('glass')} || ${isPart('body')} && texel.a < ${between(glass, plain, 0.5)};
  bool clearsAtlas = vLocal.w >= 2.0;
#ifdef SEE_THROUGH
  if (clearsAtlas && !pane) discard;
#else
  if (clearsAtlas && pane) discard;
#endif
  bool painted = sheet > 0.5;
#ifdef FADE
  if (vDoorway.w > 0.0 && pane && vDoor.w > -2.0) discard;
  if (lining) {
    vec3 d = normalize(vWay);
    vec3 inside = vec3(0.045) * (vAmbient + uSunLight.rgb * 0.12);
    if (vDoorway.w == 0.0) {
      // Only a rider sees the inner metal of the closed shell. Keep normal driving
      // back-face culled and leave the glazing to the transparent pass.
      if (pane || wheel || lamp) discard;
      float roof = smoothstep(vBoxMax.y - 0.13, vBoxMax.y + 0.02, vLocal.y);
      float cloth = 0.12 + 0.6 * smoothstep(0.25, vBoxMin.y, vLocal.y) + roof * 1.5;
      inside *= cloth;
    } else if (vDoorway.w < 0.0) {
      // Seats and dashboard as the windows show them, seen from the doorway.
      float wall = vDoor.z < 0.0 ? vDoorway.z : -vDoorway.z;
      vec3 way = vLocal.xyz + d * ((wall - vLocal.x) / (d.x == 0.0 ? 1e-4 : d.x));
      vec3 cabin = (vAmbient * 0.6 + ambientLight(vec3(0.0, 1.0, 0.0)) * 0.4) * 1.3;
      inside = carInside(way, d, vBoxMin.xyz, vBoxMax.xyz, floor(vBoxMin.w + 0.5), 0.0, seed, cabin, cabin * 0.6);
    }
    colour = vec4(display(throughAir(inside, v)), 1.0);
    return;
  }
#endif

  // Creased sheet: the faces the blow has made, not the smooth normal of the new car.
  float hurt = wheel ? 0.0 : vDent.z * (0.2 + 0.95 * vDent.x);
  if (hurt > 0.02) {
    vec3 face = normalize(cross(dFdx(v), dFdy(v)));
    if (dot(face, N) < 0.0) face = -face;
    N = normalize(mix(N, face, 0.85 * smoothstep(0.02, 0.4, vDent.x * vDent.z)));
  }

  vec3 albedo = texel.rgb * vTint.rgb;
  float rough = 0.6;
  vec3 f0 = vec3(0.04);
  float coat = 0.0;
  vec3 glow = vec3(0.0);
  float night = ${RUNNING_LIGHT};

  if (painted) {
    albedo = texel.rgb * vTint.rgb * vPaint.rgb;
    coat = 1.0;
    // A coloured base under the clear coat. The sides read deeper than the
    // shoulders, which catch the sky. Preserve the value of white and silver.
    float graze = 1.0 - clamp(dot(N,V),0.0,1.0);
    float chroma = max(albedo.r,max(albedo.g,albedo.b)) - min(albedo.r,min(albedo.g,albedo.b));
    float pearl = smoothstep(0.06,0.42,chroma);
    // A very shallow crown between rocker and shoulder keeps the horizon
    // reflection moving across large, almost planar door panels.
    float belt = max(vBoxMin.y, 0.65);
    float panel = smoothstep(0.23,0.55,vLocal.y)*(1.0-smoothstep(belt-0.09,belt+0.07,vLocal.y));
    // Tighter roll at the shoulder creates a narrow sky highlight above the door scallop.
    float fold = smoothstep(belt-0.18,belt-0.07,vLocal.y)*(1.0-smoothstep(belt-0.07,belt+0.02,vLocal.y));
    float roll = 0.31 * panel * (vLocal.y/belt-0.66) + 0.09 * fold;
    N = normalize(N + vec3(0.0,roll * (1.0-abs(N.y)),0.0));
    float shoulder = smoothstep(-0.15,0.55,N.y);
    albedo *= mix(0.69,0.98,shoulder) * mix(1.0,0.60+0.21*shoulder,pearl) * (1.0-0.42*graze*graze);
    float metal = max(vPaint.a,0.48*pearl);
    f0 = mix(vec3(0.018), albedo * 0.54 + 0.02, metal);
    albedo *= 1.0 - 0.38 * metal;
    rough = mix(0.39,0.32,metal);
  } else if (pane) {
    coat = 1.8;
  } else if (wheel) {
    ${WHEEL_FINISH_GLSL}
  } else if (${isPart('chrome')}) {
    f0 = mix(vec3(0.58), clamp(albedo * 1.4, 0.0, 0.7), 0.6);
    albedo *= 0.12;
    rough = 0.16;
  } else if (${isPart('gloss')}) {
    coat = 1.0;
  } else if (${isPart('plate')}) {
    rough = 0.45;
  } else if (${isPart('trim')} || ${isPart('body')}) {
    rough = 0.62;
  } else if (${isPart('interior')}) {
    rough = 0.8;
  }

  Site s = siteAt(P, N);
  vec3 ambient = vAmbient * s.open + uBounce.rgb * (1.0 - s.open);
  // Low sheet and everything that looks down sees the dark road under the car.
  float low = 1.0 - smoothstep(0.1, 0.75, vLocal.y);
  float shade = mix(0.35, 1.0, open) * (1.0 - low * (0.35 + 0.45 * max(-N.y, 0.0)));

  if (lamp && !painted) {
    ${CAR_LAMPS_GLSL}
  }

  ${CAR_WEATHER_GLSL}

  if (hurt > 0.02 && !pane) {
    // The paint loses its hue in a soft patch, then thin scratches run along the car: a red car
    // must look scraped, never bloody, so no island of paint has a hard edge.
    vec3 q = vLocal.xyz + 0.63 * vLocal.yzx - 0.41 * vLocal.zxy;
    float patchy = 0.65 * noise3(q * 3.7 - vDent.w) + 0.35 * noise3(q * 9.1);
    float grey = 0.1 + 0.4 * dot(albedo, vec3(0.3, 0.59, 0.11));
    float scuff = smoothstep(0.15, 0.6, hurt * (0.75 + 0.5 * patchy));
    albedo = mix(albedo, grey * vec3(0.97, 1.0, 1.04), scuff * 0.85);
    float line = max(noise3(vec3(vLocal.z * 5.0, (vLocal.y + 0.8 * vLocal.x) * 120.0, vDent.w)),
      noise3(vec3(vLocal.z * 8.0, (vLocal.y - 0.5 * vLocal.x) * 190.0, vDent.w + 9.0)));
    float scratch = smoothstep(0.7, 0.95, line * 0.8 + patchy * 0.25 + (hurt - 0.6) * 0.25) * smoothstep(0.12, 0.35, hurt)
      * (1.0 - smoothstep(0.25, 0.7, fwidth(vLocal.y + 0.8 * vLocal.x) * 120.0));
    albedo = mix(albedo, vec3(0.33, 0.35, 0.37), scratch * 0.5);
    f0 = mix(f0, vec3(0.05), scuff);
    coat *= 1.0 - 0.8 * clamp(hurt, 0.0, 1.0);
    glow *= 1.0 - smoothstep(0.45, 0.8, hurt);
  }

  float facing = max(dot(N, V), 0.0);
  float lit = max(dot(N, uSun.xyz), 0.0);
  // The map holds a coarser model: ask a little nearer to the sun, or the car shades itself.
  float share = lit > 0.0 || pane ? sunShare(v + uSun.xyz * ${SELF_SHADOW_M.toFixed(2)}, N, s) : 0.0;
  vec3 sun = uSunLight.rgb * share;
  vec3 ways = reflect(-V, N);
  vec3 light;
  // The paint and its clear coat share a single environment lookup.
  vec3 finish = vec3(0.0);
  if (coat > 0.0) finish = carMirror(ways, P, s, painted ? 0.055 : 0.025);
  if (pane) {
    float worn = 0.0;
    if (hurt > 0.05) {
      // Cracks: thin borders between the cells of a warped noise, denser near the blow.
      vec3 q = vLocal.xyz * 7.0 + 2.2 * noise3(vLocal.xyz * 5.0 + vDent.w);
      worn = 1.0 - smoothstep(0.0, 0.035, abs(noise3(q) - 0.5));
      worn = max(worn, 1.0 - smoothstep(0.0, 0.03, abs(noise3(q * 1.9 + 7.0) - 0.5)));
      worn *= smoothstep(0.3, 0.55, hurt);
    }
#ifdef SEE_THROUGH
    light = vec3(0.0);
#else
    vec3 inside = vec3(0.012) * ambient;
#ifndef LEAN
    if (range < 60.0) {
      vec3 d = normalize(vWay);
      vec3 cabin = (vAmbient * 0.5 + ambientLight(vec3(0.0, 1.0, 0.0)) * 0.35) * s.open + uSunLight.rgb * share * 0.05;
      // Seats, roof lining and people take the blue out of the light of the sky.
      cabin = mix(cabin, vec3(dot(cabin, vec3(0.3, 0.59, 0.11))) * vec3(1.05, 1.0, 0.93), 0.75) * 1.25;
      inside = carInside(vLocal.xyz, d, vBoxMin.xyz, vBoxMax.xyz, floor(vBoxMin.w + 0.5), mod(vLocal.w, 2.0), seed, cabin,
        carMirror(-V, P, s, 0.2));
    }
#endif
    light = inside * mix(vec3(0.56, 0.67, 0.65), vec3(0.39,0.43,0.45), step(0.8, fract(seed * 0.27)));
#endif
    // A graduated sun strip at the top of the windscreen, fine heater wires in rear glass.
    float paneY = (vLocal.y - vBoxMin.y) / max(vBoxMax.y - vBoxMin.y, 0.01);
    vec3 paneNormal = cross(dFdx(vLocal.xyz), dFdy(vLocal.xyz));
    float forward = smoothstep(0.25, 0.72, abs(paneNormal.z) / max(length(paneNormal), 1e-10));
    if (vLocal.z < 0.0)
      light *= mix(vec3(1.0), vec3(0.42, 0.63, 0.71), forward * smoothstep(0.72, 0.98, paneY));
    else {
      float line = abs(fract(vLocal.y * 22.0) - 0.5);
      float wire = (1.0 - smoothstep(0.01, 0.075, line)) * (1.0 - smoothstep(0.003,0.017,fwidth(vLocal.y)));
      light *= 1.0 - wire * forward * 0.43;
    }
    light = mix(light, vec3(0.5) * (ambient + sun * 0.3), worn * 0.7);
  } else {
    light = albedo * (ambient * shade + sun * lit + lampLight(P, N));
    // Only what is smooth enough to show a picture pays for one.
    vec3 around = vAmbient;
    if (painted) around = mix(finish, vAmbient, smoothstep(0.1,0.69,rough));
    else if (rough < ROUGH_LIMIT) around = mix(carMirror(ways, P, s, rough), vAmbient, rough * rough);
    float a = rough * rough;
    light += around * mirrorShare(f0, rough, facing) * shade + f0 * 0.6 * glint(N, V, a * a) * sun * lit;
  }
  float alpha = 1.0;
  if (coat > 0.0) {
    // Clear lacquer, or both faces of a window.
    vec3 bent = dFdx(N) * dFdx(N) + dFdy(N) * dFdy(N);
    float wide = 0.0004 + 0.12 * min(bent.x + bent.y + bent.z, 0.5);
    float base = painted ? 0.081 + 0.037 * uHalo.w : (pane ? 0.106 : 0.045);
    float bright = (base + (1.0 - base) * pow(1.0 - facing, 5.0)) * min(coat, 1.0 + 0.6 * facing);
    bright = min(bright, 0.96);
    light *= 1.0 - bright;
    alpha = bright + 0.12;
    if (pane) finish *= vec3(0.8,0.91,0.97);
    light += finish * bright * mix(0.5, 1.0, open) + sun * min(0.04 * glint(N, V, wide), 7.0) * min(coat, 1.0);
  }
  if (part == ${PART_CLASS.panel} && mod(vLocal.w,2.0) > 0.5) light += albedo * (vPicture.z < 0.0 ? 1.65 : 0.65);
  light += glow;
  light = throughAir(light, v);
#ifdef SEE_THROUGH
  colour = vec4(display(light), alpha);
#else
  colour = vec4(display(light), 1.0);
#endif
}`;

export const CAR_DEPTH_FRAGMENT = `#version 300 es
precision highp float;
void main() {}`;
