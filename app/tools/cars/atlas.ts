// One picture per car: its cleaned textures, three plain swatches and the registration plate.
import { blank, decodeImage, drawScaled, encodeWebp, type Pixels } from './image';
import { ATLAS_SURFACE, type AtlasSurface } from '../../src/traffic/car-parts';
import { drawPlate, PLATE_HEIGHT_PX, PLATE_WIDTH_PX } from './plate';
import type { Recipe, TexturePart, Zone } from './recipes';
import type { Triangle } from './soup';

const SWATCH_PX = 64;
const MARGIN_PX = 4;
/** Drawn pictures are averaged down from this many times their size: smooth edges. */
const DRAWN_OVERSAMPLING = 2;
const alphaByte = (surface: AtlasSurface): number => Math.round(ATLAS_SURFACE[surface] * 255);
const SURFACES = Object.keys(ATLAS_SURFACE) as AtlasSurface[];

export interface Atlas {
  webp: Uint8Array;
  pixels: Pixels;
  /** Atlas position of a texture coordinate of a source image. */
  place(image: number, u: number, v: number): [number, number];
  /** Middle of a white swatch, for untextured parts. */
  swatch(surface: AtlasSurface): [number, number];
  /** Plate corner: `right` and `up` 0…1. */
  plate(right: number, up: number): [number, number];
}

function upsideDown({ width, height, data }: Pixels): Pixels {
  const out = new Uint8Array(data.length);
  for (let y = 0; y < height; y++)
    out.set(data.subarray(y * width * 4, (y + 1) * width * 4), (height - 1 - y) * width * 4);
  return { width, height, data: out };
}

/** The picture of a car. A drawn one takes only its proportions from the original. */
function pictureOf(texture: TexturePart, original: Pixels): Pixels {
  if (!texture.draw) return texture.flip ? upsideDown(original) : original;
  const width = texture.size * DRAWN_OVERSAMPLING;
  const height = Math.round((width * original.height) / original.width);
  const picture = blank(width, height, [0, 0, 0, 255]);
  texture.draw(picture);
  return picture;
}

/** Which kind of part covers each texel; parts listed later win. */
function zonesOf(picture: Pixels, triangles: readonly ZonedTriangle[], flip: boolean): Zone[] {
  const { width, height } = picture;
  const zones = new Array<Zone>(width * height).fill('body');
  const spread = 1.5;
  for (const { corners, zone } of triangles) {
    const [mu, mv] = [0, 1].map(i =>
      Math.floor((corners[0].uv[i]! + corners[1].uv[i]! + corners[2].uv[i]!) / 3),
    ) as [number, number];
    const [a, b, c] = corners.map(({ uv: [u, v] }) => [
      (u - mu) * width,
      (flip ? 1 - (v - mv) : v - mv) * height,
    ]) as [number[], number[], number[]];
    const area = (b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!);
    if (Math.abs(area) < 1e-6) continue;
    const edges = [
      [a, b],
      [b, c],
      [c, a],
    ].map(([p, q]) => {
      const length = Math.hypot(q![0]! - p![0]!, q![1]! - p![1]!) * Math.sign(area) || 1;
      return [-(q![1]! - p![1]!) / length, (q![0]! - p![0]!) / length, p![0]!, p![1]!];
    });
    const range = (axis: number, limit: number): [number, number] => [
      Math.max(0, Math.floor(Math.min(a[axis]!, b[axis]!, c[axis]!) - spread)),
      Math.min(limit, Math.ceil(Math.max(a[axis]!, b[axis]!, c[axis]!) + spread)),
    ];
    const [x0, x1] = range(0, width);
    const [y0, y1] = range(1, height);
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++)
        if (
          edges.every(([nx, ny, px, py]) => (x + 0.5 - px!) * nx! + (y + 0.5 - py!) * ny! > -spread)
        )
          zones[y * width + x] = zone;
  }
  return zones;
}

export interface ZonedTriangle extends Triangle {
  zone: Zone;
}

const ZONE_ORDER: Zone[] = ['sheet', 'body', 'kept'];

export function buildAtlas(
  recipe: Recipe,
  images: readonly Uint8Array[],
  triangles: readonly ZonedTriangle[],
  plate: string,
): Atlas {
  const pictures = (recipe.textures ?? []).map(texture => {
    const picture = pictureOf(texture, decodeImage(images[texture.image]!));
    const { data } = picture;
    const own = triangles
      .filter(({ image }) => image === texture.image || image === texture.twin)
      .sort((a, b) => ZONE_ORDER.indexOf(a.zone) - ZONE_ORDER.indexOf(b.zone));
    const zones = zonesOf(picture, own, texture.flip ?? false);
    for (let i = 0; i < data.length; i += 4) {
      const zone = zones[i / 4]!;
      const { surface, level } = texture.classify(data[i]!, data[i + 1]!, data[i + 2]!, zone);
      if (level !== undefined) data.fill(Math.round(level * 255), i, i + 3);
      data[i + 3] = alphaByte(surface);
    }
    for (const [x0, y0, x1, y1] of texture.plates ?? [])
      for (let y = Math.floor(y0 * picture.height); y < y1 * picture.height; y++)
        for (let x = Math.floor(x0 * picture.width); x < x1 * picture.width; x++)
          data.set([240, 240, 240, alphaByte('paint')], (y * picture.width + x) * 4);
    return { ...texture, picture, height: (texture.size * picture.height) / picture.width };
  });
  const strip = PLATE_HEIGHT_PX + MARGIN_PX * 2;
  const top = Math.max(0, ...pictures.map(({ height }) => height));
  const width = Math.max(
    PLATE_WIDTH_PX + MARGIN_PX * 2 + SWATCH_PX * SURFACES.length,
    pictures.reduce((sum, { size }) => sum + size, 0),
  );
  const height = top + strip;
  const pixels = blank(width, height, [255, 255, 255, alphaByte('plain')]);
  let left = 0;
  const lefts = new Map<number, (typeof pictures)[number] & { left: number }>();
  for (const entry of pictures) {
    drawScaled(pixels, entry.picture, left, 0, entry.size, entry.height);
    for (const image of [entry.image, entry.twin ?? entry.image])
      lefts.set(image, { ...entry, left });
    left += entry.size;
  }
  drawScaled(
    pixels,
    drawPlate(plate, alphaByte('plain')),
    MARGIN_PX,
    top + MARGIN_PX,
    PLATE_WIDTH_PX,
    PLATE_HEIGHT_PX,
  );
  const swatches = PLATE_WIDTH_PX + MARGIN_PX * 2;
  SURFACES.forEach((surface, i) =>
    drawScaled(
      pixels,
      blank(1, 1, [255, 255, 255, alphaByte(surface)]),
      swatches + i * SWATCH_PX,
      top,
      SWATCH_PX,
      strip,
    ),
  );
  return {
    pixels,
    webp: encodeWebp(pixels),
    place(image, u, v) {
      const entry = lefts.get(image);
      if (!entry) throw new Error(`no texture for image ${image}`);
      const down = entry.flip ? 1 - v : v;
      return [(entry.left + u * entry.size) / width, (down * entry.height) / height];
    },
    swatch: surface => [
      (swatches + (SURFACES.indexOf(surface) + 0.5) * SWATCH_PX) / width,
      (top + strip / 2) / height,
    ],
    plate: (right, up) => [
      (MARGIN_PX + right * PLATE_WIDTH_PX) / width,
      (top + MARGIN_PX + (1 - up) * PLATE_HEIGHT_PX) / height,
    ],
  };
}
