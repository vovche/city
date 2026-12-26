// The materials of a car in the light of the town: lacquer with a clear coat, glass, chrome, rubber,
// steel and lamps, told apart by the part class; dust by the seed of the car, scratches by its
// damage. Define SEE_THROUGH: only the windows of models with an inside, blended over it.
import { ATLAS_SURFACE, PART_CLASS } from '../../../traffic/car-parts';
import { FRAME_GLSL } from '../../light/frame-block';
import { LIGHT_GLSL, LIGHT_SAMPLERS_GLSL, NOISE_GLSL, SKY_GLSL } from '../../light/light-glsl';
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
#ifdef FADE
  // Two levels share the pixels of the change between them.
  float turn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (vNormal.w > 0.0 ? turn >= vNormal.w : turn < 1.0 + vNormal.w) discard;
  bool lining = false;
  if (vDoorway.w != 0.0) {
    // The driver's door is cut out of the shell; what is left shows its other face through the hole.
    float up = clamp((vLocal.y - vDoorway.x) / (vDoorway.y - vDoorway.x), 0.0, 1.0);
    bool nose = vDoor.w <= -2.0;
    float rake = nose ? -2.0-vDoor.w : (vDoor.w <= -1.0 ? -1.0-vDoor.w : vDoor.w);
    float post = vDoor.x + rake * up;
    // The outer panel alone: floor and wheel arch stay. The glass leans in towards the roof.
    bool door = vLocal.x < -mix(0.74, 0.45, up) * vDoorway.z && vLocal.z > post && vLocal.z < vDoor.y
      && vLocal.y > vDoor.z && vLocal.y < vDoorway.y + 0.02;
    if (nose) {
      // Follow the curved windscreen all the way from the nose to the header.
      float screen = clamp((vLocal.y - 0.80) / 0.62, 0.0, 1.0);
      float arch = 0.11 * (1.0 - smoothstep(0.4, 0.59, vLocal.y));
      door = vLocal.z < -0.98 - arch + rake * screen && vLocal.x > -vDoor.y && vLocal.x < -vDoor.x
        && vLocal.y > vDoor.z && vLocal.y < 1.43;
    }
    if (door != (vDoorway.w > 0.0)) discard;
    lining = !gl_FrontFacing;
  }
#endif
  int part = int(vPlace.w + 0.5);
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
  bool wheel = part >= ${PART_CLASS.tyre} && part <= ${PART_CLASS.disc};
  bool lamp = ${isPart('frontLamp')} || ${isPart('rearLamp')};
  float sheet = ${isPart('body')} || lamp ? smoothstep(${between(plain, paint, 0.3)}, ${between(plain, paint, 0.7)}, texel.a) : 0.0;
  bool pane = ${isPart('glass')} || ${isPart('body')} && texel.a < ${between(glass, plain, 0.5)};
  bool painted = sheet > 0.5;
#ifdef FADE
  if (vDoorway.w > 0.0 && pane && vDoor.w > -2.0) discard;
  if (lining) {
    vec3 d = normalize(vWay);
    vec3 inside = vec3(0.045) * (vAmbient + uSunLight.rgb * 0.12);
    if (vDoorway.w < 0.0) {
      // Seats and dashboard as the windows show them, seen from the doorway.
      vec3 way = vLocal.xyz + d * ((-vDoorway.z - vLocal.x) / (d.x == 0.0 ? 1e-4 : d.x));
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
  float night = smoothstep(0.05, 0.28, uSun.w);

  if (painted) {
    albedo = texel.rgb * vTint.rgb * vPaint.rgb;
    coat = 1.0;
    rough = 0.55;
    if (vPaint.a > 0.5) {
      // Flakes under the lacquer: the sheet itself answers the light from one side.
      f0 = albedo * 0.5 + 0.02;
      albedo *= 0.6;
      rough = 0.5;
    }
  } else if (pane) {
    coat = 1.6;
  } else if (wheel) {
    if (${isPart('tyre')}) { albedo = min(albedo * 2.0, vec3(0.02)); rough = 0.85; }
    else { f0 = albedo * 0.62; albedo *= 0.16; rough = ${isPart('rim')} ? 0.42 : 0.34; }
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
    // A bowl of mirrors behind the lens, seen a little sideways as the eye moves.
    vec2 on = (vLocal.xy - vBoxMin.xy) / vec2(vBoxMin.w, vBoxMax.x);
    float most = max(albedo.r, 0.002);
    float orange = smoothstep(0.03, 0.1, albedo.g / most) * (1.0 - smoothstep(0.1, 0.35, albedo.b / most));
    float red = (1.0 - smoothstep(0.03, 0.1, albedo.g / most)) * step(0.02, albedo.r);
    float clear = clamp(1.0 - orange - red, 0.0, 1.0) * smoothstep(0.02, 0.15, albedo.g);
    vec2 slant = vWay.xy / max(abs(vWay.z), 0.3);
    vec2 inner = on - slant * vec2(0.28, 0.2);
    float ribs = 0.5 + 0.5 * sin(vLocal.x * 210.0);
    float cells = (0.5 + 0.5 * sin(vLocal.x * 260.0)) * (0.5 + 0.5 * sin(vLocal.y * 260.0));
    // Ribs and cells end before they get finer than the pixels.
    float fine = 1.0 - smoothstep(0.12, 0.35, fwidth(vLocal.x + vLocal.y) * 41.0);
    ribs = mix(0.5, ribs, fine);
    cells = mix(0.25, cells, fine);
    float bulb = exp(-dot(inner, inner) * 3.2);
    coat = 1.3;
    vec3 bowl = normalize(N - vec3(0.0, 0.7, 0.0) * inner.y - cross(N, vec3(0.0, 1.0, 0.0)) * inner.x * 0.8);
    if (${isPart('frontLamp')}) {
      vec3 mirrored = carMirror(reflect(-V, bowl), P, s, 0.25) * (0.45 + 0.35 * ribs);
      albedo *= mix(1.0, 0.18, clear);
      glow += mirrored * clear * 0.75;
      glow *= mix(1.0, smoothstep(1.35, 0.75, max(abs(on.x), abs(on.y))), 0.5);
      float lit = vLamps.x * max(night, 0.0);
      glow += vec3(1.0, 0.9, 0.72) * clear * lit * (0.6 + 9.0 * bulb) * (0.7 + 0.5 * ribs);
    } else {
      albedo *= 0.55 + 0.7 * cells;
      float tail = vLamps.x * night;
      glow += vec3(1.0, 0.035, 0.015) * red * (0.35 + 1.5 * bulb) * (0.6 + 0.8 * cells)
        * max(tail * 0.8, vLamps.y * (2.2 + night));
    }
    float side = vLocal.x > 0.0 ? vLamps.w : vLamps.z;
    float corner = smoothstep(0.35, 0.7, abs(on.x));
    glow += vec3(1.0, 0.33, 0.015) * side * max(orange, corner * (1.0 - red * 0.6)) * (1.2 + 3.0 * bulb) * (0.7 + 0.6 * ribs);
  }

  // Dust of the road: from the sills up, more behind the wheels, less on some cars.
  float dusty = 0.25 + 0.75 * fract(seed * 0.618);
  if (vPlace.w < ${PART_CLASS.tyre - 0.5} || ${isPart('gloss')}) {
    float splash = noise3(vLocal.xyz * vec3(5.0, 6.0, 3.0) + seed) * 0.6 + noise3(vLocal.xyz * vec3(23.0, 19.0, 11.0)) * 0.4;
    float dust = dusty * smoothstep(0.62, 0.05, vLocal.y - 0.12 + (splash - 0.5) * 0.5) * (0.35 + 0.5 * splash);
    dust += dusty * 0.05 * max(N.y, 0.0);
    albedo = mix(albedo, vec3(0.2, 0.165, 0.12), dust);
    f0 = mix(f0, vec3(0.03), dust);
    coat *= 1.0 - 0.9 * dust;
    glow *= 1.0 - 0.6 * dust;
  } else if (${isPart('tyre')}) {
    albedo = mix(albedo, vec3(0.13, 0.105, 0.075), dusty * 0.35 * noise3(vLocal.xyz * 9.0 + seed));
  } else if (wheel) {
    albedo = mix(albedo, vec3(0.13, 0.11, 0.085), dusty * 0.35);
    f0 *= 1.0 - dusty * 0.4;
  }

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
      inside = carInside(vLocal.xyz, d, vBoxMin.xyz, vBoxMax.xyz, floor(vBoxMin.w + 0.5), vLocal.w, seed, cabin,
        carMirror(-V, P, s, 0.2));
    }
#endif
    light = inside * mix(vec3(0.62, 0.7, 0.66), vec3(0.3), step(0.8, fract(seed * 0.27)));
#endif
    light = mix(light, vec3(0.5) * (ambient + sun * 0.3), worn * 0.7);
  } else {
    light = albedo * (ambient * shade + sun * lit + lampLight(P, N));
    // Only what is smooth enough to show a picture pays for one.
    vec3 around = vAmbient;
    if (rough < ROUGH_LIMIT) around = mix(carMirror(ways, P, s, rough), vAmbient, rough * rough);
    float a = rough * rough;
    light += around * mirrorShare(f0, rough, facing) * shade + f0 * 0.6 * glint(N, V, a * a) * sun * lit;
  }
  float alpha = 1.0;
  if (coat > 0.0) {
    // Clear lacquer, or both faces of a window.
    vec3 bent = dFdx(N) * dFdx(N) + dFdy(N) * dFdy(N);
    float wide = 0.0004 + 0.12 * min(bent.x + bent.y + bent.z, 0.5);
    float bright = (0.04 + 0.96 * pow(1.0 - facing, 5.0)) * min(coat, 1.0 + 0.6 * facing);
    bright = min(bright, 0.96);
    light *= 1.0 - bright;
    alpha = bright + 0.12;
    light += carMirror(ways, P, s, 0.02) * bright * mix(0.5, 1.0, open) + sun * min(0.04 * glint(N, V, wide), 7.0) * min(coat, 1.0);
  }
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
