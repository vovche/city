// Turns the ground map into earth, garden beds with rows of plants, gravel and slabs on a lawn.
// Needs FRAGMENT_HEAD and GROUND_MAP_GLSL before it.
import { ROW_M } from './cover-kinds';

const f = (v: number): string => v.toFixed(3);

/** By crop: steps between plants along the row, radius of a plant, height of the ridge, m. */
const PLANTS: readonly (readonly [number, number, number])[] = [
  [0.32, 0.29, 0.13],
  [0.5, 0.22, 0.05],
  [0.12, 0.09, 0.04],
  [0.28, 0.2, 0.06],
  [0.5, 0.0, 0.07],
  [0.8, 0.52, 0.03],
  [0.45, 0.2, 0.04],
  [0.3, 0.21, 0.03],
];
/** By crop: how high the leaves stand in the picture, m; tall crops get their tops from the cover. */
const TALL_M = [0.34, 0.2, 0.22, 0.4, 0, 0.55, 0.4, 0.3];
/** By crop: average linear colour of the leaves. */
const LEAVES: readonly (readonly [number, number, number])[] = [
  [0.044, 0.082, 0.022],
  [0.088, 0.135, 0.078],
  [0.06, 0.105, 0.036],
  [0.066, 0.115, 0.026],
  [0.06, 0.09, 0.03],
  [0.036, 0.072, 0.02],
  [0.066, 0.1, 0.024],
  [0.05, 0.085, 0.028],
];

export const LAY_COVER_GLSL = `
const vec4 YARD_PLANTS[8] = vec4[8](${PLANTS.map((p, i) => `vec4(${[ROW_M[i]!, ...p].map(f).join(', ')})`).join(', ')});
const float YARD_TALL[8] = float[8](${TALL_M.map(f).join(', ')});
const vec3 YARD_LEAVES[8] = vec3[8](${LEAVES.map(p => `vec3(${p.map(f).join(', ')})`).join(', ')});
// Average colours, linear.
const vec3 YARD_TRODDEN = vec3(0.155, 0.126, 0.092);
const vec3 YARD_TRACK = vec3(0.168, 0.145, 0.113);
const vec3 YARD_PIT_SAND = vec3(0.37, 0.305, 0.215);
const vec3 YARD_SOIL = vec3(0.066, 0.053, 0.04);
const vec3 YARD_ANY_LEAF = vec3(0.055, 0.092, 0.027);
const vec3 YARD_CONCRETE = vec3(0.29, 0.28, 0.25);

struct Bed { vec3 colour; vec2 bend; float shade; };

/** One place in the rows of a bed. */
struct Rows { vec2 across; vec2 along; vec4 plant; int crop; float phase; float seed; };
/**
 * x: height of what stands there in m (ridge or bush), y: 0 in the middle of a bush, 1 at its rim,
 * z: chance of this plant 0..1.
 */
vec3 plantAt(Rows r, vec2 xz, float tall) {
  float row = dot(xz, r.across) / r.plant.x - r.phase;
  float place = dot(xz, r.along) / r.plant.y;
  float side = fract(row) - 0.5;
  float ridge = r.plant.w * (0.5 + 0.5 * cos(side * 6.2832));
  float number = floor(place);
  float luck = hash21(vec2(number, floor(row) + floor(r.seed * 91.0)));
  if (r.plant.z <= 0.0) return vec3(ridge, 2.0, luck);
  // Every plant is a round bush of its own size; some did not come up.
  float size = r.plant.z * (0.78 + 0.45 * luck) * step(0.04, luck) + 0.001;
  float bush = length(vec2(side * r.plant.x, (place - number - 0.5 - 0.3 * (luck - 0.5)) * r.plant.y)) / size;
  // Leaves stick out here and there.
  bush += 0.2 * sin(xz.x * 43.0 + luck * 9.0) * sin(xz.y * 47.0 + luck * 5.0);
  return vec3(max(ridge, tall * (0.7 + 0.5 * luck) * sqrt(max(1.0 - bush * bush, 0.0))), bush, luck);
}
/** Where to read a pattern, so that it climbs with the leaves and does not smear down their sides. */
vec2 leafAt(vec2 xz, vec3 v, float height) { return xz + normalize(v.xz + 1e-4) * height; }
/** A bed with ridges and plants. v: from the eye; dx, dy: how far the place moves per pixel. */
Bed bedAt(Cover c, vec2 xz, vec3 v, vec2 dx, vec2 dy, vec3 grain, float slow) {
  Rows r;
  r.crop = clamp(int(c.crop), 0, 7);
  r.plant = YARD_PLANTS[r.crop];
  r.across = vec2(cos(c.turn), sin(c.turn));
  r.along = vec2(-r.across.y, r.across.x);
  r.phase = c.phase;
  r.seed = c.seed;
  float rowPixel = (abs(dot(dx, r.across)) + abs(dot(dy, r.across))) / r.plant.x;
  float stepPixel = (abs(dot(dx, r.along)) + abs(dot(dy, r.along))) / r.plant.y;
  float rows = 1.0 - smoothstep(0.22, 0.6, rowPixel);
  float steps = 1.0 - smoothstep(0.3, 0.8, stepPixel);
  float tall = YARD_TALL[r.crop];
#ifndef LEAN
  // Near the eye the ray goes on below the top of the leaves until it meets a bush or the soil.
  if (rows > 0.0 && dot(v, v) < 1600.0) {
    float high = max(tall * 1.2, r.plant.w);
    vec2 slide = v.xz / max(-v.y, 0.05) * high;
    // From low down the ray would cross many rows: the bed gets flatter instead.
    float press = min(1.0, 1.6 / max(length(slide), 0.01)) * (1.0 - smoothstep(24.0, 40.0, length(v)));
    slide *= press;
    vec2 from = xz - slide;
    float before = 0.0;
    float t = 0.0;
    for (int i = 1; i <= 9; i++) {
      t = float(i) / 9.0;
      float under = plantAt(r, from + slide * t, tall).x / high - (1.0 - t);
      if (under > 0.0) { t -= under / max(under - before, 0.001) / 9.0; break; }
      before = under;
    }
    xz = from + slide * t;
  }
#endif
  vec3 here = plantAt(r, xz, tall);
  float row = dot(xz, r.across) / r.plant.x - r.phase;
  float side = fract(row) - 0.5;            // -0.5..0.5 across one row
  float ridge = 0.5 + 0.5 * cos(side * 6.2832);
  Bed bed;
  // Dry crumbs on the ridge, damp soil in the furrow.
  vec3 soil = grain * YARD_SOIL * mix(1.0, 0.72 + 0.56 * ridge, rows) * (0.85 + 0.3 * slow);
  bed.bend = r.across * (3.1416 * sin(side * 6.2832) * r.plant.w / r.plant.x * rows);
  bed.shade = mix(1.0, 0.7 + 0.3 * ridge, rows);
  bed.colour = soil;
  if (r.plant.z <= 0.0) return bed;

  vec3 leaves = YARD_LEAVES[r.crop];
  float mean = clamp(c.leaf / max(c.bed, 0.05), 0.0, 1.0);
  float luck = here.z;
  float ragged = noise(leafAt(xz, v, here.x) * 21.0) - 0.5;
  float lined = abs(side) * r.plant.x / (r.plant.z * 0.85);
  float bush = mix(lined, here.y, steps);
  float edge = 0.1 + rowPixel;
  float leaf = mix(mean, 1.0 - smoothstep(1.0 - edge, 1.0 + edge, bush + ragged * 0.75), rows);
  float dome = clamp(1.0 - bush * bush, 0.0, 1.0);
  vec2 leafUv = leafAt(xz, v, here.x) * 1.7;
  vec3 blades = textureGrad(uColours, vec3(leafUv, SCAN_GRASS_WILD.x), dx * 1.7, dy * 1.7).rgb
    / MEAN_GRASS_WILD;
  vec3 green = leaves * mix(vec3(1.0), blades, 0.55) * (0.85 + 0.3 * luck * steps)
    * mix(1.0, 0.62 + 0.52 * dome, rows);
  if (r.crop == 7) {
    // Marigolds, asters, phlox: one colour per clump.
    vec2 cell = floor(xz * 11.0);
    float bloom = hash21(cell) * (1.0 - smoothstep(0.3, 0.5, length(fract(xz * 11.0) - 0.5)));
    float pick = hash21(vec2(floor(dot(xz, r.along) * 0.9), floor(row) + floor(c.seed * 37.0)));
    vec3 petals = pick < 0.35 ? vec3(0.55, 0.22, 0.02) : pick < 0.6 ? vec3(0.5, 0.05, 0.08)
      : pick < 0.8 ? vec3(0.34, 0.1, 0.38) : vec3(0.62, 0.56, 0.46);
    green = mix(green, petals, mix(0.18, step(0.55, bloom), 1.0 - smoothstep(0.02, 0.07, length(dy))));
  }
  // The soil beside a bush lies in its shade.
  bed.colour = mix(soil * mix(1.0, smoothstep(0.8, 1.6, bush) * 0.5 + 0.5, rows), green, leaf);
  vec2 away = r.across * (side * r.plant.x / r.plant.z);
  bed.bend = mix(bed.bend, away * 0.9 + vec2(ragged, noise(xz.yx * 27.0) - 0.5) * 1.1, leaf * rows);
  bed.shade = mix(bed.shade, mix(1.0, 0.55 + 0.45 * dome, rows), leaf);
  return bed;
}

/** Scan of a surface at uv, brought to an average of 1. */
vec3 scanOver(vec2 scan, vec3 mean, vec2 uv, vec2 dx, vec2 dy) {
  return textureGrad(uColours, vec3(uv * scan.y, scan.x), dx * scan.y, dy * scan.y).rgb / mean;
}

/**
 * Lays earth, beds and hard ground over the finished lawn in s and returns the share of it that is
 * gone. P: place in the world, eye: metres to the eye.
 */
float layCover(inout Surface s, vec3 P, float eye) {
  vec2 xz = P.xz;
  vec2 dx = dFdx(vPlace.xz);
  vec2 dy = dFdy(vPlace.xz);
  // Flat views stretch a pixel: the mean of both sides keeps borders sharp across the view.
  float pixel = sqrt(max(length(dx) * length(dy), 1e-8));
  Cover c = coverWide(xz, pixel);
  // Ragged edges reach out to a quarter of the ramp, clean ones to its middle.
  if (max(c.earth * 2.0, max(c.bed, c.hard)) < 0.2 && eye < uCover[0].w * 0.3) return 0.0;
  if (c.earth + c.bed + c.hard < 0.02) return 0.0;

  // The map holds distances to borders: cut them clean, but not cleaner than a pixel.
  float level = smoothstep(0.3, 0.8, distance(xz, uEye.xz) / max(uCover[0].w, 1.0));
  float soft = mix(clamp(pixel * 0.5, 0.05, 0.5), 0.5, level);
  float slow = noise(xz * 0.9);
#ifdef LEAN
  float fray = (slow - 0.5) * (1.0 - level);
#else
  float fine = pixel < 0.12 ? noise(xz * 4.7) - 0.5 : 0.0;
  float fray = ((slow - 0.5) * 0.9 + fine * 0.6) * (1.0 - level);
#endif
  float loose = c.hardKind == 1.0 ? 0.3 : 0.05;
  // From far away the map holds shares, not borders.
  float hard = mix(smoothstep(0.5 - soft, 0.5 + soft, c.hard + fray * loose), c.hard, level);
  float bed = mix(smoothstep(0.5 - soft, 0.5 + soft, c.bed + fray * 0.16), c.bed, level) * (1.0 - hard);
  float ragged = min(soft * 2.0, 0.5);
  float earth = mix(smoothstep(0.5 - ragged, 0.5 + ragged, c.earth + fray * 0.62), c.earth, level)
    * (1.0 - hard) * (1.0 - bed);
  float all = earth + bed + hard;
  if (all < 0.004) return 0.0;

  // Only what covers most of the pixel is read from a scan; the rest adds its average.
  bool bedFirst = bed >= max(earth, hard);
  bool hardFirst = !bedFirst && hard >= earth;
  vec2 across = vec2(cos(c.turn), sin(c.turn));
  mat2 turned = mat2(across.x, -across.y, across.y, across.x);
  vec2 scan = SCAN_DIRT_PATH;
  vec3 mean = MEAN_DIRT_PATH;
  vec3 earthTone = YARD_TRODDEN;
  float sand = mix(smoothstep(0.5 - soft, 0.5 + soft, c.leaf + fray * 0.12), c.leaf / max(c.earth, 0.05), level);
  sand = clamp(sand, 0.0, 1.0) * step(c.bed, 0.4);
  if (c.earthKind == 2.0) { scan = SCAN_DIRT_ROAD; mean = MEAN_DIRT_ROAD; earthTone = YARD_TRACK; }
  if (sand > 0.5) { scan = SCAN_SAND; mean = MEAN_SAND; }
  earthTone = mix(earthTone, YARD_PIT_SAND, sand);
  vec3 hardTone = YARD_CONCRETE;
  if (bedFirst) { scan = SCAN_SOIL_GARDEN; mean = MEAN_SOIL_GARDEN; }
  if (c.hardKind == 1.0) hardTone = vec3(0.2, 0.182, 0.155);
  else if (c.hardKind == 2.0) hardTone = MEAN_PAVING_SLABS;
  else if (c.hardKind == 3.0) hardTone = MEAN_ASPHALT_OLD;
  if (hardFirst) {
    if (c.hardKind == 1.0) { scan = SCAN_GRAVEL; mean = MEAN_GRAVEL; }
    else if (c.hardKind == 2.0) { scan = SCAN_PAVING_SLABS; mean = MEAN_PAVING_SLABS; }
    else if (c.hardKind == 3.0) { scan = SCAN_ASPHALT_OLD; mean = MEAN_ASPHALT_OLD; }
    else { scan = SCAN_CONCRETE_GROUND; mean = MEAN_CONCRETE_GROUND; }
  }
  vec2 uv = hardFirst ? turned * xz : xz;
  vec2 ux = hardFirst ? turned * dx : dx;
  vec2 uy = hardFirst ? turned * dy : dy;
  // From afar a scan is its average, and that is one.
  vec3 grain = pixel < 0.4 && all > 0.03 ? scanOver(scan, mean, uv, ux, uy) : vec3(1.0);

  vec3 earthColour = earthTone * (0.86 + 0.28 * slow);
  vec3 hardColour = hardTone * (0.92 + 0.16 * slow);
  Bed garden = Bed(mix(YARD_SOIL, YARD_ANY_LEAF, clamp(c.leaf / max(c.bed, 0.05), 0.0, 1.0)), vec2(0.0), 1.0);
  if (bed > 0.0 && c.crop >= 0.0) garden = bedAt(c, xz, vPlace, dx, dy, bedFirst ? grain : vec3(1.0), slow);
  if (hardFirst) hardColour *= grain;
  else if (!bedFirst) earthColour *= grain;

  s.albedo = s.albedo * (1.0 - all) + earthColour * earth + garden.colour * bed + hardColour * hard;
  s.shade = mix(s.shade, 1.0, all) * mix(1.0, garden.shade, bed);
  s.normal = normalize(mix(s.normal, normalize(vNormal), all) + vec3(garden.bend.x, 0.0, garden.bend.y) * bed);
  s.rough = mix(s.rough, 0.92, all);
#ifndef LEAN
  if (eye < uMisc.y && all > 0.1) {
    // Only the normal: the array has no other channels to rely on.
    vec2 relief = textureGrad(uReliefs, vec3(uv * scan.y, scan.x), ux * scan.y, uy * scan.y).rg;
    vec2 bend = (relief * 2.0 - 1.0) * all * (1.0 - smoothstep(uMisc.y * 0.6, uMisc.y, eye));
    if (hardFirst) bend = bend * turned;
    s.normal = normalize(s.normal + vec3(bend.x, 0.0, bend.y));
  }
#endif
  return all;
}
`;
