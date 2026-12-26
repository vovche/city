// Colour of rivers, lakes and ponds: a dark body, the sky and the far shore mirrored in ripples, and
// a soft edge where the bottom shows. LEAN: three pictures, no mirrored shore.
import { ICE_GLSL } from './ice-glsl';
import { SHORE_GLSL, TOPS_RANGE_M } from '../water/shore-glsl';
import { WATER_KIND } from '../water/water-kinds';
import { FRAGMENT_HEAD } from './fragment-kit';

/** Steps towards what stands on the far shore; each is half as long again as the one before. */
const MIRROR_STEPS = 8;
/** Phones look at one place on the way, this far, m. */
const LEAN_STEP_M = 13;
/** Lamp heads hang about this high above the water, m. */
const LAMP_M = 8;

export const WATER_FRAGMENT = `${FRAGMENT_HEAD}
uniform mediump sampler2D uRipples;
${SHORE_GLSL}
/** Slope of the water; calm lanes and windy patches drift over it. More than 0.12 never. */
vec2 rippleSlope(vec2 xz, float sheltered, float distance) {
  float t = uEye.w;
  vec2 a = texture(uRipples, xz / 5.7 + vec2(0.031, 0.021) * t).rg - 0.5;
#ifdef LEAN
  return a * 0.16 * sheltered;
#else
  vec2 b = texture(uRipples, xz.yx / 2.3 + vec2(-0.05, 0.043) * t).gr - 0.5;
  float gust = texture(uRipples, xz / 170.0 + vec2(0.004, 0.003) * t).b;
  float strength = mix(0.035, 0.17, smoothstep(0.42, 0.62, gust)) * sheltered;
  return (a + b * 0.7) * strength;
#endif
}
/**
 * What stands at q over the ray, m. The map tells heights in steps of 0.6 m and knows the bed of a
 * lake better than its level: things below that height do not count.
 */
float overRay(vec3 q, float least) {
  return texture(uShoreMap, (q.xz - uMap.xy) * uMap.z).g * ${TOPS_RANGE_M}.0 - max(q.y, least);
}
/**
 * What the mirrored ray meets on the other side, trees, houses or the bank: its share in a, and its
 * albedo.
 */
vec4 mirroredShore(vec3 P, vec3 R) {
#ifdef LEAN
  float t = ${LEAN_STEP_M}.0;
  return vec4(0.05, 0.07, 0.03, clamp(overRay(P + R * t, P.y + 1.1) / 1.5, 0.0, 1.0));
#else
  float most = -1.0;
  vec3 hit = P;
  float t = 2.5;
  for (int i = 0; i < ${MIRROR_STEPS}; i++) {
    vec3 q = P + R * t;
    float over = overRay(q, P.y + 1.1) / (0.6 + 0.07 * t);
    if (over > most) { most = over; hit = q; }
    if (over > 3.0) break;
    t *= 1.5;
  }
  // Crowns are ragged and full of shade; the map only knows how high they are.
  float leaves = noise(hit.xz * 0.8 + hit.y * vec2(0.9, -0.7)) * 0.65 + noise(hit.xz * 2.1 - hit.y * 1.9) * 0.35;
  float high = smoothstep(0.7, 2.5, hit.y - P.y);
  float share = smoothstep(0.0, 1.0, most + (leaves - 0.62) * 1.7 * high);
  vec3 albedo = mix(vec3(0.07, 0.092, 0.036), vec3(0.036, 0.052, 0.022) * (0.55 + 0.9 * leaves), high);
  return vec4(albedo, share);
#endif
}
${ICE_GLSL}
void main() {
  vec3 P = vPlace + uEye.xyz;
  float distance = length(vPlace);
  vec3 V = -vPlace / distance;
  Site site = siteAt(P, vec3(0.0, 1.0, 0.0));

  float inside = insideWater(P.xz);
  // Outside the map, and before it is there, all water is far from its shore.
  if (inside < -11.5) inside = 12.0;
  else if (inside < 1.5 && distance < 25.0) inside = insideWaterNear(P.xz);
  float deep = inside < 2.0 ? inside - waterline(P.xz) : inside - 0.4;
  vec3 bottom = vec3(0.0);
  if (uSeason.x > 0.0 && deep >= 0.0) {
    colour = iceColour(P, site, inside);
    return;
  }
  if (deep < 1.2) {
    bottom = bankSoil(P.xz, max(-deep, 0.0), texture(uColours, vec3(vScan, vTint.a)).rgb * vTint.rgb).rgb;
    if (deep < 0.0) {
      colour = finish(Surface(bottom, bankRough(-deep), vec3(0.0, 1.0, 0.0), 1.0, vec3(0.02)), site, vec3(0.0));
      return;
    }
  }

  // The body: peat-brown river, clearer lake, green pond.
  float kind = vMore.x * 255.0;
  bool pond = kind > ${WATER_KIND.pond - 1}.5;
  bool river = kind < ${WATER_KIND.river}.5;
  vec3 body = pond ? vec3(0.03, 0.036, 0.014) : river ? vec3(0.03, 0.028, 0.0125) : vec3(0.019, 0.026, 0.0165);
  float through = exp(-4.0 * deep);
  body = mix(body, bottom * vec3(0.8, 0.72, 0.5), through);

  // Banks and trees keep the wind off a river, and its edges are calmest.
  float sheltered = (river || pond ? 0.55 : 1.0) * mix(0.25, 1.0, smoothstep(0.0, 4.0, deep));
  vec2 slope = rippleSlope(P.xz, sheltered, distance);
  vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
  // Far ripples are smaller than a pixel: those that face the eye show, and they mirror higher sky.
  float unseen = smoothstep(20.0, 300.0, distance) * sheltered;
  float facing = max(dot(N, V), 0.0);
  float share = 0.02 + 0.98 * pow(1.0 - facing, 5.0) * mix(1.0, 0.62, unseen);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + 0.05 * unseen + 0.004;
  R = normalize(R);

  vec3 mirrored = skyMirror(R, 0.02 + 0.2 * unseen);
  float hidden = 0.0;
  if (share > 0.03 && deep > 0.0) {
    vec4 shore = mirroredShore(P, R);
    hidden = shore.a;
    // The far shore stands with its shaded side to the eye.
    mirrored = mix(mirrored, shore.rgb * (vAmbient * 0.8 + uSunLight.rgb * 0.25), hidden * 0.94);
  }
  float sun = clamp(1.0 - (site.shadowTop - site.height + 0.2) / 2.2, 0.0, 1.0);
  vec3 light = vAmbient * site.open + uSunLight.rgb * max(uSun.y, 0.0) * sun;
  if (uLamps.w > 0.0) {
    light += lampLight(P, vec3(0.0, 1.0, 0.0));
    // Where the mirrored ray passes the height of the lamp heads their light stands in the water.
    vec3 lamp = lampLight(P + R * min(${LAMP_M}.0 / R.y, 120.0), vec3(0.0, 1.0, 0.0));
    mirrored += lamp * dot(lamp, vec3(0.6)) * (1.0 - hidden);
  }
  vec3 seen = body * light * (1.0 - share) + mirrored * share;

  // Glitter: every facet that leans towards the sun is a small mirror.
  vec3 H = normalize(uSun.xyz + V);
  float a2 = mix(0.0016, 0.02, unseen) * sheltered + 0.0004;
  float nh = max(dot(N, H), 0.0);
  float d = nh * nh * (a2 - 1.0) + 1.0;
  float glint = a2 / (12.6 * d * d) * (0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0));
  seen += uSunLight.rgb * min(glint, 6.0) * sun * (1.0 - hidden);

  if (pond) {
    // Duckweed: a skin of tiny leaves that the wind pushes to one side.
    float skin = noise(P.xz * 0.09 + 3.0) * 0.6 + noise(P.xz * 0.5) * 0.25 + noise(P.xz * 2.6) * 0.1
      + noise(P.xz * 9.0) * 0.05;
    float weed = smoothstep(0.51, 0.535, skin + 0.12 * (1.0 - smoothstep(0.0, 2.5, deep)))
      * smoothstep(0.0, 0.12, deep);
    float grain = mix(0.6 + 0.8 * noise(P.xz * 34.0), 1.0, smoothstep(6.0, 30.0, distance));
    vec3 leaf = mix(vec3(0.082, 0.125, 0.026), vec3(0.115, 0.15, 0.036), noise(P.xz * 1.3)) * grain;
    seen = mix(seen, leaf * light + mirrored * 0.025, weed * mix(0.93, 1.0, smoothstep(6.0, 30.0, distance)));
  }

  colour = vec4(display(throughAir(seen, vPlace)), 1.0);
}`;
