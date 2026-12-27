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
  g.paint = base * (1.0 - mix(0.11, 0.98 * loss, near));
  albedo = mix(albedo, tone * (0.76 + 0.24 * tooth + 0.12 * flecks), g.paint);
  g.rough -= g.paint * 0.14;
}
`;
