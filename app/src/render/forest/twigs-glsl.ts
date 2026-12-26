// What is left of a leaf card in winter: a lace of thin twigs cut out of the same picture. Lines in
// the place on the atlas, so they stay on their branch; far off they thin out instead of flickering.
export const TWIGS_GLSL = `
float twigsAt(vec2 uv) {
  vec2 p = uv * 90.0;
  float bent = sin(p.y * 1.7) * 0.35 + sin(p.x * 1.3) * 0.35;
  float a = abs(fract(p.x * 0.8 + p.y * 0.55 + bent) - 0.5);
  float b = abs(fract(p.x * 0.45 - p.y * 0.9 - bent) - 0.5);
  float d = min(a, b);
  float w = fwidth(p.x) + fwidth(p.y);
  float line = 1.0 - smoothstep(0.045, 0.045 + max(w, 0.02), d);
  return mix(line, 0.2, smoothstep(0.35, 0.9, w));
}
`;
