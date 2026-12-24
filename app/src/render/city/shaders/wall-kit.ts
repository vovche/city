// What all standing things share in the shader: the axes of a wall, clean edges at any distance,
// numbers of a place that never change, the paint and the scan of a surface.

export const WALL_KIT = `
/** A wall seen from outside: right and out of it, the view ray in its axes (z runs into it). */
struct Wall {
  vec3 N; vec3 T;
  vec3 ray;
  vec2 at;   // metres to the right and up, in the world
  vec2 px;   // metres one pixel spans to the right and up
  vec2 perUv; // metres per unit of the texture coordinate; negative when it runs the other way
  float distance;
};
/** Differences between pixels are taken here, once, outside of all branches: Direct3D would turn a
 *  branch that takes one into code that always runs. */
Wall wallOf(vec3 N, vec3 v, vec3 P, vec2 uv, float distance) {
  Wall w;
  w.N = N;
  vec2 across = vec2(N.z, -N.x);
  w.T = vec3(across.x, 0.0, across.y) / max(length(across), 1e-4);
  vec3 to = v / distance;
  w.ray = vec3(dot(to, w.T), to.y, max(-dot(to, N), 0.12));
  w.at = vec2(dot(P, w.T), P.y);
  // From the eye, not from the origin of the world: a float has more digits there.
  vec2 near = vec2(dot(v, w.T), v.y);
  vec4 step = vec4(dFdx(near), dFdy(near));
  vec4 uvStep = vec4(dFdx(uv), dFdy(uv));
  w.px = vec2(length(step.xz), length(step.yw)) + 1e-5;
  vec2 along = vec2(dot(uvStep.xz, step.xz), dot(uvStep.yw, step.yw));
  along += vec2(along.x < 0.0 ? -1e-9 : 1e-9, along.y < 0.0 ? -1e-9 : 1e-9);
  w.perUv = vec2(dot(step.xz, step.xz), dot(step.yw, step.yw)) / along;
  w.distance = distance;
  return w;
}
/** Share of a pixel at p that a box from 0 to size covers. */
float within(vec2 p, vec2 size, vec2 px) {
  vec2 c = clamp(min(p, size - p) / px + 0.5, 0.0, 1.0);
  return c.x * c.y;
}
/** Share of a pixel that a line of a width covers whose middle is d away. */
float line(float d, float width, float px) {
  return clamp((width * 0.5 - abs(d)) / px + 0.5, 0.0, 1.0) * min(width / px, 1.0);
}
/** The n-th number 0..1 of a place that has one. */
float pick(float id, float n) { return fract(sin(id * 91.7 + n * 37.3) * 4375.85); }

/** Light that the grooves of the scan let through, 0..1. */
float cavity = 1.0;
/** Boards, frames and render over the wall: its bricks no longer show there. */
void smoothOver(inout Surface s, Wall w, float share) {
  cavity = mix(cavity, 1.0, share);
  s.normal = normalize(mix(s.normal, w.N, share));
}

/** A coat of a scanned surface: COAT_* = layer, repeats per metre, 1 / its grey. */
struct Coat { vec3 tint; float layer; vec2 uv; };
Coat coat(vec3 colour, vec3 scan, vec2 metres) { return Coat(colour * scan.z, scan.x, metres * scan.y); }

/** Bends the normal by the relief of the scan. Its level is worked out here: a read of textures
 *  may only stand inside a branch when it says so itself. */
void wallRelief(inout Surface s, Wall w, vec2 uv, vec4 grad, float layer, float strength) {
#ifndef LEAN
  if (w.distance > uMisc.y || strength <= 0.0) return;
  float level = 0.5 * log2(max(dot(grad.xy, grad.xy), dot(grad.zw, grad.zw)) + 1e-12)
    + RELIEF_LEVELS - 0.5;
  vec2 relief = textureLod(uReliefs, vec3(uv, layer), max(level, 0.0)).rg;
  float near = 1.0 - smoothstep(uMisc.y * 0.55, uMisc.y, w.distance);
  vec2 bend = (relief * 2.0 - 1.0) * near * strength;
  s.normal = normalize(s.normal + w.T * bend.x + cross(s.normal, w.T) * bend.y);
#endif
}
`;
