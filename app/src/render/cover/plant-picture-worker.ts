/// <reference lib="webworker" />
// Decodes one layer of plant pictures and makes its smaller levels.
import { coverageLevels, type Place } from './mip-coverage';

export interface PlantLayerRequest {
  layer: number;
  size: number;
  colours: string;
  mask: string;
  places: Place[];
}
export type PlantLayerReply =
  { layer: number; levels: Uint8Array[] } | { layer: number; error: string };

async function pixels(url: string, size: number): Promise<Uint8ClampedArray> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
  const context = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2D canvas in the worker');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, size, size);
  bitmap.close();
  return context.getImageData(0, 0, size, size).data;
}

self.onmessage = async ({ data }: MessageEvent<PlantLayerRequest>) => {
  const { layer, size, places } = data;
  try {
    const [colours, mask] = await Promise.all([
      pixels(data.colours, size),
      pixels(data.mask, size),
    ]);
    const picture = new Uint8Array(colours);
    for (let i = 0; i < picture.length; i += 4) picture[i + 3] = mask[i + 1]!;
    const levels = coverageLevels(picture, size, places);
    postMessage(
      { layer, levels } satisfies PlantLayerReply,
      levels.map(({ buffer }) => buffer),
    );
  } catch (error) {
    postMessage({ layer, error: String(error) } satisfies PlantLayerReply);
  }
};
