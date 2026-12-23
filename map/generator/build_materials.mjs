// Compile the operator's nine 2720x1530 material sheets for UV-mapped meshes.
// Coordinates are pixels from the upper left, exclusive right and bottom.
// Use the colour swatches only. The illustrated normal/roughness panels are
// not registered to these texels, and the UV examples include printed labels.
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const sources = join(import.meta.dirname, "../refs/materials");
const out = process.argv[2];
if (!out) throw new Error("usage: bun build_materials.mjs <output directory>");
await mkdir(out, { recursive: true });

// Albedo quadrants of a sheet (measured: wall 1372..2036 x 844..1146, detail 2044..2716 x 1154..1455).
// Every crop stays at least MARGIN px inside its quadrant: the border blends into the normal map (OKH-G2, D9).
const MARGIN = 8;
const wallQuadrant = [1372, 844, 2036, 1146];
const detailQuadrant = [2044, 1154, 2716, 1455];
const inset = ([l, t, r, b]) => [
  l + MARGIN,
  t + MARGIN,
  r - MARGIN,
  b - MARGIN,
];
const wall = inset(wallQuadrant);
const detail = inset(detailQuadrant);
const materials = [
  ["brick-red", "red-block", [1390, 856, 1824, 1089], 384, 192],
  ["brick-white", "white-block", [1390, 856, 1824, 1089], 384, 192],
  ["panel-gray", "panel-high", [1702, 982, 1858, 1138], 256, 256],
  ["panel-low", "panel-low", [1533, 852, 1684, 1003], 256, 256],
  ["school-bands", "school", wall],
  ["green-plinth", "school", detail],
  ["brick-frieze", "white-block", detail],
  ["balcony", "red-block", detail],
  ["paving", "modern", detail],
  ["roof-slate", "silicate", detail],
  ["sheet-green", "red-house", [2388, 1162, 2708, 1447], 320, 300],
  ["blue-wood", "blue-house", [2052, 1162, 2452, 1447], 400, 300],
  ["blue-door", "blue-house", [2464, 1162, 2708, 1447], 224, 300],
  ["silicate-trim", "silicate", wall],
  ["red-brick", "red-house", wall],
  ["white-blue", "blue-house", wall],
  ["modern-2000s", "modern", wall],
];

function quadrantOf(box) {
  const [x, y, right, bottom] = box;
  return [wallQuadrant, detailQuadrant].find(
    ([l, t, r, b]) => x >= l && right <= r && y >= t && bottom <= b,
  );
}

for (const [
  name,
  sheet,
  [x, y, right, bottom],
  width = 640,
  height = 288,
] of materials) {
  const quadrant = quadrantOf([x, y, right, bottom]);
  if (!quadrant)
    throw new Error(name + ": crop is outside the albedo quadrants");
  const [ql, qt, qr, qb] = quadrant;
  if (
    x - ql < MARGIN ||
    y - qt < MARGIN ||
    qr - right < MARGIN ||
    qb - bottom < MARGIN
  )
    throw new Error(
      name + ": crop is closer than " + MARGIN + " px to the quadrant edge",
    );
  const src = sharp(join(sources, sheet + ".jpg"));
  const meta = await src.metadata();
  if (meta.width !== 2720 || meta.height !== 1530)
    throw new Error(sheet + ": invalid UV layout");
  await src
    .extract({ left: x, top: y, width: right - x, height: bottom - y })
    .resize(width, height, { fit: "fill" })
    .jpeg({ quality: 90, mozjpeg: true, chromaSubsampling: "4:4:4" })
    .toFile(join(out, name + ".jpg"));
}

// Repeat the wall sample in metre space at the private-house atlas density.
// A 10 m front and an 8 m end share the same brick size.
for (const type of [
  "silicate-trim",
  "red-brick",
  "white-blue",
  "modern-2000s",
]) {
  const tile = await sharp(join(out, type + ".jpg"))
    .resize(128, 56, { fit: "fill" })
    .png()
    .toBuffer();
  for (const width of [320, 256]) {
    await sharp({
      create: { width, height: 123, channels: 3, background: "#ffffff" },
    })
      .composite([{ input: tile, tile: true, gravity: "northwest" }])
      .removeAlpha()
      .png()
      .toFile(join(out, type + "-" + width + ".png"));
  }
}
