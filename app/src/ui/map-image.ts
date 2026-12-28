// The driving HUD and the city map use the same 8192 px raster. A second decoded copy costs 256 MiB.
export const MAP_IMAGE_URL = '/okhtyrka/minimap.jpg?v=23';
export type MapImage = ImageBitmap | HTMLImageElement;
type Receiver = (picture: MapImage) => void;

interface SharedImage {
  controller: AbortController;
  listeners: Set<Receiver>;
  loading: boolean;
  picture: MapImage | null;
}

const images = new Map<string, SharedImage>();

async function load(url: string, entry: SharedImage): Promise<void> {
  entry.loading = true;
  const { signal } = entry.controller;
  function show(picture: MapImage) {
    if (signal.aborted) {
      if ('close' in picture) picture.close();
      return;
    }
    entry.loading = false;
    entry.picture = picture;
    // A redraw can release another canvas or add one that receives the cached picture immediately.
    for (const receive of [...entry.listeners]) if (entry.listeners.has(receive)) receive(picture);
  }

  // Drawing an HTML image can decode the whole JPEG on the first frame, even after image.decode().
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | undefined;
    try {
      const response = await fetch(url, { signal });
      if (response.ok) {
        const blob = await response.blob();
        if (signal.aborted) return;
        bitmap = await createImageBitmap(blob);
      }
    } catch {
      // Some browsers can display an image that they cannot turn into a bitmap.
    }
    if (bitmap) return show(bitmap);
  }

  if (signal.aborted) return;
  const image = new Image();
  image.decoding = 'async';
  // Keep the existing canvases subscribed. Only a new watcher starts another attempt.
  image.addEventListener('error', () => {
    entry.loading = false;
  });
  image.addEventListener('load', async () => {
    if (signal.aborted) return;
    if (image.decode) {
      try {
        await image.decode();
      } catch {
        // A loaded image may still be drawable when decoding was declined.
      }
    }
    if (image.naturalWidth > 0) show(image);
    else entry.loading = false;
  });
  image.src = url;
}

/** Call the returned function when this canvas no longer needs the picture. */
export function watchMapImage(url: string, receive: Receiver): () => void {
  let entry = images.get(url);
  if (!entry) {
    entry = {
      controller: new AbortController(),
      listeners: new Set(),
      loading: false,
      picture: null,
    };
    images.set(url, entry);
  }
  const listener: Receiver = picture => receive(picture);
  entry.listeners.add(listener);
  if (entry.picture) receive(entry.picture);
  else if (!entry.loading) void load(url, entry);

  return () => {
    if (!entry.listeners.delete(listener) || entry.listeners.size) return;
    images.delete(url);
    entry.controller.abort();
    if (entry.picture && 'close' in entry.picture) entry.picture.close();
    entry.picture = null;
  };
}
