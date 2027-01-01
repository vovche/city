#!/usr/bin/env bun
// Split the Okhtyrka world GLB into spatial tiles and compress each with meshopt.
//   bun map/generator/tile_world.mjs --input <world.glb> --out <dir> [--grid 10] [--spawn-from <world.json>]
//        [--far] [--span 4600] [--budget low|medium|off] [--check] [--only 5_5,5_6]
//   --budget (default low) makes docs/budgets.json `tiers.<tier>.tileNearBytesMax/tileNearTrianglesMax` a tiler rule:
//        a near tile over the limit is shrunk by levers in order (1. brick/panel textures -> JPEG,
//        2. props only, lockBorder: car_/tree_/balcony_/awning_/sign_ at ratio 0.5 -> 0.35 -> 0.2).
//        Facades, kit, windows, doors, landmarks, roads, ground and JPEG textures are never simplified.
//        `off` reproduces the pre-budget output byte for byte. --check enforces the same limits.
//   Shared textures (atlases, brick/panel, house facades, ground detail) are written once to `<out>/atlases/<sha256[0:16]>.<ext>`
//        and referenced from every tile GLB by relative URI (OKH-W2-B4); `--embed-atlases` keeps the old self-contained tiles.
//   --relief-dir <dir> copies <dir>/<atlas>-nha.webp (OKH-W3-B1 facade relief) next to each shared facade atlas as
//        `atlases/<atlas sha>-nha.webp`; the client derives that URL from the atlas URL.
//   --no-merge keeps one mesh per source node; by default pieces of one material in a tile become one mesh (OKH-W3-G7).
//   --far also writes `okhtyrka-<id>-far.glb`: no small props, simplified geometry, light textures
//        (JPEG textures 512 px q72, atlases/ground detail ≤256 px lossy WebP q72), manifest `far`.
//        Tree crowns become impostors (see FAR_CANOPY): meshoptimizer cannot shrink a crown cone.
import { BufferUtils, Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { cloneDocument, dedup, meshopt, prune, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_WORLD_ID = 'osm-okhtyrka-22';
const DEFAULT_SPAN = 4600;

/** Cache-busting id from world.version next to the package; falls back for old packages. */
function readWorldId(spawnFrom) {
  try {
    const text = readFileSync(join(dirname(resolve(spawnFrom)), 'world.version'), 'utf8').trim();
    return text.slice(0, 24) || DEFAULT_WORLD_ID;
  } catch {
    return DEFAULT_WORLD_ID;
  }
}

function parseArgs(argv) {
  // OKH-G3 (D22): the city grid is 10 x 920 m over +-4600 m; tiles must share its lines, so --span 0 (world bounds) is opt-in.
  const a = { grid: 10, check: false, span: DEFAULT_SPAN };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--input') a.input = argv[++i];
    else if (k === '--out') a.out = argv[++i];
    else if (k === '--grid') a.grid = Number(argv[++i]);
    else if (k === '--spawn-from') a.spawnFrom = argv[++i];
    else if (k === '--span') a.span = Number(argv[++i]);
    else if (k === '--only') a.only = new Set(argv[++i].split(','));
    else if (k === '--far') a.far = true;
    else if (k === '--embed-atlases') a.embedAtlases = true;
    else if (k === '--no-merge') a.noMerge = true;
    else if (k === '--relief-dir') a.reliefDir = argv[++i];
    else if (k === '--check') a.check = true;
    else if (k === '--budget') a.budget = argv[++i];
    else throw new Error(`unknown argument ${k}`);
  }
  if (!a.input || !a.out) throw new Error('usage: tile_world.mjs --input <world.glb> --out <dir> [--grid 10] [--spawn-from <world.json>] [--check]');
  if (!Number.isInteger(a.grid) || a.grid < 1) throw new Error('--grid must be a positive integer');
  a.budget ??= 'low';
  if (!['low', 'medium', 'off'].includes(a.budget)) throw new Error('--budget must be low, medium or off');
  a.spawnFrom ??= join(dirname(resolve(a.input)), 'world.json');
  return a;
}

async function makeIO() {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
}

/** Tile budget from docs/budgets.json (single source of the numbers); null for `off`. */
function readTier(name) {
  if (name === 'off') return null;
  const own = process.env.WORLD_ROOT && resolve(process.env.WORLD_ROOT, 'map/budgets.json');
  const file = own && existsSync(own) ? own : resolve(dirname(fileURLToPath(import.meta.url)), '../../../../world/map/budgets.json');
  const tier = JSON.parse(readFileSync(file, 'utf8')).tiers?.[name];
  if (!tier || !tier.tileNearBytesMax || !tier.tileNearTrianglesMax) throw new Error(`docs/budgets.json: no tiers.${name} tile limits`);
  return { name, bytes: tier.tileNearBytesMax, triangles: tier.tileNearTrianglesMax };
}

/**
 * Panel-9 hero buildings (assets/panel9/*) ship only their LOD in tiles (node
 * `hero_lod_<id>`, ~3.5k triangles) since the panel9-lod step: the full model is a
 * separate lazy file (heroes.json), so no tile needs a budget exception any more --
 * every tile, hero tiles included, must fit the plain tier caps.
 */

/** Only these may be simplified to fit a budget; everything else keeps every triangle. */
const PROP_SIMPLIFY = /^(car_|tree_|foliage_tree|balcony_|awning_|sign_)/;
const PROP_RATIOS = [0.5, 0.35, 0.2];
/** Absolute simplification error (m); meshoptimizer wants it relative to the primitive extent. */
const PROP_ERROR_M = 0.3;
/** Far LOD (OKH-G3, D18): ratio and absolute error for every primitive that survives FAR_SKIP. */
const FAR_RATIO = 0.35;
const FAR_ERROR_M = 1;
/**
 * Solid/detail ground floors keep their near tessellation in far tiles. Their source
 * triangles are one flat 33 m terrain grid (540 m² each); far simplification merges
 * coplanar cells into single facets of up to ~15 600 m² (measured stage2 far tiles,
 * green_forest max, vs 652 m² near), which reads from a high overview as large flat
 * green patches. Terrain triangles may still merge where the ground material interpolates across them.
 */
const FAR_KEEP_GROUND = /^(green_|ground_)/;
/**
 * Far tree impostors. Meshoptimizer cannot shrink a crown: every crown is a tiny disconnected
 * cone/octahedron whose base ring is a locked border, so FAR_RATIO removed <2% of canopy
 * triangles (tree_canopy_a 674k near -> 663k far in the additions package). Instead each crown
 * cluster becomes one flat-shaded 7-side cone (or an 8-triangle diamond for octahedron crowns),
 * sized from the cluster bounding box and kept in the source canopy material, so no new
 * texture is needed; the facet counts match the source crowns (7-side cones, 4-point
 * octahedra) so a silhouette shades like a crown instead of one flat triangle. The cone base
 * sits on the cluster's own trunk base (trunks are FAR_SKIP, so bbox.miny alone would float).
 * Big forest-canopy cones (already 3-4 triangles) are merged one per
 * FAR_CANOPY_GRID_M cell; the far tile is only seen from beyond the near radius.
 */
const FAR_CANOPY = /^tree_canopy_[a-z]$/;
/**
 * Photo-card crowns (`foliage_tree`, crossed planes + caps): in far they become the same
 * cone impostors, in a `tree_canopy_*` material picked by the atlas cell the component's
 * UV falls in (cell order = foliage_atlas.KINDS). Without this, far tiles would keep every
 * card plane (10-12 tris/tree) and the far budget would grow with every planted tree.
 */
const FOLIAGE_MATERIAL = 'foliage_tree';
const FOLIAGE_KINDS = ['spruce', 'oak', 'poplar', 'birch', 'linden', 'pine', 'apple', 'chestnut'];
const FOLIAGE_FAR_MATERIAL = {
  spruce: 'tree_canopy_b', pine: 'tree_canopy_b', oak: 'tree_canopy_a', chestnut: 'tree_canopy_a',
  linden: 'tree_canopy_a', birch: 'tree_canopy_d', poplar: 'tree_canopy_c', apple: 'tree_canopy_e',
};
const FAR_CANOPY_GRID_M = 24;
const FAR_CANOPY_BIG_RADIUS_M = 4;
const FAR_CANOPY_BIG_MIN_HEIGHT_M = 4;
const FAR_CANOPY_LINK_M = 3.2;
const FAR_CANOPY_MAX_DIAMETER_M = 9;
/** Impostor pieces per tile, built once from the whole source in `build` (null on the near path). */
let farCanopyByTile = null;

const mb = (n) => (n / 1048576).toFixed(2);

/**
 * City-kit facades: material -> the texture a near tile must keep. TileWorld only copies, so a near tile that
 * has kit primitives without `TEXCOORD_0` or without the texture renders blank facades; `--check` rejects it.
 */
const KIT_TEXTURES = new Map([
  ['house_facade_tex', 'house-facades'],   // WT-134: generated private houses
  ['kit_atlas', 'kit-atlas'], ['brick_red_tex', 'brick-red'], ['brick_white_tex', 'brick-white'], ['panel_gray_tex', 'panel-gray'],
  // Tint variants (*_b/_c, build_data.block_tint_variant) reuse the base tile texture.
  ['brick_red_tex_b', 'brick-red'], ['brick_red_tex_c', 'brick-red'],
  ['brick_white_tex_b', 'brick-white'],
  ['panel_gray_tex_b', 'panel-gray'], ['panel_gray_tex_c', 'panel-gray'],
]);
const isKit = (material) => KIT_TEXTURES.has(material?.getName?.());
// WT-134: far tiles draw the generated houses in the plain silicate wall colour; the facade atlas
// (and its UV) would otherwise be carried by every far tile with such a house.
const FLAT_FACADE = 'house_brick_white';

/** Near-tile kit facts for the report and the check: `{ primitives, noUv, textures, missing }`; null when no kit primitive. */
function inspectKit(doc) {
  let primitives = 0, noUv = 0;
  const textures = new Set();
  const missing = new Set();
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const mat = p.getMaterial();
    if (!isKit(mat)) continue;
    primitives++;
    if (!p.getAttribute('TEXCOORD_0')) noUv++;
    const tex = mat.getBaseColorTexture();
    if (tex) textures.add(tex.getName() || tex.getImage().getName() || '(unnamed)');
    if (!tex || `${tex.getName() || tex.getImage().getName()}` !== KIT_TEXTURES.get(mat.getName())) {
      missing.add(`${mat.getName()}->${tex ? tex.getName() || tex.getImage().getName() : 'none'} (want ${KIT_TEXTURES.get(mat.getName())})`);
    }
  }
  if (!primitives) return null;
  return { primitives, noUv, textures: [...textures].sort(), missing: [...missing].sort() };
}

/** Extract plain typed arrays for every node's primitive and assign each triangle to a tile. */
function extractSource(doc, geo) {
  const meshes = [];
  const crossing = new Set();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const tag = node.getExtras().nb3Site;
    const pose = typeof tag === 'string' && /^static\/okhtyrka\/nb3\/(house|station)\/(-?\d+)\/-?\d+\/(-?\d+)\/-?\d+$/.exec(tag);
    const site = pose ? tag : null;
    const siteTile = site && geo.tileIndex(Number(pose[2]) / 100, Number(pose[3]) / 100);
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) throw new Error(`${node.getName()}: only TRIANGLES primitives are supported`);
      const pos = prim.getAttribute('POSITION');
      const nrm = prim.getAttribute('NORMAL');
      const uv = prim.getAttribute('TEXCOORD_0');
      const idxAcc = prim.getIndices();
      const P = pos.getArray();
      // A crossing site stays ordinary in every tile, including disjoint roof/prop nodes.
      if (site) {
        for (let i = 0; i < P.length; i += 3) {
          if (geo.tileIndex(P[i], P[i + 2]) !== siteTile) {
            crossing.add(site);
            break;
          }
        }
      }
      const idx = idxAcc ? idxAcc.getArray() : Uint32Array.from({ length: pos.getCount() }, (_, i) => i);
      const triCount = idx.length / 3;
      const tileOf = new Uint16Array(triCount);
      for (let t = 0; t < triCount; t++) {
        const a = idx[3 * t] * 3, b = idx[3 * t + 1] * 3, c = idx[3 * t + 2] * 3;
        const cx = (P[a] + P[b] + P[c]) / 3;
        const cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
        tileOf[t] = geo.tileIndex(cx, cz);
      }
      meshes.push({
        name: node.getName(), meshName: mesh.getName(), site, material: prim.getMaterial(),
        P, N: nrm?.getArray() ?? null, UV: uv?.getArray() ?? null, idx, triCount, tileOf,
        vertexCount: pos.getCount(),
      });
    }
  }
  for (const m of meshes) if (crossing.has(m.site)) m.site = null;
  return meshes;
}

function makeGeometry(grid, bounds) {
  const [ox, oz] = [bounds.min[0], bounds.min[2]];
  const size = (bounds.max[0] - bounds.min[0]) / grid;
  const sizeZ = (bounds.max[2] - bounds.min[2]) / grid;
  if (Math.abs(size - sizeZ) > 1e-6) throw new Error('world bounds are not square');
  const clamp = (v) => Math.min(grid - 1, Math.max(0, v));
  return {
    grid, size, origin: [ox, oz],
    // tile index = i * grid + j; i along x (east), j along z (south)
    tileIndex: (x, z) => clamp(Math.floor((x - ox) / size)) * grid + clamp(Math.floor((z - oz) / size)),
    id: (t) => `${Math.floor(t / grid)}_${t % grid}`,
    centre: (t) => [ox + (Math.floor(t / grid) + 0.5) * size, oz + ((t % grid) + 0.5) * size],
  };
}

/** `span` (half-size, m) overrides world.json bounds so tiles line up with the 920 m city grid (±4600). */
function readBounds(worldJson, span) {
  const w = JSON.parse(readFileSync(worldJson, 'utf8'));
  const bounds = span ? { min: [-span, w.bounds.min[1], -span], max: [span, w.bounds.max[1], span] } : w.bounds;
  return { bounds, spawn: w.spawn, triangles: w.render?.triangles };
}

/**
 * The shared atlases (street/sign) are embedded in every tile that uses them, so PNG -> lossless WebP saves
 * ~1 MB per tile (lossy q90 is larger than the palette-like PNG, so lossless is used). JPEG textures stay untouched.
 */
const groundJpegCache = new Map();

async function recompressAtlases(doc) {
  let ext = null;
  for (const tex of doc.getRoot().listTextures()) {
    if (/^ground-/.test(tex.getName()) && tex.getMimeType() === 'image/png') {
      // Seamless ground/street tiles (detail noise, asphalt, paving, dirt): JPEG is much smaller
      // than PNG and the shared copy lives once in atlases/. Cached by content: the source
      // document carries the same image once per material and again in every far tile build.
      const src = Buffer.from(tex.getImage());
      const key = createHash('sha1').update(src).digest('hex');
      let jpg = groundJpegCache.get(key);
      if (!jpg) {
        jpg = new Uint8Array(await sharp(src).jpeg({ quality: 85, mozjpeg: true }).toBuffer());
        groundJpegCache.set(key, jpg);
      }
      tex.setImage(jpg).setMimeType('image/jpeg');
      continue;
    }
    if (!/atlas/.test(tex.getName()) || tex.getMimeType() !== 'image/png') continue;
    const webp = await sharp(Buffer.from(tex.getImage())).webp({ lossless: true, effort: 4 }).toBuffer();
    tex.setImage(new Uint8Array(webp)).setMimeType('image/webp');
    ext ??= doc.createExtension(EXTTextureWebP).setRequired(true);
  }
}

// OKH-W2-B4 (B4 + D21): identical textures live once in `atlases/`, not in each of the ~40 tiles.
const SHARED_TEXTURE = /atlas|^brick-|^panel-|^house-facades|^roof-|^fence-|^river-|^ground-/;
const ATLAS_DIR = 'atlases';
const MIME_EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
/** relative uri -> bytes; filled while tiles are built, flushed by `build`. */
const sharedAtlases = new Map();
let embedAtlases = false;
/** OKH-W3-G7: one mesh per material and tile (`--no-merge` keeps one mesh per source node). */
let mergeMeshes = true;
/** OKH-W3-B1: atlases with an analytic relief map, and where those maps live. */
const RELIEF_ATLASES = new Set(['house-facades', 'kit-atlas']);
let reliefDir = null;
/** relative uri -> bytes of `<atlas sha>-nha.webp`. */
const sharedReliefs = new Map();

/**
 * GLB with shared textures as external URIs. glTF-Transform cannot do that itself (GLB mode embeds every
 * image), so the shared images are hidden from the writer, the JSON gets their `uri`, and the GLB is packed here.
 */
async function writeTileGlb(io, doc) {
  if (embedAtlases) return io.writeBinary(doc);
  const textures = doc.getRoot().listTextures();
  const external = new Map();
  for (const [index, tex] of textures.entries()) {
    const image = tex.getImage();
    const ext = MIME_EXT[tex.getMimeType()];
    if (!image || !ext || !SHARED_TEXTURE.test(tex.getName())) continue;
    const uri = `${ATLAS_DIR}/${createHash('sha256').update(image).digest('hex').slice(0, 16)}.${ext}`;
    sharedAtlases.set(uri, image);
    const reliefPath = reliefDir && RELIEF_ATLASES.has(tex.getName()) ? join(reliefDir, `${tex.getName()}-nha.webp`) : null;
    if (reliefPath && existsSync(reliefPath)) sharedReliefs.set(uri.replace(/\.[a-z0-9]+$/, '-nha.webp'), readFileSync(reliefPath));
    external.set(index, { tex, image, uri });
    tex.setImage(null);
  }
  const { json, resources } = await io.writeJSON(doc, { format: 'GLB' });
  for (const [index, { tex, image, uri }] of external) {
    json.images[index].uri = uri;
    tex.setImage(image);
  }
  const jsonChunkData = BufferUtils.pad(BufferUtils.encodeText(JSON.stringify(json)), 32);
  const jsonChunk = BufferUtils.concat([BufferUtils.toView(new Uint32Array([jsonChunkData.byteLength, 0x4e4f534a])), jsonChunkData]);
  const bin = Object.values(resources)[0];
  const binChunkData = bin?.byteLength ? BufferUtils.pad(bin, 0) : null;
  const binChunk = binChunkData && BufferUtils.concat([BufferUtils.toView(new Uint32Array([binChunkData.byteLength, 0x004e4942])), binChunkData]);
  const header = new Uint32Array([0x46546c67, 2, 12 + jsonChunk.byteLength + (binChunk?.byteLength ?? 0)]);
  return BufferUtils.concat([BufferUtils.toView(header), jsonChunk, ...(binChunk ? [binChunk] : [])]);
}

/** Writes the collected shared textures next to the tiles; returns the manifest list. */
function flushAtlases(outDir) {
  const dir = join(outDir, ATLAS_DIR);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const list = [];
  for (const [uri, bytes] of [...sharedAtlases].sort(([a], [b]) => (a < b ? -1 : 1))) {
    writeFileSync(join(outDir, uri), bytes);
    list.push({ uri, bytes: bytes.length });
  }
  for (const [uri, bytes] of sharedReliefs) writeFileSync(join(outDir, uri), bytes);
  return list;
}

/** Tiny props that are invisible past a few hundred metres; dropped from the far tile. */
// WT-134: house decoration (house_trim_, house_timber dormers, gas_pipe, firewood) is near only.
// house plinth and birch trunks are dropped like the other trunks (WT-134).
// Realism props, houses & river: street/bank-level details dropped from far tiles.
const FAR_SKIP = /^(grave_|house_trim_|house_plinth|house_timber|house_path|gas_pipe|firewood|window_|door_|chimney_|fence_|gate_|plate_|sign_|street_face$|lamp_|traffic_|bump_|bus_|train_window$|rail_sleeper$|tree_trunk$|tree_birch$|balcony_|awning_|shop_sign$|facade_trim$|metal_|car_|pole_|wire$|river_|pier_|bench_|bin_|path_river_|ground_wet_bank$|ground_sand$|ground_flowers$|green_meadow_|green_lawn$)/;

/**
 * Far tiles are only seen from a few hundred metres, so texture detail beyond 512 px (JPEG textures)
 * or 256 px (shared atlases, ground detail) is wasted bandwidth.
 * of a 0.7 MB far tile. Re-encodes are cached by image content because every far tile embeds the same
 * atlases; originals are kept when re-encoding would not be smaller.
 */
const farTextureCache = new Map();

async function shrinkFarTextures(doc) {
  let webpExt = null;
  for (const tex of doc.getRoot().listTextures()) {
    const name = tex.getName();
    const mime = tex.getMimeType();
    const src = Buffer.from(tex.getImage());
    const isGround = /^ground-/.test(name);
    const isAtlas = /atlas/.test(name);
    const isJpeg = !isGround && !isAtlas && (/^aerial_|terrain/.test(name) || /^\d+_\d+/.test(name) || mime === 'image/jpeg');
    if (!isJpeg && !isAtlas && !isGround) continue;

    const max = isJpeg ? 512 : 256;
    const key = `${name}|${mime}|${max}|${createHash('sha1').update(src).digest('hex')}`;
    let enc = farTextureCache.get(key);
    if (!enc) {
      // JPEG texture crops are square; atlases must keep their aspect ratio or the UV islands stretch.
      const resized = sharp(src).resize({
        width: max, height: max,
        fit: isJpeg ? 'fill' : 'inside',
        withoutEnlargement: true,
      });
      const bytes = isJpeg
        ? await resized.jpeg({ quality: 72, mozjpeg: true }).toBuffer()
        : await resized.webp({ quality: 72, effort: 4 }).toBuffer();
      enc = { bytes: new Uint8Array(bytes), mime: isJpeg ? 'image/jpeg' : 'image/webp' };
      farTextureCache.set(key, enc);
    }
    if (enc.bytes.length >= src.length) continue;
    tex.setImage(enc.bytes).setMimeType(enc.mime);
    if (enc.mime === 'image/webp') webpExt ??= doc.createExtension(EXTTextureWebP).setRequired(true);
  }
}

/**
 * Budget lever 1: opaque brick/panel PNGs (512 px, ~320 KB each, embedded in every tile that uses them)
 * become mozjpeg q85 (~10x smaller). Alpha textures and JPEG textures are untouched. Cached by content.
 */
const nearTextureCache = new Map();

async function shrinkNearTextures(doc) {
  for (const tex of doc.getRoot().listTextures()) {
    if (!/^(brick-|panel-|house-facades)/.test(tex.getName()) || tex.getMimeType() !== 'image/png') continue;
    const src = Buffer.from(tex.getImage());
    const key = createHash('sha1').update(src).digest('hex');
    let enc = nearTextureCache.get(key);
    if (enc === undefined) {
      const hasAlpha = (await sharp(src).metadata()).hasAlpha;
      enc = hasAlpha ? null : new Uint8Array(await sharp(src).jpeg({ quality: 85, mozjpeg: true }).toBuffer());
      nearTextureCache.set(key, enc);
    }
    if (!enc || enc.length >= src.length) continue;
    tex.setImage(enc).setMimeType('image/jpeg');
  }
}

/**
 * Simplify one tile-local prop primitive. Props are hard-edged (vertices are split per face), which meshoptimizer
 * treats as locked seams, so the topology is welded by position first. Each surviving corner then takes the original
 * vertex of its position whose normal best matches the triangle, so flat stays flat and smooth stays smooth.
 * Output vertex order is first use: deterministic.
 */
function simplifyProp(out, p, nn, uv, ratio, errorM = PROP_ERROR_M) {
  const nv = p.length / 3;
  const wmap = new Int32Array(nv);
  const ids = new Map();
  const members = [];
  const wposArr = [];
  for (let v = 0; v < nv; v++) {
    const key = `${p[3 * v]},${p[3 * v + 1]},${p[3 * v + 2]}`;
    let w = ids.get(key);
    if (w === undefined) { w = members.length; ids.set(key, w); members.push([]); wposArr.push(p[3 * v], p[3 * v + 1], p[3 * v + 2]); }
    members[w].push(v);
    wmap[v] = w;
  }
  const wpos = Float32Array.from(wposArr);
  const widx = Uint32Array.from(out, (v) => wmap[v]);
  const target = Math.max(3, Math.floor((widx.length / 3) * ratio) * 3);
  const scale = MeshoptSimplifier.getScale(wpos, 3) || 1;
  const [idx] = MeshoptSimplifier.simplify(widx, wpos, 3, target, errorM / scale, ['LockBorder']);
  const remap = new Int32Array(nv).fill(-1);
  const order = [];
  const o = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
    const ux = wpos[3 * b] - wpos[3 * a], uy = wpos[3 * b + 1] - wpos[3 * a + 1], uz = wpos[3 * b + 2] - wpos[3 * a + 2];
    const vx = wpos[3 * c] - wpos[3 * a], vy = wpos[3 * c + 1] - wpos[3 * a + 1], vz = wpos[3 * c + 2] - wpos[3 * a + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) {
      const list = members[idx[i + k]];
      let best = list[0];
      if (nn && list.length > 1) {
        let bd = -Infinity;
        for (const v of list) {
          const d = nn[3 * v] * fx + nn[3 * v + 1] * fy + nn[3 * v + 2] * fz;
          if (d > bd) { bd = d; best = v; }
        }
      }
      if (remap[best] < 0) { remap[best] = order.length; order.push(best); }
      o[i + k] = remap[best];
    }
  }
  const pick = (a, w) => {
    if (!a) return null;
    const r = new Float32Array(order.length * w);
    for (let i = 0; i < order.length; i++) for (let k = 0; k < w; k++) r[w * i + k] = a[w * order[i] + k];
    return r;
  };
  return { out: o, p: pick(p, 3), nn: pick(nn, 3), uv: pick(uv, 2) };
}

/** Welded connected components of one canopy mesh: a crown cone/octahedron is one component. */
function canopyComponents(mesh, matName) {
  const { P, idx } = mesh;
  const UV = mesh.UV ?? null;
  const nv = P.length / 3;
  const ids = new Map();
  const wpos = [];
  const wmap = new Int32Array(nv);
  for (let v = 0; v < nv; v++) {
    const key = `${P[3 * v]},${P[3 * v + 1]},${P[3 * v + 2]}`;
    let w = ids.get(key);
    if (w === undefined) { w = wpos.length / 3; ids.set(key, w); wpos.push(P[3 * v], P[3 * v + 1], P[3 * v + 2]); }
    wmap[v] = w;
  }
  const widx = Uint32Array.from(idx, (v) => wmap[v]);
  const nw = wpos.length / 3;
  const parent = new Int32Array(nw).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let i = 0; i < widx.length; i += 3) {
    const a = find(widx[i]);
    const b = find(widx[i + 1]);
    if (a !== b) parent[b] = a;
    const c = find(widx[i + 2]);
    if (a !== c) parent[c] = a;
  }
  const comps = [];
  const byRoot = new Map();
  const vertComp = new Int32Array(nw).fill(-1);
  for (let t = 0; t < widx.length / 3; t++) {
    const root = find(widx[3 * t]);
    let ci = byRoot.get(root);
    if (ci === undefined) {
      ci = comps.length;
      byRoot.set(root, ci);
      comps.push({ mat: matName, tris: 0, verts: [], minx: Infinity, maxx: -Infinity, miny: Infinity, maxy: -Infinity, minz: Infinity, maxz: -Infinity });
    }
    const c = comps[ci];
    c.tris++;
    if (UV && c.uvSample === undefined) c.uvSample = [UV[2 * idx[3 * t]], UV[2 * idx[3 * t] + 1]];
    for (let k = 0; k < 3; k++) {
      const v = widx[3 * t + k];
      if (vertComp[v] !== ci) { vertComp[v] = ci; c.verts.push(v); }
      const x = wpos[3 * v], y = wpos[3 * v + 1], z = wpos[3 * v + 2];
      if (x < c.minx) c.minx = x;
      if (x > c.maxx) c.maxx = x;
      if (y < c.miny) c.miny = y;
      if (y > c.maxy) c.maxy = y;
      if (z < c.minz) c.minz = z;
      if (z > c.maxz) c.maxz = z;
    }
  }
  for (const c of comps) {
    let atMin = 0, atMax = 0, atMid = 0;
    for (const v of c.verts) {
      const y = wpos[3 * v + 1];
      if (c.maxy - y < 0.01) atMax++;
      else if (y - c.miny < 0.01) atMin++;
      else atMid++;
    }
    // Octahedron crown: one bottom point, one top point, equator ring between; cones have the ring at the base.
    c.octa = atMin === 1 && atMax === 1 && atMid >= 3;
    if (c.uvSample) {
      const [u, v] = c.uvSample;
      const col = Math.min(3, Math.max(0, Math.floor(u * 4)));
      const row = Math.min(1, Math.max(0, Math.floor((1 - v) * 2)));
      c.foliageKind = FOLIAGE_KINDS[row * 4 + col];
    }
    delete c.uvSample;
    delete c.verts;
    c.cx = (c.minx + c.maxx) / 2;
    c.cz = (c.minz + c.maxz) / 2;
    c.r = Math.max(c.maxx - c.minx, c.maxz - c.minz) / 2;
  }
  return comps;
}

/**
 * Far canopy impostors for the whole world, grouped by tile and material. Clustering is global
 * (not per tile) so a crown crossing a tile border becomes one impostor, assigned to the tile
 * containing its centre. Big 3-4 triangle forest cones merge per grid cell; every other crown
 * cluster merges components whose centres are within FAR_CANOPY_LINK_M (the tiers/side crowns of
 * one tree) while the merged footprint stays under FAR_CANOPY_MAX_DIAMETER_M.
 */
function buildFarCanopy(meshes, geo) {
  const comps = [];
  const pieceNames = new Map();
  for (const m of meshes) {
    const matName = m.material?.getName() ?? '';
    if (!FAR_CANOPY.test(matName)) continue;
    if (!pieceNames.has(matName)) pieceNames.set(matName, { name: m.name, meshName: m.meshName });
  }
  for (const m of meshes) {
    const matName = m.material?.getName() ?? '';
    const isFoliage = matName === FOLIAGE_MATERIAL;
    if (!isFoliage && !FAR_CANOPY.test(matName)) continue;
    for (const c of canopyComponents(m, matName)) {
      if (isFoliage) {
        // Card planes/caps never join the 24 m forest merge; they cluster per tree below.
        c.foliage = true;
        const mapped = FOLIAGE_FAR_MATERIAL[c.foliageKind];
        c.mat = mapped && pieceNames.has(mapped) ? mapped : 'tree_canopy_a';
      }
      comps.push(c);
    }
  }
  // Ground level per impostor from its own trunk. Trunks are dropped from far tiles (FAR_SKIP),
  // so a cone emitted at bbox.miny floats: spruce/pine tiers start ~1.6-2 m above the ground and
  // forest-pine tiers at 0.27*height. Trunk boxes start at the terrain base, so the lowest trunk
  // base whose centre falls inside the cluster footprint is the ground the impostor must sit on.
  const trunkGrid = new Map();
  const TRUNK_CELL_M = 24;
  for (const m of meshes) {
    const matName = m.material?.getName() ?? '';
    if (matName !== 'tree_trunk' && matName !== 'tree_birch') continue;
    for (const c of canopyComponents(m, matName)) {
      const key = `${Math.floor(c.cx / TRUNK_CELL_M)},${Math.floor(c.cz / TRUNK_CELL_M)}`;
      const cell = trunkGrid.get(key);
      if (cell) cell.push(c);
      else trunkGrid.set(key, [c]);
    }
  }
  const groundAt = (bbox) => {
    const pad = 2;
    let best = null;
    for (let ix = Math.floor((bbox.minx - pad) / TRUNK_CELL_M); ix <= Math.floor((bbox.maxx + pad) / TRUNK_CELL_M); ix++) {
      for (let iz = Math.floor((bbox.minz - pad) / TRUNK_CELL_M); iz <= Math.floor((bbox.maxz + pad) / TRUNK_CELL_M); iz++) {
        for (const c of trunkGrid.get(`${ix},${iz}`) ?? []) {
          if (c.cx < bbox.minx - pad || c.cx > bbox.maxx + pad || c.cz < bbox.minz - pad || c.cz > bbox.maxz + pad) continue;
          if (best === null || c.miny < best) best = c.miny;
        }
      }
    }
    return best;
  };
  const accs = new Map();
  const accFor = (t, matName) => {
    const key = `${t}|${matName}`;
    let acc = accs.get(key);
    if (!acc) {
      acc = { t, matName, p: [], nn: [], idx: [] };
      accs.set(key, acc);
    }
    return acc;
  };
  const pushTri = (acc, a, b, c, cx, cz) => {
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    let vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const len = Math.hypot(fx, fy, fz);
    if (!len) return;
    const mx = (a[0] + b[0] + c[0]) / 3 - cx, mz = (a[2] + b[2] + c[2]) / 3 - cz;
    if (fx * mx + fz * mz < 0) { const t = b; b = c; c = t; fx = -fx; fy = -fy; fz = -fz; }
    const base = acc.p.length / 3;
    for (const v of [a, b, c]) acc.p.push(v[0], v[1], v[2]);
    for (let i = 0; i < 3; i++) acc.nn.push(fx / len, fy / len, fz / len);
    acc.idx.push(base, base + 1, base + 2);
  };
  const ring = (cx, cz, y, rx, rz, n = 3) => {
    const a0 = (Math.abs(Math.sin(cx * 0.1271 + cz * 0.3117) * 43758.5453) % 1) * Math.PI * 2;
    return Array.from({ length: n }, (_, i) => {
      const a = a0 + (i * Math.PI * 2) / n;
      return [cx + rx * Math.cos(a), y, cz + rz * Math.sin(a)];
    });
  };
  const pickMaterial = (tally) => [...tally.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  // Far impostors are only seen from beyond the near radius, where the species tint of the
  // light crowns (birch canopy_d, poplar canopy_c, linden/apple canopy_e) is unreadable: as
  // single cones they rendered as flat lime triangles on high overviews (measured on the
  // integrate overview along the river, 2026-12-15), while the additions far crowns they
  // replace are dark canopy_b cones. Far impostors therefore use the dark canopy materials.
  const FAR_CANOPY_DARK = { tree_canopy_c: 'tree_canopy_b', tree_canopy_d: 'tree_canopy_b', tree_canopy_e: 'tree_canopy_b' };
  const emit = (bbox, octa, sink, tally) => {
    let matName = pickMaterial(tally);
    const dark = FAR_CANOPY_DARK[matName];
    if (dark && pieceNames.has(dark)) matName = dark;
    const cx = (bbox.minx + bbox.maxx) / 2, cz = (bbox.minz + bbox.maxz) / 2;
    const acc = accFor(geo.tileIndex(cx, cz), matName);
    const rx = Math.max((bbox.maxx - bbox.minx) / 2, 0.01), rz = Math.max((bbox.maxz - bbox.minz) / 2, 0.01);
    const top = [cx, bbox.maxy, cz];
    const groundY = groundAt(bbox);
    // Impostor facet counts match the source crowns (7-sided cones, 4-point octahedra): the
    // original 3-sided cones rendered as single flat sunlit triangles ("mushrooms" along the
    // river on high overviews) because one face filled the whole silhouette.
    if (octa) {
      const pts = ring(cx, cz, (bbox.miny + bbox.maxy) / 2, rx, rz, 4);
      const bottom = [cx, groundY !== null ? Math.min(bbox.miny, groundY - 0.3) : bbox.miny, cz];
      for (let i = 0; i < 4; i++) {
        pushTri(acc, pts[i], pts[(i + 1) % 4], top, cx, cz);
        pushTri(acc, pts[(i + 1) % 4], pts[i], bottom, cx, cz);
      }
    } else {
      const pts = ring(cx, cz, groundY !== null ? groundY - 0.3 : bbox.miny - sink, rx, rz, 7);
      for (let i = 0; i < 7; i++) pushTri(acc, pts[i], pts[(i + 1) % 7], top, cx, cz);
    }
  };
  const bigs = new Map();
  const smalls = [];
  for (const c of comps) {
    if (!c.foliage && c.tris <= 4 && c.r >= FAR_CANOPY_BIG_RADIUS_M && c.maxy - c.miny >= FAR_CANOPY_BIG_MIN_HEIGHT_M) {
      const key = `${Math.floor(c.cx / FAR_CANOPY_GRID_M)},${Math.floor(c.cz / FAR_CANOPY_GRID_M)}`;
      let g = bigs.get(key);
      if (!g) {
        g = { minx: c.minx, maxx: c.maxx, miny: c.miny, maxy: c.maxy, minz: c.minz, maxz: c.maxz, tally: new Map() };
        bigs.set(key, g);
      }
      g.minx = Math.min(g.minx, c.minx); g.maxx = Math.max(g.maxx, c.maxx);
      g.miny = Math.min(g.miny, c.miny); g.maxy = Math.max(g.maxy, c.maxy);
      g.minz = Math.min(g.minz, c.minz); g.maxz = Math.max(g.maxz, c.maxz);
      g.tally.set(c.mat, (g.tally.get(c.mat) ?? 0) + c.tris);
    } else smalls.push(c);
  }
  for (const g of bigs.values()) emit(g, false, 0.5, g.tally);
  smalls.sort((a, b) => a.cx - b.cx || a.cz - b.cz || a.miny - b.miny || a.maxx - b.maxx || a.maxz - b.maxz || (a.mat < b.mat ? -1 : a.mat > b.mat ? 1 : 0));
  const CELL = 8;
  const buckets = new Map();
  const cellKey = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  const addBucket = (cl) => {
    const k = cellKey(cl.cx, cl.cz);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(cl);
    cl.bk = k;
  };
  const moveBucket = (cl) => {
    const nk = cellKey(cl.cx, cl.cz);
    if (nk === cl.bk) return;
    const arr = buckets.get(cl.bk);
    const i = arr.indexOf(cl);
    if (i >= 0) arr.splice(i, 1);
    addBucket(cl);
  };
  const clusters = [];
  for (const c of smalls) {
    let best = null, bd = Infinity;
    const gx = Math.floor(c.cx / CELL), gz = Math.floor(c.cz / CELL);
    for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iz = gz - 1; iz <= gz + 1; iz++) {
      const arr = buckets.get(`${ix},${iz}`);
      if (!arr) continue;
      for (const cl of arr) {
        const d = Math.hypot(c.cx - cl.cx, c.cz - cl.cz);
        if (d > FAR_CANOPY_LINK_M || d >= bd) continue;
        if (Math.max(cl.maxx, c.maxx) - Math.min(cl.minx, c.minx) > FAR_CANOPY_MAX_DIAMETER_M) continue;
        if (Math.max(cl.maxz, c.maxz) - Math.min(cl.minz, c.minz) > FAR_CANOPY_MAX_DIAMETER_M) continue;
        best = cl;
        bd = d;
      }
    }
    if (best) {
      if (c.octa) best.octa = true;
      best.tally.set(c.mat, (best.tally.get(c.mat) ?? 0) + c.tris);
      best.minx = Math.min(best.minx, c.minx); best.maxx = Math.max(best.maxx, c.maxx);
      best.miny = Math.min(best.miny, c.miny); best.maxy = Math.max(best.maxy, c.maxy);
      best.minz = Math.min(best.minz, c.minz); best.maxz = Math.max(best.maxz, c.maxz);
      best.cx = (best.minx + best.maxx) / 2;
      best.cz = (best.minz + best.maxz) / 2;
      moveBucket(best);
    } else {
      const cl = {
        cx: c.cx, cz: c.cz, minx: c.minx, maxx: c.maxx, miny: c.miny, maxy: c.maxy,
        minz: c.minz, maxz: c.maxz, octa: c.octa, tally: new Map([[c.mat, c.tris]]),
      };
      clusters.push(cl);
      addBucket(cl);
    }
  }
  for (const cl of clusters) emit(cl, cl.octa, 0, cl.tally);
  const byTile = Array.from({ length: geo.grid * geo.grid }, () => []);
  for (const acc of accs.values()) {
    if (!acc.idx.length) continue;
    byTile[acc.t].push({
      matName: acc.matName,
      ...pieceNames.get(acc.matName),
      idx: Uint32Array.from(acc.idx),
      p: Float32Array.from(acc.p),
      nn: Float32Array.from(acc.nn),
    });
  }
  return byTile;
}

async function buildTile(io, template, meshes, t, far = false, opt = {}) {
  const doc = cloneDocument(template);
  doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const buffer = doc.getRoot().listBuffers()[0];
  const scene = doc.getRoot().listScenes()[0] ?? doc.createScene();
  const matMap = new Map();
  const srcMats = template.getRoot().listMaterials();
  const dstMats = doc.getRoot().listMaterials();
  srcMats.forEach((m, i) => matMap.set(m, dstMats[i]));
  const flatFacade = srcMats.find((m) => m.getName() === FLAT_FACADE) ?? null;

  let triangles = 0;
  const pieces = [];
  const matIndex = new Map(dstMats.map((m, i) => [m, i]));
  for (const m of meshes) {
    const { triCount, tileOf, idx, P, N, UV } = m;
    if (far && FAR_SKIP.test(m.material?.getName?.() ?? '')) continue;
    // Far canopy comes from the global impostor set built in `build`; the source crowns are skipped here.
    if (far && farCanopyByTile && (FAR_CANOPY.test(m.material?.getName?.() ?? '') || m.material?.getName?.() === FOLIAGE_MATERIAL)) continue;
    let n = 0;
    for (let tr = 0; tr < triCount; tr++) if (tileOf[tr] === t) n++;
    if (!n) continue;
    const remap = new Int32Array(m.vertexCount).fill(-1);
    const out = new Uint32Array(n * 3);
    const order = [];
    let o = 0;
    for (let tr = 0; tr < triCount; tr++) {
      if (tileOf[tr] !== t) continue;
      for (let k = 0; k < 3; k++) {
        const v = idx[3 * tr + k];
        let r = remap[v];
        if (r < 0) { r = order.length; remap[v] = r; order.push(v); }
        out[o++] = r;
      }
    }
    const vc = order.length;
    let p = new Float32Array(vc * 3);
    let nn = N ? new Float32Array(vc * 3) : null;
    // WT-134: the facade atlas is for near tiles only; far tiles drop its UV, and with them the texture.
    let uv = UV ? new Float32Array(vc * 2) : null;
    for (let i = 0; i < vc; i++) {
      const v = order[i];
      p[3 * i] = P[3 * v]; p[3 * i + 1] = P[3 * v + 1]; p[3 * i + 2] = P[3 * v + 2];
      if (nn) { nn[3 * i] = N[3 * v]; nn[3 * i + 1] = N[3 * v + 1]; nn[3 * i + 2] = N[3 * v + 2]; }
      if (uv) { uv[2 * i] = UV[2 * v]; uv[2 * i + 1] = UV[2 * v + 1]; }
    }
    let outIdx = out;
    let kept = n;
    if (far && !FAR_KEEP_GROUND.test(m.material?.getName?.() ?? '')) {
      // D18: the source is triangle soup with split normals, so gltf-transform simplify() sees every edge as a border and
      // removes nothing. Weld by position first (as for props), keep the best-matching original normal per corner.
      const s = simplifyProp(out, p, nn, uv, FAR_RATIO, FAR_ERROR_M);
      outIdx = s.out; p = s.p; nn = s.nn; uv = s.uv;
      kept = outIdx.length / 3;
    } else if (!far && opt.propRatio && opt.propRatio < 1 && PROP_SIMPLIFY.test(m.material?.getName?.() ?? '')) {
      const s = simplifyProp(out, p, nn, uv, opt.propRatio);
      outIdx = s.out; p = s.p; nn = s.nn; uv = s.uv;
      kept = outIdx.length / 3;
    }
    const material = far && m.material?.getName?.() === 'house_facade_tex' ? matMap.get(flatFacade) : matMap.get(m.material);
    const withUv = !!uv && !(far && m.material?.getName?.() === 'house_facade_tex');
    const site = far ? null : m.site;
    pieces.push({ name: site ?? m.name, site, meshName: m.meshName, material, idx: outIdx, p, nn, uv: withUv ? uv : null });
    triangles += kept;
  }
  if (far && farCanopyByTile) {
    for (const imp of farCanopyByTile[t] ?? []) {
      const src = srcMats.find((m) => m.getName() === imp.matName);
      if (!src) continue;
      pieces.push({ name: imp.name, meshName: imp.meshName, material: matMap.get(src), idx: imp.idx, p: imp.p, nn: imp.nn, uv: null });
      triangles += imp.idx.length / 3;
    }
  }
  // OKH-W3-G7: pieces of one material (and one attribute layout) become a single mesh, named after the first piece.
  // Exception: hero LOD pieces (`hero_lod_<id>`) never merge with anything else -- the client
  // hides that node while the full hero model is shown, so its name must survive the tiling.
  const groups = new Map();
  for (const piece of pieces) {
    const hero = piece.name?.startsWith('hero_lod_') ? `hero|${piece.name}|` : '';
    const key = mergeMeshes ? `${piece.site ?? ''}|${hero}${piece.material ? matIndex.get(piece.material) : 'none'}|${piece.nn ? 'n' : '-'}${piece.uv ? 'u' : '-'}` : groups.size;
    const g = groups.get(key);
    if (g) g.push(piece); else groups.set(key, [piece]);
  }
  for (const list of groups.values()) {
    const [first] = list;
    const vertexTotal = list.reduce((s, x) => s + x.p.length / 3, 0);
    const indexTotal = list.reduce((s, x) => s + x.idx.length, 0);
    const idx = new Uint32Array(indexTotal);
    const P = new Float32Array(vertexTotal * 3);
    const NN = first.nn ? new Float32Array(vertexTotal * 3) : null;
    const UVs = first.uv ? new Float32Array(vertexTotal * 2) : null;
    let vo = 0, io2 = 0;
    for (const x of list) {
      for (let i = 0; i < x.idx.length; i++) idx[io2 + i] = x.idx[i] + vo;
      P.set(x.p, vo * 3);
      if (NN) NN.set(x.nn, vo * 3);
      if (UVs) UVs.set(x.uv, vo * 2);
      io2 += x.idx.length;
      vo += x.p.length / 3;
    }
    const prim = doc.createPrimitive()
      .setMaterial(first.material)
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buffer))
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(buffer));
    // Adjacent meshes quantize against different bounding boxes. Carry shared road
    // vertices through reordering unchanged; a millimetre crack exposes the terrain below.
    if (/^road_(major|minor|service|gravel|dirt|concrete)$/.test(first.material?.getName()))
      prim.setAttribute('_ROAD_POSITION', prim.getAttribute('POSITION').clone());
    if (NN) prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(NN).setBuffer(buffer));
    if (UVs) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(UVs).setBuffer(buffer));
    const mesh = doc.createMesh(first.meshName).addPrimitive(prim);
    scene.addChild(doc.createNode(first.name).setMesh(mesh));
  }
  if (!triangles) return null;

  if (far) {
    // Keep tile borders intact so neighbouring far tiles do not crack, then simplify hard.
    await doc.transform(
      prune({ propertyTypes: ['Material', 'Texture', 'Mesh', 'Accessor'], keepLeaves: false }),
      dedup({ propertyTypes: ['Accessor', 'Texture'] }),
      // OKH-G3 (D18/D20): the source is triangle soup (3 vertices per triangle), so every edge looks like a border
      // to simplify. Weld first (exact match on every attribute: hard edges keep their split normals).
      weld(),
    );
    // After prune/dedup only the textures this tile actually references are re-encoded.
    await shrinkFarTextures(doc);
  }
  if (opt.textures && !far) {
    await doc.transform(prune({ propertyTypes: ['Material', 'Texture', 'Mesh', 'Accessor'], keepLeaves: false }));
    await shrinkNearTextures(doc);
  }
  await doc.transform(
    prune({ propertyTypes: ['Material', 'Texture', 'Mesh', 'Accessor'], keepLeaves: false }),
    dedup({ propertyTypes: ['Accessor', 'Texture'] }),
    weld(),
    reorder({ encoder: MeshoptEncoder }),
    meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16 }),
  );
  for (const node of doc.getRoot().listNodes()) {
    for (const prim of node.getMesh()?.listPrimitives() ?? []) {
      const original = prim.getAttribute('_ROAD_POSITION');
      if (!original) continue;
      const packed = prim.getAttribute('POSITION');
      prim.setAttribute('POSITION', original).setAttribute('_ROAD_POSITION', null);
      node.setScale([1, 1, 1]).setTranslation([0, 0, 0]);
      if (packed.listParents().length === 1) packed.dispose();
    }
  }
  // JPEG textures that survive pruning (the detail texture is not counted).
  const jpegTextures = doc.getRoot().listTextures().filter((x) => /^aerial_|^\d+_\d+/.test(x.getName()) || (x.getMimeType() === 'image/jpeg' && !/^ground-/.test(x.getName())));
  const jpegBytes = jpegTextures.reduce((s, x) => s + x.getImage().length, 0);
  const kit = far ? null : inspectKit(doc);
  // D19: far counts are taken after simplify, otherwise chunks.json reports the pre-simplify numbers.
  if (far) triangles = countTriangles(doc);
  return { bytes: await writeTileGlb(io, doc), triangles, jpegTextures: jpegTextures.length, jpegBytes, kit };
}

/**
 * Near tile under the tier budget: build plain; while over, apply levers in order (textures if the bytes are over,
 * then prop simplification 0.5 -> 0.35 -> 0.2). Returns the result plus `applied` and a `budget` verdict.
 */
async function buildNear(io, template, meshes, t, tier) {
  let res = await buildTile(io, template, meshes, t);
  if (!res || !tier) return res && { res, applied: [], ok: true };
  const over = (r) => r.bytes.length > tier.bytes || r.triangles > tier.triangles;
  const applied = [];
  let opt = {};
  if (res.bytes.length > tier.bytes) {
    opt = { textures: true };
    res = await buildTile(io, template, meshes, t, false, opt);
    applied.push({ lever: 'textures', what: 'brick/panel PNG -> JPEG q85', bytes: res.bytes.length, triangles: res.triangles });
  }
  for (const propRatio of PROP_RATIOS) {
    if (!over(res)) break;
    const prev = res.triangles;
    opt = { ...opt, propRatio };
    res = await buildTile(io, template, meshes, t, false, opt);
    applied.push({ lever: 'props', ratio: propRatio, what: 'car_/tree_/balcony_/awning_/sign_ simplify lockBorder', bytes: res.bytes.length, triangles: res.triangles });
    // Welded prop pieces stop collapsing at PROP_ERROR_M; a step that removes nothing means the floor is reached.
    if (res.triangles === prev) break;
  }
  return { res, applied, ok: !over(res) };
}

const isProp = (name) => PROP_SIMPLIFY.test(name ?? '');

function countTriangles(doc) {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes())
    for (const p of mesh.listPrimitives()) n += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  return n;
}

async function build(args) {
  embedAtlases = !!args.embedAtlases;
  mergeMeshes = !args.noMerge;
  reliefDir = args.reliefDir ?? null;
  const t0 = performance.now();
  const io = await makeIO();
  const tier = readTier(args.budget);
  const { bounds, spawn } = readBounds(args.spawnFrom, args.span);
  const geo = makeGeometry(args.grid, bounds);
  const doc = await io.read(args.input);
  const meshes = extractSource(doc, geo);
  const srcTris = meshes.reduce((s, m) => s + m.triCount, 0);
  farCanopyByTile = args.far ? buildFarCanopy(meshes, geo) : null;
  if (args.far) {
    const imp = farCanopyByTile.reduce((s, tile) => s + tile.reduce((a, piece) => a + piece.idx.length / 3, 0), 0);
    console.log(`far canopy impostors: ${imp} triangles`);
  }

  // Template: materials + textures only.
  const template = doc;
  for (const n of template.getRoot().listNodes()) n.dispose();
  for (const m of template.getRoot().listMeshes()) m.dispose();
  for (const s of template.getRoot().listScenes()) s.dispose();
  for (const a of template.getRoot().listAccessors()) a.dispose();
  template.createScene();
  await recompressAtlases(template);

  mkdirSync(args.out, { recursive: true });
  // Instanced trees (build_data.py): copy next to --spawn-from into the package when present.
  const treesSrc = join(dirname(resolve(args.spawnFrom)), 'trees.json');
  const treesDst = join(args.out, 'trees.json');
  if (existsSync(treesSrc) && resolve(treesSrc) !== resolve(treesDst)) copyFileSync(treesSrc, treesDst);
  const chunks = [];
  const report = [];
  const sizes = [];
  const farSizes = [];
  const overTiles = [];
  for (let t = 0; t < args.grid * args.grid; t++) {
    const id = geo.id(t);
    if (args.only && !args.only.has(id)) continue;
    const near = await buildNear(io, template, meshes, t, tier);
    if (!near) continue;
    const res = near.res;
    const file = `okhtyrka-${id}.glb`;
    writeFileSync(join(args.out, file), res.bytes);
    const [cx, cz] = geo.centre(t);
    const chunk = { id, glb: file, centre: [cx, cz], bytes: res.bytes.length, triangles: res.triangles };
    if (args.far) {
      const lod = await buildTile(io, template, meshes, t, true);
      if (lod) {
        const farFile = `okhtyrka-${id}-far.glb`;
        writeFileSync(join(args.out, farFile), lod.bytes);
        chunk.far = { glb: farFile, bytes: lod.bytes.length, triangles: lod.triangles };
        farSizes.push(lod.bytes.length);
      }
    }
    chunks.push(chunk);
    const entry = { id, bytes: res.bytes.length, triangles: res.triangles, jpegTextures: res.jpegTextures, jpegBytes: res.jpegBytes };
    if (res.kit) entry.kit = res.kit;
    if (tier) {
      entry.budget = { tier: tier.name, bytesMax: tier.bytes, trianglesMax: tier.triangles, ok: near.ok };
      entry.applied = near.applied;
      if (near.applied.length) overTiles.push(`\n  ${id} ${near.applied.map((a) => `${a.lever}${a.ratio ?? ''}→${a.bytes}B/${a.triangles}tr`).join(' ')}${near.ok ? '' : ' STILL OVER'}`);
    }
    report.push(entry);
    sizes.push(res.bytes.length);
    process.stderr.write(`\r${id} ${mb(res.bytes.length)} MB ${res.triangles} tris   `);
  }
  process.stderr.write('\n');

  const atlases = embedAtlases || args.only ? null : flushAtlases(args.out);
  if (args.only && !embedAtlases) {
    mkdirSync(join(args.out, ATLAS_DIR), { recursive: true });
    for (const [uri, bytes] of [...sharedAtlases, ...sharedReliefs]) writeFileSync(join(args.out, uri), bytes);
  }
  const spawnId = geo.id(geo.tileIndex(spawn.x, spawn.z));
  const manifest = {
    format: 1,
    world: readWorldId(args.spawnFrom),
    grid: args.grid,
    tileSize: geo.size,
    origin: geo.origin,
    spawn: spawnId,
    totalBytes: sizes.reduce((s, b) => s + b, 0),
    totalTriangles: chunks.reduce((s, c) => s + c.triangles, 0),
    chunks,
  };
  if (atlases) {
    manifest.atlases = atlases;
    manifest.atlasBytes = atlases.reduce((s, a) => s + a.bytes, 0);
    if (sharedReliefs.size) manifest.reliefs = [...sharedReliefs.keys()].sort();
  }
  if (!args.only) writeFileSync(join(args.out, 'chunks.json'), JSON.stringify(manifest, null, 2) + '\n');

  if (!args.only) writeFileSync(join(args.out, 'tile-report.json'), JSON.stringify(report) + '\n');
  console.log(`JPEG textures embedded: ${report.reduce((s, r) => s + r.jpegTextures, 0)} (${mb(report.reduce((s, r) => s + r.jpegBytes, 0))} MB), tiles without JPEG: ${report.filter((r) => !r.jpegTextures).length}`);
  const sorted = [...sizes].sort((a, b) => a - b);
  const spawnChunk = chunks.find((c) => c.id === spawnId);
  if (tier && report.some((r) => !r.budget.ok)) console.error(`WARNING: ${report.filter((r) => !r.budget.ok).length} tiles still over the ${tier.name} budget after every lever: ${report.filter((r) => !r.budget.ok).map((r) => r.id).join(',')}`);
  if (tier) console.log(`budget ${tier.name}: levers on ${overTiles.length} tiles${overTiles.length ? ` ${overTiles.join('')}` : ''}; over budget: ${report.filter((r) => !r.budget.ok).length}`);
  console.log(`tiles: ${chunks.length} (source triangles ${srcTris}, tiled ${manifest.totalTriangles})`);
  console.log(`total: ${mb(manifest.totalBytes)} MB${atlases ? ` + ${atlases.length} shared atlases ${mb(manifest.atlasBytes)} MB` : ''}`);
  console.log(`tile MB min/median/max: ${mb(sorted[0])} / ${mb(sorted[sorted.length >> 1])} / ${mb(sorted.at(-1))}`);
  console.log(`spawn tile ${spawnId}: ${spawnChunk ? mb(spawnChunk.bytes) : 'n/a'} MB`);
  if (farSizes.length) {
    farSizes.sort((a, b) => a - b);
    console.log(`far MB min/median/max: ${mb(farSizes[0])} / ${mb(farSizes[farSizes.length >> 1])} / ${mb(farSizes.at(-1))} (${farSizes.length} tiles)`);
  }
  console.log(`seconds: ${((performance.now() - t0) / 1000).toFixed(1)}`);
}

/** OKH-W2-B4: external textures must exist, be named after their content and decode to bytes. */
async function checkAtlases(io, doc, id, outDir, used, errors) {
  for (const tex of doc.getRoot().listTextures()) {
    const uri = tex.getURI();
    if (!uri) continue;
    const m = /^atlases\/([0-9a-f]{16})\.(webp|jpg|png)$/.exec(uri);
    if (!m) { errors.push(`${id}: texture ${tex.getName()} has unexpected uri ${uri}`); continue; }
    if (!existsSync(join(outDir, uri))) { errors.push(`${id}: missing shared texture ${uri}`); continue; }
    const sha = createHash('sha256').update(readFileSync(join(outDir, uri))).digest('hex').slice(0, 16);
    if (sha !== m[1]) errors.push(`${id}: ${uri} content hash is ${sha}`);
    if (!tex.getImage()?.byteLength) errors.push(`${id}: ${uri} did not load`);
    used.add(uri);
  }
}

async function check(args) {
  const t0 = performance.now();
  const io = await makeIO();
  const tier = readTier(args.budget);
  const { bounds, triangles: worldTris } = readBounds(args.spawnFrom, args.span);
  const geo = makeGeometry(args.grid, bounds);
  const manifest = JSON.parse(readFileSync(join(args.out, 'chunks.json'), 'utf8'));
  const errors = [];
  if (manifest.grid !== args.grid) errors.push(`grid ${manifest.grid} != ${args.grid}`);

  const src = await io.read(args.input);
  const meshes = extractSource(src, geo);
  const srcPerTile = new Int32Array(args.grid * args.grid);
  const srcProps = new Int32Array(args.grid * args.grid);
  for (const m of meshes) {
    const prop = isProp(m.material?.getName?.());
    for (let t = 0; t < m.triCount; t++) { srcPerTile[m.tileOf[t]]++; if (prop) srcProps[m.tileOf[t]]++; }
  }
  const srcTris = srcPerTile.reduce((s, n) => s + n, 0);
  let reportById = new Map();
  if (tier) {
    try {
      reportById = new Map(JSON.parse(readFileSync(join(args.out, 'tile-report.json'), 'utf8')).map((r) => [r.id, r]));
    } catch (e) { errors.push(`tile-report.json: ${e.message}`); }
  }
  if (worldTris && worldTris !== srcTris) errors.push(`source ${srcTris} triangles != world.json ${worldTris}`);

  const listed = new Map(manifest.chunks.map((c) => [c.id, c]));
  let sum = 0, bytes = 0;
  const usedAtlases = new Set();
  for (let t = 0; t < srcPerTile.length; t++) {
    const id = geo.id(t);
    const c = listed.get(id);
    if (!c) { if (srcPerTile[t]) errors.push(`${id}: missing but source has ${srcPerTile[t]} triangles`); continue; }
    if (!srcPerTile[t]) errors.push(`${id}: listed but empty in source`);
    const file = join(args.out, c.glb);
    let doc;
    try { doc = await io.read(file); } catch (e) { errors.push(`${id}: cannot parse (${e.message})`); continue; }
    await checkAtlases(io, doc, id, args.out, usedAtlases, errors);
    if (c.far) {
      try { await checkAtlases(io, await io.read(join(args.out, c.far.glb)), `${id}-far`, args.out, usedAtlases, errors); } catch (e) { errors.push(`${id}-far: cannot parse (${e.message})`); }
    }
    const n = countTriangles(doc);
    // Budget rule: only simplifiable props may lose triangles; everything else must match the source exactly.
    let nProps = 0;
    for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
      if (isProp(p.getMaterial()?.getName())) nProps += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
    }
    const rep = reportById.get(id);
    // Kit gate (near tiles only; far tiles drop textures on purpose): every kit facade keeps its UV and texture.
    const kit = inspectKit(doc);
    if (kit) {
      if (kit.noUv) errors.push(`tile.${id}.uv: ${kit.noUv}/${kit.primitives} kit primitives without TEXCOORD_0`);
      if (kit.missing.length) errors.push(`tile.${id}.texture: ${kit.missing.join(', ')}`);
      // Optional report record (packages older than the gate have none); when present it must agree with the file.
      if (rep?.kit && (rep.kit.noUv !== kit.noUv || rep.kit.primitives !== kit.primitives
        || JSON.stringify([...(rep.kit.missing ?? [])].sort()) !== JSON.stringify(kit.missing)
        || JSON.stringify([...(rep.kit.textures ?? [])].sort()) !== JSON.stringify(kit.textures))) {
        errors.push(`tile.${id}.texture: tile-report kit record ${JSON.stringify(rep.kit)} differs from file ${JSON.stringify(kit)}`);
      }
    }
    const ratio = rep?.applied?.filter((a) => a.lever === 'props').at(-1)?.ratio;
    const wantProps = ratio ? Math.max(0, Math.floor(srcProps[t] * ratio * 0.98) - 100) : srcProps[t];
    if (n - nProps !== srcPerTile[t] - srcProps[t]) errors.push(`${id}: ${n - nProps} non-prop triangles, source ${srcPerTile[t] - srcProps[t]}`);
    if (ratio ? nProps > srcProps[t] || nProps < wantProps : nProps !== srcProps[t]) errors.push(`${id}: ${nProps} prop triangles, source ${srcProps[t]}${ratio ? ` ratio ${ratio}` : ''}`);
    if (tier) {
      if (!rep) errors.push(`${id}: missing in tile-report.json`);
      else {
        if (rep.bytes !== c.bytes || rep.triangles !== c.triangles) errors.push(`${id}: tile-report ${rep.bytes} B/${rep.triangles} tr differs from manifest ${c.bytes}/${c.triangles}`);
        // A package built with a tighter tier is fine to check against a looser one; the per-tile caps below decide.
        if (!rep.budget) errors.push(`${id}: tile-report has no budget record but was checked with ${tier.name}`);
        else if (rep.budget.allowlisted) errors.push(`${id}: tile-report still carries an allowlisted budget record`);
      }
      if (c.bytes > tier.bytes) errors.push(`${id}: ${c.bytes} B over ${tier.name} budget ${tier.bytes}`);
      if (c.triangles > tier.triangles) errors.push(`${id}: ${c.triangles} triangles over ${tier.name} budget ${tier.triangles}`);
    }
    if (n === 0) errors.push(`${id}: empty tile`);
    if (n !== c.triangles) errors.push(`${id}: manifest says ${c.triangles}, file has ${n}`);
    const size = statSync(file).size;
    if (size !== c.bytes) errors.push(`${id}: manifest bytes ${c.bytes}, file ${size}`);
    const bad = doc.getRoot().listNodes().filter((nd) => !/^static\/(okhtyrka|asset)\/|^hero_lod_/.test(nd.getName()));
    if (bad.length) errors.push(`${id}: unexpected node names ${bad.map((b) => b.getName()).join(',')}`);
    sum += n; bytes += size;
  }
  if (!tier && sum !== srcTris) errors.push(`triangle sum ${sum} != source ${srcTris}`);
  if (tier && sum > srcTris) errors.push(`triangle sum ${sum} exceeds source ${srcTris}`);
  if (manifest.totalTriangles !== sum) errors.push(`manifest totalTriangles ${manifest.totalTriangles} != ${sum}`);
  for (const a of manifest.atlases ?? []) if (!usedAtlases.has(a.uri)) errors.push(`manifest lists unused atlas ${a.uri}`);
  for (const uri of usedAtlases) if (!(manifest.atlases ?? []).some((a) => a.uri === uri)) errors.push(`atlas ${uri} is not in manifest.atlases`);
  if (manifest.totalBytes !== bytes) errors.push(`manifest totalBytes ${manifest.totalBytes} != ${bytes}`);

  console.log(`check: ${manifest.chunks.length} tiles, triangles ${sum}/${srcTris}, ${mb(bytes)} MB, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log('check: OK');
}

const args = parseArgs(process.argv.slice(2));
if (args.check) await check(args);
else await build(args);
