// Cars in the light of the town: matte pigment under clear lacquer, dark glass, chrome, rubber, and
// lamps that shine. It reads what car-paint-shader.ts found out about the place on the car.
import { PART_CLASS, type PartClass } from '../../traffic/car-parts';

const is = (part: PartClass): string => `bellCarIs(${PART_CLASS[part].toFixed(1)})`;

/** Lamps on the screen: 1 is white paper in the sun. */
const LAMP_GLOW = 2.4;

export const CAR_LIGHT_GLSL = `
/**
 * What lacquer, glass and chrome see in direction d: sky over the roofs and crowns of a street, the
 * road below. road: light the road around the car sends up.
 */
vec3 streetMirror(vec3 d, float rough, vec3 road, float open) {
  vec3 sky = skyMirror(d, rough);
  vec3 wall = uBounce.rgb * 0.55;
#ifdef LEAN
  float hidden = 1.0 - smoothstep(0.02, 0.22 + rough * 0.4, d.y);
#else
  vec2 at = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, d.y * 0.5 + 0.5);
  float hidden = texture2DLodEXT(bellCarSky, at, rough * 7.0).r;
#endif
  // Between houses the walls reach higher.
  hidden = max(hidden, 1.0 - smoothstep(0.0, 0.5, d.y + open * 0.5));
  wall = mix(wall, road, smoothstep(0.03, -0.09 - rough * 0.3, d.y));
  return mix(sky, wall, hidden);
}

vec3 litCar(vec3 colour, vec3 v, vec3 N, Site site) {
  float distance = length(v);
  vec3 V = -v / distance;
#ifndef LEAN
  if (vCarDent.z > 0.0)
    N = normalize(N + vCarDent.z * (0.2 + vCarDent.x) * 0.55 * vec3(
      bellCarNoise(vCarLocal.xyz * 11.0) - 0.5, bellCarNoise(vCarLocal.xyz * 9.0 + 5.0) - 0.5,
      bellCarNoise(vCarLocal.xyz * 10.0 + 9.0) - 0.5));
#endif
  vec3 albedo = reflectance(colour);
  float rough = 0.6;
  vec3 f0 = vec3(0.04);
  // Clear coat over the material: share of it, and how blurred its mirror is.
  float coat = 0.0;
  float blur = 0.04;
  if (${is('tyre')}) { rough = 0.9; albedo = max(albedo, vec3(0.022)); }
  else if (${is('rim')}) { f0 = albedo * 0.8; rough = 0.3; albedo *= 0.25; }
  else if (${is('disc')}) { f0 = albedo * 0.8; rough = 0.42; albedo *= 0.2; }
  else if (${is('chrome')}) { f0 = mix(vec3(0.62), reflectance(bellCarTint), 0.4); rough = 0.14; albedo = vec3(0.0); }
  else if (${is('frontLamp')} || ${is('rearLamp')}) {
    // A reflector behind the lens.
    coat = 1.0;
    f0 = mix(vec3(0.04), albedo * 0.5, bellCarMetal * 2.0);
    rough = 0.25;
  }
  else if (bellCarSheen > 1.6) { coat = 1.0; albedo = min(albedo, vec3(0.02)); }
  else if (bellCarSheen > 0.2) { coat = min(bellCarSheen, 1.0); blur += 0.12 * bellCarBlur; }
  // Under the sills the street is dark.
  float low = 1.0 - smoothstep(0.1, 0.75, vCarLocal.y);
  float shade = 1.0 - low * mix(0.35, 0.8, max(-N.y, 0.0));
  vec3 sky = ambientLight(N);
  float open = bellCarOpen;
  vec3 up = ambientLight(vec3(0.0, 1.0, 0.0)) * site.open + uBounce.rgb * (1.0 - site.open);
  float facing = max(dot(N, V), 0.0);
  vec3 R = reflect(-V, N);
  vec3 light;
  vec3 road = 0.15 * up;
  float metal = max(f0.r, max(f0.g, f0.b));
  float toSun = max(dot(R, uSun.xyz), 0.0);
  float sharp = 1.0 / (1.0 + distance * 0.02);
  float share = sunShare(v, N, site);
  road += 0.15 * uSunLight.rgb * uSun.y * share;
  float lit = max(dot(N, uSun.xyz), 0.0) * share;
  vec3 matte = albedo * ((sky * site.open + uBounce.rgb * (1.0 - site.open)) * shade
    + lampLight(v + uEye.xyz, N) + uSunLight.rgb * lit);
  if (metal > 0.05) {
    vec3 seen = mix(streetMirror(R, rough, road, site.open), sky, rough * 0.5) * shade;
    light = matte + seen * mirrorShare(f0, rough, facing)
      + f0 * uSunLight.rgb * share * pow(toSun, 2.0 / (rough * rough)) * 1.5;
  } else light = matte;
  if (coat > 0.0) {
    vec3 share0 = mirrorShare(vec3(0.045), blur, facing) * coat * mix(0.25, 1.0, open);
    vec3 seen = streetMirror(R, blur + 0.003 * distance, road, site.open);
    // The panes of the models are uneven: a wide shine would lie on them in stripes.
    float wide = bellCarSheen > 1.6 ? 0.0 : 0.03;
    float spark = pow(toSun, 900.0 * sharp) * 4.0 * sharp + pow(toSun, 48.0) * wide;
    light = light * (1.0 - share0) + seen * share0 + uSunLight.rgb * share * spark * coat * open;
  }
  return light + bellCarGlow * ${LAMP_GLOW};
}
`;
