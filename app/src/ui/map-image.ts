import { TOWN } from '../app/town';

// The driving HUD and the city map use the same 8192 px raster. A second decoded copy costs 256 MiB.
export const MAP_IMAGE_URL = TOWN.minimap;
export type MapImage = ImageBitmap | HTMLImageElement;
type Receiver = (picture: MapImage) => void;

interface Source {
  url: string;
  compressed?: Blob;
}

interface SharedImage {
  controller: AbortController;
  listeners: Set<Receiver>;
  loading: boolean;
  picture: MapImage | null;
}

const images = new Map<string, SharedImage>();

async function load(source: Source, entry: SharedImage): Promise<void> {
  const { url } = source;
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
      let blob = source.compressed;
      if (!blob) {
        const response = await fetch(url, { signal });
        if (response.ok) blob = await response.blob();
      }
      if (blob && !signal.aborted) {
        bitmap = await createImageBitmap(blob);
        if (!signal.aborted) source.compressed = blob;
      }
    } catch {
      if (!signal.aborted) delete source.compressed;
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
export function watchMapImage(input: string | Source, receive: Receiver): () => void {
  const source = typeof input === 'string' ? { url: input } : input;
  const { url } = source;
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
  else if (!entry.loading) void load(source, entry);

  return () => {
    if (!entry.listeners.delete(listener) || entry.listeners.size) return;
    images.delete(url);
    entry.controller.abort();
    if (entry.picture && 'close' in entry.picture) entry.picture.close();
    entry.picture = null;
  };
}

/** Keep the pixels for a quick toggle. On phones there is no HUD map to hold them afterwards. */
const MAP_REOPEN_MS = 5_000;

export function createFullMapImage(url: string, redraw: () => void, reopenMs = MAP_REOPEN_MS) {
  // Retain the compressed source only for this map's lifetime. Decode again after a long break.
  const source: Source = { url };
  let image: MapImage | null = null;
  let release: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const drop = () => {
    release?.();
    release = undefined;
    image = null;
  };

  return {
    picture: () => image,
    open() {
      clearTimeout(timer);
      if (image || typeof Image !== 'function') return;
      // Subscribe first so a pending download stays alive. A failed one can retry.
      const previous = release;
      release = watchMapImage(source, picture => {
        image = picture;
        redraw();
      });
      previous?.();
    },
    close() {
      clearTimeout(timer);
      if (release) timer = setTimeout(drop, reopenMs);
    },
    dispose() {
      clearTimeout(timer);
      drop();
      delete source.compressed;
    },
  };
}
