import { PART_CLASS } from '../../traffic/car-parts';
import type { CarFile } from './car-file';
import { CAR_VERTEX_BYTES, PLAIN_TINT, WHEEL_SHIFT } from './car-format';
import { MIP_RIM_PX, type PictureArea, type SheetCell, type SheetLayout } from './car-sheet';

// Our car files use WebP with only the alpha flag. Leave EXIF orientation,
// animation and other formats to the browser's full-size decode.
function webpSize(bytes: Uint8Array, side: number) {
  if (bytes.length < 30) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    view.getUint32(0) !== 0x52494646 || // RIFF
    view.getUint32(4, true) !== bytes.length - 8 ||
    view.getUint32(8) !== 0x57454250 || // WEBP
    view.getUint32(12) !== 0x56503858 || // VP8X
    view.getUint32(16, true) !== 10 ||
    view.getUint32(20) !== 0x10000000 // alpha flag, no other flags or reserved bits
  )
    return;
  // Canvas dimensions minus one, each a little-endian 24-bit integer.
  const pixels = (at: number) => 1 + view.getUint16(at, true) + (view.getUint8(at + 2) << 16);
  const width = pixels(24),
    height = pixels(27);
  // A zero resize option would hide the decode error for a damaged header.
  if (!Math.round(Math.min(width, height) * (side / Math.max(width, height)))) return;
  return { width, height };
}

export async function decodeCarPicture(
  { bytes, type }: NonNullable<CarFile['picture']>,
  side: number,
  decode: (blob: Blob, options: ImageBitmapOptions) => Promise<ImageBitmap> = createImageBitmap,
): Promise<ImageBitmap> {
  const blob = new Blob([bytes], { type });
  // The alpha tells sheet from glass: it must never be multiplied into the colours.
  const plain = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const;
  let size = type === 'image/webp' ? webpSize(bytes, side) : undefined;
  let whole: ImageBitmap | undefined;
  if (!size) {
    whole = await decode(blob, plain);
    size = whole;
  }
  const scale = side / Math.max(size.width, size.height);
  if (scale >= 1) return whole ?? decode(blob, plain);
  const resizeWidth = Math.round(size.width * scale);
  const resizeHeight = Math.round(size.height * scale);
  whole?.close();
  return decode(blob, {
    ...plain,
    resizeWidth,
    resizeHeight,
    resizeQuality: 'high',
  });
}

// Occupied rectangle of a vehicle picture in source pixels. The three
// palette-only shells, for example, no longer sample their baked-in plates.
// One texel at the coarsest mip spans MIP_RIM_PX source pixels. Leave four of
// those texels on each side for the 8x anisotropic footprint.
const MARGIN_PX = 4 * MIP_RIM_PX;
const UV_ONE = 65535;
export function sampledArea(
  vertices: Uint8Array,
  { width, height }: { width: number; height: number },
): PictureArea | undefined {
  const words = new Uint16Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 2);
  let minX = UV_ONE,
    minY = UV_ONE,
    maxX = 0,
    maxY = 0;
  for (let at = 0; at < words.length; at += CAR_VERTEX_BYTES / 2) {
    const code = words[at + 3]!,
      part = code & 15;
    // Match the model-atlas branch in car-vertex. The wheel lathe uses
    // (0,0) for vertices without a picture, even on textured wheels.
    if (
      code & PLAIN_TINT ||
      part === PART_CLASS.plate ||
      part === PART_CLASS.panel ||
      part === PART_CLASS.cloth
    )
      continue;
    const u = words[at + 6]!,
      v = words[at + 7]!;
    if ((code & (PLAIN_TINT - 1)) >> WHEEL_SHIFT && !u && !v) continue;
    minX = Math.min(minX, u);
    minY = Math.min(minY, v);
    maxX = Math.max(maxX, u);
    maxY = Math.max(maxY, v);
    if (!minX && !minY && maxX === UV_ONE && maxY === UV_ONE) return;
  }
  if (maxX < minX) return;
  // Align the crop with the mip grid, so every retained texel has the
  // same children and UV derivatives keep selecting the original mip.
  const low = (uv: number, side: number) =>
    Math.max(0, Math.floor((uv * side) / UV_ONE / MIP_RIM_PX) * MIP_RIM_PX - MARGIN_PX);
  const high = (uv: number, side: number) =>
    Math.min(side, Math.ceil((uv * side) / UV_ONE / MIP_RIM_PX) * MIP_RIM_PX + MARGIN_PX);
  const x = low(minX, width),
    y = low(minY, height);
  const w = high(maxX, width) - x,
    h = high(maxY, height) - y;
  if (w === width && h === height) return;
  return { width: w, height: h, source: { x, y, width, height } };
}

export function picturePlace({ x, y, width, height, source }: SheetCell, layout: SheetLayout) {
  return [
    (x - (source?.x ?? 0)) / layout.width,
    (y - (source?.y ?? 0)) / layout.height,
    (source?.width ?? width) / layout.width,
    (source?.height ?? height) / layout.height,
  ] as const;
}
