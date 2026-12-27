import { AMBER_END_M, AMBER_START_M, STRIPE_PITCH_M } from '../../../crossing-grid';
import { ZEBRA_HALF_M } from '../../../../drive/speed-bumps';

// The glass beads and binder wear away in flakes. Let both the stone and
// the sealed cracks underneath show through. Smooth the loss into a tint
// when a pixel covers several flakes.
export const PAINT_GLSL = `
void roadPaint(inout Ground g, inout vec3 albedo, vec2 at, vec4 close,
    vec4 wide, float pixel, float edge, vec3 tone) {
  float near = 1.0 - smoothstep(0.012, 0.085, pixel);
  float tooth = clamp(dot(albedo, vec3(3.0)) - 0.40, 0.0, 1.0);
#ifdef LEAN
  float flecks = noise(at * 19.0);
  float cloud = close.r;
#else
  vec2 marks = texture(uNoiseMap, at * 0.33).rb;
  float flecks = marks.y;
  float cloud = marks.x;
#endif
  float old = 0.53 * close.b + 0.29 * wide.b + 0.18 * close.r;
  float fray = 1.0 - smoothstep(0.0, 0.027 + 0.25 * pixel, edge);
  float worn = 0.34 * flecks + 0.29 * cloud + 0.14 * old + 0.23 * tooth
    + 0.145 * fray + 0.16 * g.film.a;
  float width = 0.025 + 2.2 * pixel;
  float loss = smoothstep(0.635 - width, 0.635 + width, worn);
  float base = mix(0.91, 0.66, old);
  g.paint *= base * (1.0 - mix(0.11, 0.98 * loss, near));
  albedo = mix(albedo, tone * (0.76 + 0.24 * tooth + 0.12 * flecks), g.paint);
  g.rough -= g.paint * 0.14;
}

/** Coloured aggregate and yellow ramp triangles. Filter the diagonal with
 * the footprint along both street axes so the points stay still in motion. */
void crossingPaint(inout Ground g, inout vec3 albedo, vec2 at, vec4 close,
    vec4 wide, float pixel, vec2 street, float halfWidth) {
  float pitch = 2.0 * halfWidth / max(1.0, floor(2.0 * halfWidth / ${STRIPE_PITCH_M}));
  vec2 aa = max(fwidth(street) * 0.55, vec2(0.002));
  float offset = abs(fract((street.y + halfWidth) / pitch) - 0.5) * pitch;
  float ramp = abs(street.x) - ${ZEBRA_HALF_M};
  float lane = 0.25 * pitch - offset;
  float tip = (ramp - ${AMBER_START_M}) * 0.58 - offset;
  float amber = min(tip, ${AMBER_END_M} - ramp);
  float mask = smoothstep(-aa.x, aa.x, -ramp);
  float band = smoothstep(-aa.x - aa.y, aa.x + aa.y, amber);
  float white = smoothstep(-aa.y, aa.y, lane);
  vec3 tone = mix(vec3(0.34,0.038,0.022), PAINT_TONE, white);
  tone = mix(tone, vec3(0.84,0.41,0.014), step(mask,band));
  // The newer mix has darker binder than the surrounding road.
  albedo *= vec3(0.59,0.61,0.63) * (0.90 + 0.2 * close.b);
  g.paint = min(1.0, mask + band);
  roadPaint(g, albedo, at, close, wide, pixel, max(min(-ramp,abs(lane)),amber),tone);
  g.paint *= 1.0 - mask * (1.0 - white) * 0.75;
  float d = halfWidth - abs(street.y);
  float rim = (1.0 - smoothstep(0.088-aa.y,0.088+aa.y,d)) * (1.0 - smoothstep(0.025,0.1,pixel));
  float bars = abs(fract(street.x * 17.0) - 0.5);
  float slots = step(0.013,d) * step(d,0.074) * (1.0 - smoothstep(0.1,0.22,bars));
  slots = mix(0.16, slots, 1.0 - smoothstep(0.004,0.026,aa.x));
  albedo = mix(albedo, vec3(0.073,0.065,0.057) * (1.0 - slots*0.92),rim);
  g.rough = mix(g.rough, 0.54, rim);
  g.shade *= abs(vNormal.y) < 0.5 ? 0.45 : 1.0;
}
`;
