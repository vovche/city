// GLSL of the cars. Vertex: wheels roll and steer, blows press the sheet in, the body leans on its
// springs. Fragment: lacquer, glass, chrome and lamps, told apart by the part class of the vertex.
import { ATLAS_SURFACE, PART_CLASS, PART_CLASS_STEP, WHEEL_KIND } from './car-parts';
import { BRAKE_STEPS, SIGNAL_UNIT } from './car-instances';

export const CAR_PAINT_DEFINE = 'BELL_CAR_PAINT';

/** Vertex tint of glass in the models (BLACK in tools/cars/recipes.ts). */
const GLASS_TINT = 0.055;

const float = (value: number): string => value.toFixed(4);
const between = (a: number, b: number, share: number): string => float(a + (b - a) * share);
const { glass, plain, paint } = ATLAS_SURFACE;

const SHARED_VARYINGS = /* glsl */ `
varying vec3 vCarPaint;
varying vec4 vCarLamps;
// Point in car axes; w = part class.
varying vec4 vCarLocal;
varying vec4 vCarDent;
`;

export const CAR_VERTEX_DEFINITIONS = /* glsl */ `
#ifdef ${CAR_PAINT_DEFINE}
attribute vec4 carWheel;
attribute vec4 carLook;
attribute vec4 carDent;
attribute vec4 carLean;
${SHARED_VARYINGS}
float bellCarCrease(vec3 p, float seed) {
  return sin(p.x * 9.0 + seed) * sin(p.y * 13.0 + seed * 1.7) * sin(p.z * 8.0 - seed)
    + 0.5 * sin(p.x * 21.0 - seed) * sin(p.y * 17.0) * sin(p.z * 23.0 + seed);
}
#endif
`;

export const CAR_VERTEX_POSITION = /* glsl */ `
#ifdef ${CAR_PAINT_DEFINE}
vCarLocal = vec4(positionUpdated, 0.0);
#ifdef VERTEXCOLOR
vCarLocal.w = floor(color.a * 255.0 / ${float(PART_CLASS_STEP)});
#endif
vCarPaint = vec3(
  mod(carLook.x, 256.0),
  mod(floor(carLook.x / 256.0), 256.0),
  floor(carLook.x / 65536.0)
) / 255.0;
{
  float side = floor(carLook.w / ${float(SIGNAL_UNIT)});
  float rest = carLook.w - side * ${float(SIGNAL_UNIT)};
  float brake = floor(rest * 0.5);
  vCarLamps = vec4(rest - brake * 2.0, brake / ${float(BRAKE_STEPS)}, side == 1.0 ? 1.0 : 0.0, side == 2.0 ? 1.0 : 0.0);
}
vCarDent = vec4(0.0, 0.0, carDent.z, carDent.w);
if (carWheel.w > ${float(WHEEL_KIND.rear - 0.5)}) {
  vec3 spoke = positionUpdated - carWheel.xyz;
  float s = sin(carLook.y);
  float c = cos(carLook.y);
  spoke.yz = vec2(c * spoke.y + s * spoke.z, c * spoke.z - s * spoke.y);
  normalUpdated.yz = vec2(c * normalUpdated.y + s * normalUpdated.z, c * normalUpdated.z - s * normalUpdated.y);
  if (carWheel.w > ${float(WHEEL_KIND.front - 0.5)}) {
    s = sin(carLook.z);
    c = cos(carLook.z);
    spoke.xz = vec2(c * spoke.x + s * spoke.z, c * spoke.z - s * spoke.x);
    normalUpdated.xz = vec2(c * normalUpdated.x + s * normalUpdated.z, c * normalUpdated.z - s * normalUpdated.x);
  }
  positionUpdated = carWheel.xyz + spoke;
} else {
  if (carDent.z > 0.0) {
    vec2 away = positionUpdated.xz - carDent.xy;
    float near = exp(-dot(away, away) * 1.25) * smoothstep(0.1, 0.4, positionUpdated.y);
    float crease = bellCarCrease(positionUpdated, carDent.w);
    vec3 inward = normalize(vec3(-carDent.x, 0.0, -carDent.y * 0.6) + vec3(0.0, 0.0, 0.0001));
    positionUpdated += inward * near * carDent.z * (0.3 + 0.16 * crease);
    positionUpdated += normalUpdated * crease * carDent.z * (0.012 + 0.03 * near);
    vCarDent.x = near;
    vCarDent.y = crease;
  }
  // The body leans over its axles; the wheels stay on the road.
  positionUpdated.y += carLean.z + positionUpdated.x * carLean.y + positionUpdated.z * carLean.x;
  positionUpdated.xz -= (positionUpdated.y - 0.35) * carLean.yx;
}
#endif
`;

export const CAR_FRAGMENT_DEFINITIONS = /* glsl */ `
#ifdef ${CAR_PAINT_DEFINE}
${SHARED_VARYINGS}
float bellCarPart;
float bellCarSheen;
float bellCarMetal;
float bellCarBlur;
float bellCarOpen;
vec3 bellCarTint;
vec3 bellCarGlow;
bool bellCarIs(float part) { return abs(bellCarPart - part) < 0.5; }
float bellCarHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float bellCarNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 x = mix(
    vec4(bellCarHash(i), bellCarHash(i + vec3(0, 1, 0)), bellCarHash(i + vec3(0, 0, 1)), bellCarHash(i + vec3(0, 1, 1))),
    vec4(bellCarHash(i + vec3(1, 0, 0)), bellCarHash(i + vec3(1, 1, 0)), bellCarHash(i + vec3(1, 0, 1)), bellCarHash(i + vec3(1, 1, 1))),
    f.x);
  vec2 y = mix(x.xz, x.yw, f.y);
  return mix(y.x, y.y, f.z);
}
vec3 bellCarStreet(vec3 dir, float blur) {
  vec2 at = vec2(atan(dir.z, dir.x) * 0.15915494 + 0.5, dir.y * 0.5 + 0.5);
  vec4 mask = texture2DLodEXT(bellCarSky, at, blur);
  float up = sqrt(max(dir.y, 0.0));
  vec3 sky = mix(bellCarHorizon.rgb, bellCarZenith.rgb, up);
  sky += (bellCarHorizon.rgb * 1.12 - sky) * mask.g * 0.55 * smoothstep(0.0, 0.25, dir.y);
  // Below the skyline: a sunlit road close by, darker right under the car.
  vec3 street = bellCarHorizon.rgb * mix(0.4, 0.5, smoothstep(0.0, -0.2, dir.y)) * (1.0 + 0.6 * min(dir.y, 0.0));
  return mix(sky, street, mask.r) + mask.b * bellCarHorizon.a * vec3(1.0, 0.72, 0.36);
}
#endif
`;

const isPart = (part: keyof typeof PART_CLASS): string => `bellCarIs(${float(PART_CLASS[part])})`;

/** Colour of the material before the lights. `baseColor.a` is the atlas surface. */
export const CAR_FRAGMENT_DIFFUSE = /* glsl */ `
#ifdef ${CAR_PAINT_DEFINE}
bellCarPart = floor(vCarLocal.w + 0.5);
#ifdef DIFFUSE
float bellCarSurface = baseColor.a;
#else
// No atlas: all sheet is painted, nothing else is.
float bellCarSurface = ${isPart('body')} ? ${float(paint)} : ${float(plain)};
#endif
float bellCarSheet = ${isPart('body')} || bellCarPart > 3.5 && bellCarPart < 5.5 ? smoothstep(${between(plain, paint, 0.3)}, ${between(plain, paint, 0.7)}, bellCarSurface) : 0.0;
float bellCarGlass = ${isPart('glass')} ? 1.0 : ${isPart('body')} ? 1.0 - smoothstep(${between(glass, plain, 0.3)}, ${between(glass, plain, 0.7)}, bellCarSurface) : 0.0;
// Baked occlusion hides in the tint; the glass of the models is tinted ${GLASS_TINT}.
bellCarOpen = clamp(max(vColor.r, max(vColor.g, vColor.b)) * (${isPart('glass')} ? ${float(1 / GLASS_TINT)} : 1.25), 0.0, 1.0);
bellCarSheen = 0.0;
bellCarMetal = 0.0;
bellCarBlur = 0.0;
bellCarTint = vec3(1.0);
bellCarGlow = vec3(0.0);
float bellCarNight = bellCarHorizon.a * vCarLamps.x;
if (bellCarPart > 6.5 && bellCarPart < 9.5) {
  // Wheels carry no atlas coordinates.
  baseColor.rgb = vColor.rgb;
  if (${isPart('tyre')}) { bellCarSheen = 0.02; bellCarBlur = 5.0; }
  else { bellCarMetal = ${isPart('rim')} ? 0.34 : 0.22; bellCarBlur = 2.5; bellCarTint = vColor.rgb; baseColor.rgb *= 0.72; }
} else if (bellCarSheet > 0.5) {
  baseColor.rgb *= vCarPaint;
  bellCarSheen = 1.0;
} else if (bellCarGlass > 0.5) {
  baseColor.rgb = vec3(0.028, 0.034, 0.04) + baseColor.rgb * 0.25;
  bellCarSheen = 1.9;
} else if (${isPart('chrome')}) {
  bellCarMetal = 0.72;
  bellCarBlur = 0.6;
  bellCarTint = mix(vec3(1.0), baseColor.rgb, 0.55);
  baseColor.rgb *= 0.5;
} else if (${isPart('gloss')}) {
  bellCarSheen = 1.0;
} else if (${isPart('frontLamp')} || ${isPart('rearLamp')}) {
  vec3 lens = baseColor.rgb;
  float most = max(lens.r, 0.001);
  float orange = smoothstep(0.2, 0.34, lens.g / most) * (1.0 - smoothstep(0.35, 0.6, lens.b / most));
  float red = (1.0 - smoothstep(0.2, 0.34, lens.g / most)) * step(0.15, lens.r);
  float clear = clamp(1.0 - orange - red, 0.0, 1.0) * smoothstep(0.12, 0.4, lens.g);
  float fluting = 0.5 + 0.5 * sin(vCarLocal.x * 230.0);
  float cells = (0.5 + 0.5 * sin(vCarLocal.x * 190.0)) * (0.5 + 0.5 * sin(vCarLocal.y * 190.0));
  baseColor.rgb *= ${isPart('frontLamp')} ? 0.5 + 0.32 * fluting : 0.62 + 0.5 * cells;
  bellCarSheen = 1.5;
  bellCarMetal = clear * 0.35;
  bellCarBlur = 1.5;
  float side = vCarLocal.x > 0.0 ? vCarLamps.w : vCarLamps.z;
  float corner = smoothstep(0.6, 0.64, abs(vCarLocal.x));
  bellCarGlow += vec3(1.7, 0.62, 0.05) * side * max(orange, corner * (1.0 - red * 0.4));
  float lit = 0.75 + 0.25 * fluting;
  if (${isPart('frontLamp')}) bellCarGlow += vec3(1.5, 1.36, 1.05) * clear * bellCarNight * lit;
  else bellCarGlow += vec3(1.5, 0.07, 0.04) * red * max(max(bellCarNight * 0.42, 0.3), vCarLamps.y) * lit;
} else {
  bellCarSheen = 0.12;
  bellCarBlur = 4.0;
}
if (vCarDent.z > 0.0 && bellCarPart < 6.5 || vCarDent.z > 0.0 && ${isPart('gloss')}) {
  float worn = vCarDent.z * (0.2 + 0.95 * vCarDent.x);
  if (bellCarGlass > 0.5) {
    // Cracks: thin borders between the cells of a warped noise, denser near the blow.
    vec3 q = vCarLocal.xyz * 7.0 + 2.2 * bellCarNoise(vCarLocal.xyz * 5.0 + vCarDent.w);
    float crack = 1.0 - smoothstep(0.0, 0.035, abs(bellCarNoise(q) - 0.5));
    crack = max(crack, 1.0 - smoothstep(0.0, 0.03, abs(bellCarNoise(q * 1.9 + 7.0) - 0.5)));
    crack *= smoothstep(0.3, 0.55, worn);
    baseColor.rgb = mix(baseColor.rgb, vec3(0.62, 0.68, 0.7), crack);
    bellCarSheen *= 1.0 - 0.5 * crack;
  } else {
    // The paint loses its hue in a soft patch first, then thin scratches run along the car: a red
    // car must look scraped, never bloody, so no island of paint has a hard edge.
    // Turned out of the axes, or the cells of the noise show as boxes on the flat sheets.
    vec3 q = vCarLocal.xyz + 0.63 * vCarLocal.yzx - 0.41 * vCarLocal.zxy;
    float patchy = 0.65 * bellCarNoise(q * 3.7 - vCarDent.w) + 0.35 * bellCarNoise(q * 9.1);
    float grey = 0.2 + 0.45 * dot(baseColor.rgb, vec3(0.3, 0.59, 0.11));
    float scuff = smoothstep(0.12, 0.5, worn * (0.75 + 0.5 * patchy));
    baseColor.rgb = mix(baseColor.rgb, grey * vec3(0.97, 1.0, 1.04) * bellCarOpen, scuff);
    float line = max(
      bellCarNoise(vec3(vCarLocal.z * 5.0, (vCarLocal.y + 0.8 * vCarLocal.x) * 120.0, vCarDent.w)),
      bellCarNoise(vec3(vCarLocal.z * 8.0, (vCarLocal.y - 0.5 * vCarLocal.x) * 190.0, vCarDent.w + 9.0)));
    float scratch = smoothstep(0.7, 0.95, line * 0.8 + patchy * 0.25 + (worn - 0.6) * 0.25) * smoothstep(0.12, 0.35, worn);
    baseColor.rgb = mix(baseColor.rgb, vec3(0.6, 0.63, 0.66) * bellCarOpen, scratch * 0.5);
    bellCarSheen *= 1.0 - 0.75 * clamp(worn, 0.0, 1.0);
    bellCarBlur += 2.5 * worn;
    bellCarGlow *= 1.0 - smoothstep(0.45, 0.8, worn);
  }
}
#endif
`;

/** Reflections and lamps on the lit colour, before the fog. */
export const CAR_FRAGMENT_REFLECTION = /* glsl */ `
#ifdef ${CAR_PAINT_DEFINE}
{
  vec3 toEye = vEyePosition.xyz - vPositionW;
  float distance = length(toEye);
  toEye /= max(distance, 0.001);
  vec3 bumped = normalize(normalW + vCarDent.z * (0.2 + vCarDent.x) * 0.55 * vec3(
    bellCarNoise(vCarLocal.xyz * 11.0) - 0.5, bellCarNoise(vCarLocal.xyz * 9.0 + 5.0) - 0.5, bellCarNoise(vCarLocal.xyz * 10.0 + 9.0) - 0.5));
  float facing = clamp(dot(bumped, toEye), 0.0, 1.0);
  float rim = 1.0 - facing;
  float grazing = rim * rim * rim;
  vec3 mirrored = reflect(-toEye, bumped);
  float blur = bellCarBlur + clamp(distance * 0.045, 0.0, 2.5);
  vec3 street = bellCarStreet(mirrored, blur) * mix(0.35, 1.0, bellCarOpen);
  // Clear lacquer over the sheet: a faint mirror head on, a bright one along the surface.
  float sheen = clamp(bellCarSheen * (0.12 + 0.75 * grazing), 0.0, 0.92);
  color.rgb = mix(color.rgb, street * bellCarTint, clamp(bellCarMetal, 0.0, 1.0));
  color.rgb = mix(color.rgb, street, sheen);
  float sun = max(dot(mirrored, bellCarSun.xyz), 0.0);
  float spark = pow(sun, 420.0) * 2.6 + pow(sun, 36.0) * 0.16;
  color.rgb += bellCarSunColour.rgb * spark * min(bellCarSheen + bellCarMetal, 1.3) * smoothstep(0.35, 0.8, bellCarOpen);
  color.rgb += bellCarGlow;
}
#endif
`;
