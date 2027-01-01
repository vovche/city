/// <reference lib="webworker" />
// Prepares the far land off the main thread: its triangles, and its pictures with the kind of
// land packed into alpha.
import { buildLand, type Fineness, type HeightGrid, type LandGrid } from './land-grid';
import { publicUrl } from '../../public-url';
import { landAlpha } from './land-files';

export interface LandRequest {
  region: HeightGrid;
  city: HeightGrid | null;
  fineness: Fineness;
  /** Folder of the pictures: the worker does not know the town. */
  root: string;
  /** Side of the pictures on the GPU, pixels. */
  size: number;
}
export type LandReply =
  { grid: LandGrid } | { layer: number; pixels: Uint8Array } | { error: string };

async function picture(root: string, name: string, width: number, height: number, from?: number) {
  const response = await fetch(publicUrl(`${root}/${name}.webp`));
  if (!response.ok) throw new Error(`${response.status} ${name}.webp`);
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('No 2D canvas in the worker');
  context.imageSmoothingQuality = 'high';
  // `from`: which half of a picture with two squares side by side.
  if (from === undefined) context.drawImage(bitmap, 0, 0, width, height);
  else
    context.drawImage(
      bitmap,
      (from * bitmap.width) / 2,
      0,
      bitmap.width / 2,
      bitmap.height,
      0,
      0,
      width,
      height,
    );
  bitmap.close();
  return context.getImageData(0, 0, width, height).data;
}

self.onmessage = async ({ data }: MessageEvent<LandRequest>) => {
  try {
    const grid = buildLand(data.region, data.city, data.fineness);
    postMessage({ grid } satisfies LandReply, [
      grid.corners.buffer,
      grid.normals.buffer,
      grid.indices.buffer,
    ]);
    const { root, size } = data;
    for (const [layer, name] of ['land-region', 'land-town'].entries()) {
      const [colours, kinds] = await Promise.all([
        picture(root, name, size, size),
        picture(root, 'land-kinds', size, size, layer),
      ]);
      const pixels = new Uint8Array(colours.buffer);
      for (let i = 0; i < pixels.length; i += 4)
        pixels[i + 3] = landAlpha(kinds[i]!, kinds[i + 1]!, kinds[i + 2]!);
      postMessage({ layer, pixels } satisfies LandReply, [pixels.buffer]);
    }
  } catch (error) {
    postMessage({ error: String(error) } satisfies LandReply);
  }
};
