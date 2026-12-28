// The satellite map is 8192² pixels. Giving a GPU canvas the full bitmap can upload 256 MiB
// on every open. Stage only the part that will be visible, leaving all pins on the main canvas.
import type { MapImage } from './map-image';

/** A city view at 5.5× spans about 1,490 source pixels. Leave room to pan on either side. */
const CROP_PX = 2400;
const FILTER_MARGIN_PX = 2;

type BufferContent =
  | { kind: 'crop'; image: MapImage; x: number; y: number }
  | { kind: 'overview'; image: MapImage; x: number; y: number; size: number; dpr: number };

function cropStart(start: number, end: number, limit: number) {
  return Math.max(0, Math.min(limit - CROP_PX, Math.floor((start + end - CROP_PX) / 2)));
}

export function createMapRaster(makeCanvas = () => document.createElement('canvas')) {
  let scratch: CanvasRenderingContext2D | null = null;
  let content: BufferContent | undefined;

  function buffer(width: number, height: number) {
    if (!scratch) {
      // A software canvas can read a small area without first uploading the whole bitmap.
      scratch = makeCanvas().getContext('2d', { willReadFrequently: true });
      if (!scratch) return null;
    }
    const canvas = scratch.canvas;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      content = undefined;
    }
    return scratch;
  }

  return {
    /** The target already uses CSS pixels. Keep the same world to screen transform as the pins. */
    draw(
      target: CanvasRenderingContext2D,
      image: MapImage,
      x: number,
      y: number,
      size: number,
      dpr: number,
    ) {
      const { width, height } = target.canvas;
      const viewW = width / dpr,
        viewH = height / dpr;
      if (x >= viewW || y >= viewH || x + size <= 0 || y + size <= 0) return;
      const direct = () => target.drawImage(image, x, y, size, size);
      if (image.width <= CROP_PX || image.height <= CROP_PX) return direct();

      const sx = size / image.width,
        sy = size / image.height;
      const left = Math.max(0, Math.floor(-x / sx) - FILTER_MARGIN_PX);
      const top = Math.max(0, Math.floor(-y / sy) - FILTER_MARGIN_PX);
      const right = Math.min(image.width, Math.ceil((viewW - x) / sx) + FILTER_MARGIN_PX);
      const bottom = Math.min(image.height, Math.ceil((viewH - y) / sy) + FILTER_MARGIN_PX);

      if (right - left > CROP_PX || bottom - top > CROP_PX) {
        // Zoomed out, the view can span the whole region. Scale once at display resolution.
        if (width * height > CROP_PX * CROP_PX) return direct();
        const layer = buffer(width, height);
        if (!layer) return direct();
        if (
          content?.kind !== 'overview' ||
          content.image !== image ||
          content.x !== x ||
          content.y !== y ||
          content.size !== size ||
          content.dpr !== dpr
        ) {
          layer.setTransform(1, 0, 0, 1, 0, 0);
          layer.clearRect(0, 0, width, height);
          layer.setTransform(dpr, 0, 0, dpr, 0, 0);
          layer.drawImage(image, x, y, size, size);
          content = { kind: 'overview', image, x, y, size, dpr };
        }
        target.save();
        target.setTransform(1, 0, 0, 1, 0, 0);
        target.drawImage(layer.canvas, 0, 0);
        target.restore();
        return;
      }

      if (
        content?.kind !== 'crop' ||
        content.image !== image ||
        left < content.x ||
        top < content.y ||
        right > content.x + CROP_PX ||
        bottom > content.y + CROP_PX
      ) {
        const layer = buffer(CROP_PX, CROP_PX);
        if (!layer) return direct();
        const fromX = cropStart(left, right, image.width);
        const fromY = cropStart(top, bottom, image.height);
        layer.setTransform(1, 0, 0, 1, 0, 0);
        layer.clearRect(0, 0, CROP_PX, CROP_PX);
        layer.drawImage(image, fromX, fromY, CROP_PX, CROP_PX, 0, 0, CROP_PX, CROP_PX);
        content = { kind: 'crop', image, x: fromX, y: fromY };
      }
      target.drawImage(
        scratch!.canvas,
        x + content.x * sx,
        y + content.y * sy,
        CROP_PX * sx,
        CROP_PX * sy,
      );
    },

    clear() {
      if (scratch) scratch.canvas.width = 0;
      scratch = null;
      content = undefined;
    },
  };
}
