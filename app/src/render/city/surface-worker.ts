/// <reference lib="webworker" />
// Decodes the pictures of the texture arrays. The relief of a scanned surface is three grey
// pictures on top of each other (normal x, normal y, open pores), which lossy WebP keeps far better
// than colour channels.

export type DecodeRequest = { id: number } & (
  | { kind: 'surface'; colours: string; relief: string; side: number; reliefSide: number }
  | { kind: 'picture'; colours: string; side: number }
  | { kind: 'previews'; colours: string; side: number; count: number }
);
export interface DecodedLayer {
  /** Colour, sRGB, and open pores or the alpha channel. A bitmap keeps the colour under holes. */
  colours: Uint8Array | ImageBitmap;
  /** Normal x and y; nothing for a picture. */
  reliefs?: Uint8Array;
}
export type DecodeReply = { id: number } & ({ layers: DecodedLayer[] } | { error: string });

/** Pictures in a relief file, and in a row of the file of previews (colours come first there). */
const RELIEF_TILES = 3;
const PREVIEW_TILES = 4;

async function open(url: string, side?: number): Promise<ImageBitmap> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return createImageBitmap(await response.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
    ...(side && { resizeWidth: side, resizeHeight: side, resizeQuality: 'high' as const }),
  });
}

type Box = readonly [x: number, y: number, width: number, height: number];

/** A part of a picture, scaled. */
function cut(from: ImageBitmap, box: Box, width: number, height: number): Uint8Array {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2D canvas in the worker');
  context.imageSmoothingQuality = 'high';
  context.drawImage(from, ...box, 0, 0, width, height);
  return new Uint8Array(context.getImageData(0, 0, width, height).data.buffer);
}

/** Moves the grey of one picture into a channel of another. */
function fill(target: Uint8Array, channel: number, grey: Uint8Array, first = 0): void {
  for (let o = channel, i = first * 4; o < target.length; o += 4, i += 4) target[o] = grey[i]!;
}

async function decode(request: DecodeRequest): Promise<DecodedLayer[]> {
  const { side } = request;
  if (request.kind === 'picture') return [{ colours: await open(request.colours, side) }];
  const picture = await open(request.colours);
  if (request.kind === 'previews')
    return Array.from({ length: request.count }, (_, row) => {
      const tile = (n: number) => cut(picture, [n * side, row * side, side, side], side, side);
      const colours = tile(0);
      const reliefs = tile(1);
      fill(reliefs, 1, tile(2));
      fill(colours, PREVIEW_TILES - 1, tile(PREVIEW_TILES - 1));
      return { colours, reliefs };
    });
  const relief = await open(request.relief);
  const { width, height } = relief;
  const { reliefSide } = request;
  const tile = height / RELIEF_TILES;
  const colours = cut(picture, [0, 0, picture.width, picture.height], side, side);
  fill(colours, 3, cut(relief, [0, 2 * tile, width, tile], side, side));
  const normals = cut(relief, [0, 0, width, 2 * tile], reliefSide, reliefSide * 2);
  const reliefs = normals.slice(0, normals.length / 2);
  fill(reliefs, 1, normals, reliefSide * reliefSide);
  return [{ colours, reliefs }];
}

self.onmessage = async ({ data }: MessageEvent<DecodeRequest>) => {
  try {
    const layers = await decode(data);
    const buffers = layers.flatMap(({ colours, reliefs }) => [
      colours instanceof ImageBitmap ? colours : colours.buffer,
      ...(reliefs ? [reliefs.buffer] : []),
    ]);
    postMessage({ id: data.id, layers } satisfies DecodeReply, buffers);
  } catch (error) {
    postMessage({ id: data.id, error: String(error) } satisfies DecodeReply);
  }
};
