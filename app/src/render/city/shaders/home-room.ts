// The last row is a near layer of plants, with black outside the leaves.
// The first three rows are walls. Both use the existing sRGB picture array.
export const HOME_ROOM = `
#if defined(HOME_LAYER) && !defined(LEAN) && !defined(CUT)
#define HOME_INTERIOR
// Millimetre-scale relief of the frame on the far side of the reveal.
// Signed distance to the pane is positive on glass, negative on timber.
vec3 frameSpill = vec3(0.0);
vec3 lampBehind(float id, float room);
float glazingBar(Opening o, Wall w, vec2 g, vec2 size, float column, float middle,
    float seen, float hole, inout Surface s) {
  vec2 pane = min(g, size - g);
  vec2 slope = sign(0.5 * size - g);
  float rail = g.y - o.panes.y * size.y;
  bool divided = column > 0.5 && column < o.panes.x - 0.5 && (o.size.x >= 1.0 || rail < 0.0 || o.panes.y <= 0.0);
  if (divided && middle - 0.035 < pane.x) {
    pane.x = middle - 0.035;
    slope.x = sign(0.5 - fract(column));
  }
  if (o.panes.y > 0.0 && abs(rail) - 0.0275 < pane.y) {
    pane.y = abs(rail) - 0.0275;
    slope.y = sign(rail);
  }
  float d = min(pane.x, pane.y);
  float px = pane.x < pane.y ? w.px.x : w.px.y;
  float near = hole * (1.0 - smoothstep(0.012, 0.038, px));
  float depth = near * seen;
  // A soft rubber seal, a bevel that catches the sun, then the joint of the sash.
  float seal = line(d + 0.0028, 0.0065, px);
  float ridge = line(d + 0.0105, 0.009, px);
  float groove = line(d + 0.021, 0.003, px);
  vec3 axis = pane.x < pane.y ? w.T * slope.x : vec3(0.0, slope.y, 0.0);
  s.normal = normalize(s.normal + axis * depth * (0.62 * ridge - 0.24 * groove));
  s.shade *= 1.0 - depth * (0.91 * seal + 0.69 * groove);
  s.rough = mix(s.rough, 0.32, ridge * depth);
  float edge = 1.0 - smoothstep(0.0, 0.035 + px, abs(d));
  if (uSun.w > 0.04 && d < px)
    frameSpill = lampBehind(o.id, o.room) * near * (0.008 + 0.048 * edge + 0.05 * (1.0 - seen));
  return max(0.0, d);
}
vec4 homeTile(vec2 cell, vec2 q, float footprint) {
  // Choose the mip explicitly. Implicit screen derivatives cross window
  // frames, corners and even room boundaries. Keep the wide mips inside a tile.
  float pixels = float(textureSize(uPictures, 0).x) * 0.25;
  float level = clamp(log2(max(1.0, footprint * pixels)), 0.0, 3.0);
  float inset = max(0.018, (1.0 + exp2(level)) / pixels);
  vec2 st = (cell + clamp(q, inset, 1.0 - inset)) * 0.25;
  return textureLod(uPictures, vec3(st, HOME_LAYER), level);
}

// Furnish the back wall and the side wall next to it. The ray is in metres
// inside one room shared by the glass on both sides of the mullion.
vec3 homeWall(Pane p, Wall w, vec3 place, vec3 box, float reach, bool side, vec3 paper) {
  float id = floor(pick(p.id, 12.0) * 12.0);
  if (side) id = mod(id + (w.ray.x < 0.0 ? 5.0 : 7.0), 12.0);
  vec2 q = vec2(side ? place.z / box.z : place.x / box.x, 1.0 - place.y / box.y);
  if (side && w.ray.x < 0.0) q.x = 1.0 - q.x;
  vec2 px = w.px / vec2(side ? box.z : box.x, box.y);
  float footprint = max(px.x, px.y) * (1.0 + reach / max(0.1, w.distance));
  vec4 sampleRoom = homeTile(vec2(mod(id, 4.0), floor(id * 0.25)), q, footprint);
  // Light falls away towards the corners and behind a window reveal.
  float edge = min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y));
  float shade = (0.62 + 0.38 * smoothstep(0.0, 0.12, edge))
 * mix(0.45, 1.0, smoothstep(0.0, 0.7, place.z));
  vec3 wall = sampleRoom.rgb * (side ? 1.05 : 1.58) * shade;
  return mix(paper, wall, sampleRoom.a * (1.0 - smoothstep(40.0, 58.0, w.distance)));
}

// Plants on the inside sill move against the furniture as the observer walks.
// Derive coverage in linear light and fall back to the curtain during streaming.
void homePlant(Pane p, Wall w, vec3 sun, vec3 day, vec3 lamp, inout vec3 light) {
  float variant = pick(p.id, 13.0) * 4.0;
  float size = min(p.size.x * 0.61, 0.39 + 0.29 * fract(variant));
  vec2 at = p.at + w.ray.xy / w.ray.z * 0.115;
  at.x -= p.size.x * (0.26 + 0.48 * pick(p.id, 11.0));
  vec2 q = vec2(at.x, -at.y) / size + vec2(0.5, 0.944);
  if (min(q.x, q.y) <= 0.02 || max(q.x, q.y) >= 0.98) return;
  vec4 pot = homeTile(vec2(floor(variant), 3.0), q, max(w.px.x, w.px.y) / size);
  float mask = smoothstep(0.003, 0.023, max(max(pot.r, pot.g), pot.b)) * pot.a;
  vec3 local = pot.rgb * (day * 2.4 + sun * 0.77 + lamp * 0.48);
  light = mix(light, local, mask * (1.0 - smoothstep(18.0, 32.0, w.distance)));
}
// The return below the glass is visible when looking down into the room.
// Plant pots rest on that plane, just in front of the curtain.
void homeSill(Pane p, Wall w, float width, vec3 sun, vec3 day, vec3 lamp, inout vec3 light) {
  if (w.ray.y < -0.01) {
    float depth = -p.at.y * w.ray.z / w.ray.y;
    if (depth > 0.0 && depth < 0.232) {
      float across = p.at.x + depth * w.ray.x / w.ray.z;
      float shade = 0.46 + 0.44 * smoothstep(0.0, 0.06, depth);
      if (width > 0.55) {
        float gap = across - p.size.x * (0.26 + 0.48 * pick(p.id, 11.0));
        shade *= 0.36 + 0.64 * smoothstep(0.04, 0.13, length(vec2(gap, depth - 0.115)));
      }
      vec3 sill = vec3(0.62, 0.56, 0.47) * (day + sun * 0.52 + lamp * 0.44) * shade;
      light = mix(light, sill, 1.0 - smoothstep(0.18, 0.232, depth));
    }
  }
  if (width > 0.55) homePlant(p, w, sun, day, lamp, light);
}

// The plant is on the sill, the fabric is behind it and the furniture is
// beyond both. Fade back to the simple fabric as the opening gets smaller.
void homeCurtain(Pane p, Wall w, float kind, float width, inout float cloth, inout vec3 weave) {
  vec2 fabric = (p.at + w.ray.xy / w.ray.z * 0.235) / p.size;
  float hem = 0.35 + 0.5 * width;
  float near = 1.0 - smoothstep(0.012, 0.036, w.px.x);
  float gather = sin(3.14 * clamp(fabric.y, 0.0, 1.0));
  float position = fabric.x * p.size.x + 0.012 * gather;
  float folds = position * 38.0 + 1.6 * sin(position * 8.0 + width * 6.28);
  float rib = 0.86 + near * (0.25 * sin(folds) + 0.09 * sin(2.0 * folds + 0.9));
  float detail = 1.0 - smoothstep(36.0, 50.0, w.distance);
  if (kind < 0.36) {
    float lace = 1.0 - smoothstep(0.0, 0.09, abs(fabric.y - 0.09));
    weave = mix(weave, vec3(0.72, 0.70, 0.66) * rib, detail);
    cloth = mix(cloth, 0.29 + 0.1 * near * cos(folds) + 0.18 * lace, detail);
  } else if (kind < 0.7) {
    float gap = 0.26 - 0.11 * width + 0.1 * gather;
    cloth = mix(cloth, 0.97 * smoothstep(-0.02, 0.02, abs(fabric.x - 0.5) - gap), detail);
    weave = mix(weave, curtainDye(p.id) * rib, detail);
  } else {
    cloth = mix(cloth, 0.93 * smoothstep(hem - 0.01, hem + 0.01, fabric.y), detail);
    weave *= 1.0 - 0.38 * detail * (1.0 - smoothstep(hem, hem + 0.07, fabric.y));
  }
}
#endif
`;
