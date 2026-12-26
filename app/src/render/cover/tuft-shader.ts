// Places a tuft of grass or a herb: everything about it follows from the hash of its place in the
// world, so nothing is stored and nothing moves with the player.
import { GROUND_MAP_GLSL } from '../city/ground-map/ground-map-glsl';
import { GROUND_TONE_GLSL, PLANT_VERTEX_HEAD } from './cover-glsl';
import {
  HABITAT,
  HABITATS,
  HABITAT_OF_KIND,
  NOTHING,
  RINGS,
  SPECIES_NAMES,
  SPECIES_VECTORS,
} from './species';

/** Attribute places: corner of the tuft mesh, cell of the world. */
export const TUFT_ATTRIBUTE = { corner: 0, cell: 1 } as const;

const kindTable = Array.from({ length: 16 }, (_, kind) => HABITAT_OF_KIND[kind] ?? HABITAT.none);

export const TUFT_VERTEX = `${PLANT_VERTEX_HEAD}
precision highp sampler2DArray;
${GROUND_MAP_GLSL}
${GROUND_TONE_GLSL}
layout(location = ${TUFT_ATTRIBUTE.corner}) in ivec4 aCorner; // -1 or 1, height 0..2, card, 0
layout(location = ${TUFT_ATTRIBUTE.cell}) in ivec2 aCell;
uniform ivec4 uRing;    // number, side of a cell m, places along its side, segments of a card
uniform vec4 uReach;    // the first and the last tuft end here m, 0, 0
uniform uvec4 uMixes[${RINGS.length * HABITATS}];
uniform vec4 uSpecies[${SPECIES_NAMES.length * SPECIES_VECTORS}];
const int HABITAT_OF[16] = int[16](${kindTable.join(', ')});

int habitatOf(vec2 xz, Ground g, float chance) {
  int home = HABITAT_OF[g.kind];
  // Where nobody mows, a lawn turns into a meadow, in tongues and islands.
  if (home == ${HABITAT.lawn} && g.wild > 0.25 + 0.6 * chance) home = ${HABITAT.meadow};
  if (home == ${HABITAT.crack} || home == ${HABITAT.none}) return home;
  // Some people weed along their fences, others do not.
  bool tidy = noise(xz / 19.0 + 5.3) + 0.3 * (chance - 0.5) > 0.47;
  if (g.wall < 0.35 + 0.75 * chance && (!tidy || chance > 0.72)) return g.fence ? ${HABITAT.fence} : ${HABITAT.house};
  bool kept = home == ${HABITAT.lawn} || home == ${HABITAT.meadow};
  return kept && g.edge < 0.3 + 0.6 * chance ? ${HABITAT.verge} : home;
}

void main() {
  nowhere();
  int side = uRing.z;
  int index = gl_InstanceID % (side * side);
  ivec3 place = ivec3(aCell, index + uRing.x * 4096);
  vec4 r = hashOf(place);
  vec2 xz = (vec2(aCell) + (vec2(index % side, index / side) + r.xy) / float(side)) * float(uRing.y);
  vec2 from = xz - uEye.xz;
  float last = mix(uReach.x, uReach.y, r.z);
  if (dot(from, from) > last * last) return;

  Ground g = groundAt(xz);
  vec4 q = hashOf(place + 4095);
  int home = habitatOf(xz, g, q.x);
  if (home == ${HABITAT.none}) return;
  // Nothing hangs over a road, except the tufts in the joints of paving.
  bool crack = home == ${HABITAT.crack};
  if (!crack && g.edge < -0.05 + 0.25 * q.y) return;
  Cover made = coverAt(xz);
  if (max(made.earth, max(made.bed, made.hard)) > 0.25 + 0.5 * q.y) return;

  uvec4 mix16 = uMixes[uRing.x * ${HABITATS} + home];
  int slot = int(r.w * 16.0);
  uint chosen = (mix16[slot >> 2] >> uint((slot & 3) * 8)) & 255u;
  if (chosen == ${NOTHING}u) return;
  int row = int(chosen) * ${SPECIES_VECTORS};
  vec4 rect = uSpecies[row];
  vec4 body = uSpecies[row + 1];    // width, height, middle, layer
  vec4 tint = uSpecies[row + 2];    // average colour, share of the ground
  vec4 form = uSpecies[row + 3];    // smallest size, span, cards, lean
  vec4 more = uSpecies[row + 4];    // own colour, sway, patch, part of the picture
  float foot = uSpecies[row + 5].x;  // brightness of the foot
  if (aCorner.z > 0 && aCorner.z >= int(form.z)) return;
  if (more.z > 0.0 && noise(xz / more.z + float(chosen) * 7.3) < 0.52) return;

  // Snow buries nearly all of it.
  float snowed = snowAt(vec3(xz.x, g.height, xz.y), 1.0);
  if (q.y < 0.94 * snowed || (form.z < 0.5 && snowed > 0.2)) return;
  float distance = length(vec3(from, g.height - uEye.y));
  float size = (form.x + form.y * q.z) * (1.0 - smoothstep(last - 3.0, last, distance));
  // Trodden and mown lower towards the edge, fuller and taller at a fence.
  size *= crack ? 0.7 : mix(0.55, 1.0, smoothstep(0.0, 0.8, g.edge));
  // No blade right before the eye.
  size *= smoothstep(0.25, 1.4, distance);
  if (size <= 0.02) return;
  float pressed = pressedAt(xz, distance);

  float turn = q.w * 6.2832 + float(aCorner.z) * (form.z > 2.5 ? 1.0472 : 1.5708);
  vec2 along = vec2(cos(turn), sin(turn));
  vec2 out_ = vec2(-along.y, along.x);
  float mirrored = r.w * 16.0 - float(slot) < 0.5 ? -1.0 : 1.0;
  float u = float(aCorner.x) * 0.5 + 0.5;
  float up = float(aCorner.y) / float(uRing.w);
  float width = body.x * size * more.w;
  float height = body.y * size;
  float across = (u - body.z) * mirrored * width;
  vec2 offset = along * across;
  vec3 N = normalize(vec3(-g.slope.x, 1.0, -g.slope.y));
  float rise;
  if (form.z < 0.5) {
    offset += out_ * (up - 0.5) * height;
    rise = 0.015 + 0.03 * q.y;
  } else {
    // Grass that was driven over lies down to its sides.
    offset += out_ * (0.06 * width + mix(form.w, 0.8, pressed) * height * up);
    rise = height * up * (1.0 - 0.88 * pressed);
    offset += windAt(xz, uEye.w) * more.y * up * up * (0.7 + 0.6 * q.y);
    N = normalize(N + vec3(offset.x, 0.0, offset.y) * (0.9 / max(width, 0.2)) * up);
  }
  vec3 v = vec3(from + offset, 0.0).xzy;
  v.y = g.height + dot(g.slope, clamp(offset, -0.5, 0.5)) + rise - 0.03 - uEye.y;

  // Dark at the foot and light at the tip; what is seen of a tuft is 1 on average.
  float shade = form.z < 0.5 ? 1.0 : mix(foot, 2.05 - foot, up);
  // From afar a tuft is only a grain of the lawn: its light and tone become those of the ground.
  float far = smoothstep(10.0, 34.0, distance);
  N = normalize(mix(N, vec3(-g.slope.x, 1.0, -g.slope.y), 0.85 * far));
  shade = mix(shade, 1.0, 0.6 * far);
  float ground = tint.a > 0.25 ? mix(tint.a, 1.0, 0.7 * far) : tint.a;
  vec3 own = more.x * uSpecies[row + 5].yzw * (0.85 + 0.3 * q.y);
  vec3 grown = groundTone(xz, g.kind) / max(tint.rgb, 0.01);
  vec3 albedo = mix(own, grown, ground);
  shine(albedo * shade, v, N, mix(mix(foot, 1.0, 0.5), 1.0, up), 0.45);
  gl_Position = uViewProjection * vec4(v, 1.0);
  // Every tuft and card cuts another piece out of a row of blades.
  float cut = (1.0 - more.w) * fract(q.w * 7.0 + float(aCorner.z) * 0.37);
  vFoot = vec4(tint.rgb, form.z < 0.5 ? 1.0 : up);
  vUv = vec3(mix(rect.x, rect.z, cut + u * more.w), mix(rect.w, rect.y, up), body.w);
}`;
