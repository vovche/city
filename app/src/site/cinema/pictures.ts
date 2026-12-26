// Posters and signs on one canvas. The only picture that is not painted here is the official still
// of the video; without it the poster is lettering alone.
import { createAtlas, type Painter, type Region } from '../cathedral/atlas';
import { SHOW, THUMBNAIL_URL } from './show';

const FONT = 'system-ui, sans-serif';
const STILL_WITHIN_MS = 4000;

/** Null when offline or blocked. */
export function loadStill(): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const image = new Image();
    const timer = setTimeout(() => {
      image.onload = image.onerror = null;
      image.src = '';
      resolve(null);
    }, STILL_WITHIN_MS);
    const done = (value: HTMLImageElement | null): void => {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      resolve(value);
    };
    image.crossOrigin = 'anonymous';
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = THUMBNAIL_URL;
  });
}

const text = (
  c: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  maxWidth: number,
): void => {
  c.fillStyle = color;
  c.font = `800 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(value, x, y, maxWidth);
};

export const sign =
  (value: string, ground = '#5c1420'): Painter =>
  (c, w, h) => {
    c.fillStyle = ground;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#e8c25a';
    c.lineWidth = h * 0.05;
    c.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16);
    text(c, value, w / 2, h / 2, h * 0.46, '#f8ecc6', w * 0.9);
  };

/** The announcement of the show; landscape. */
export const announcement =
  (still: CanvasImageSource | null): Painter =>
  (c, w, h) => {
    c.fillStyle = '#10234d';
    c.fillRect(0, 0, w, h);
    text(c, 'Кінотеатр «Кнєжа»', w / 2, h * 0.09, h * 0.09, '#f8d45c', w * 0.94);
    if (still) c.drawImage(still, w * 0.14, h * 0.17, w * 0.72, h * 0.6);
    else text(c, `«${SHOW.title}»`, w / 2, h * 0.47, h * 0.2, '#ffffff', w * 0.9);
    text(c, `Мультфільм «${SHOW.title}»`, w / 2, h * 0.84, h * 0.085, '#ffffff', w * 0.94);
    text(c, `${SHOW.note} · вхід вільний`, w / 2, h * 0.94, h * 0.065, '#bcd0ff', w * 0.94);
  };

export interface Pictures {
  white: Region;
  poster: Region;
  name: Region;
  tickets: Region;
  snacks: Region;
  hall: Region;
  quiet: Region;
  exit: Region;
  beam: Region;
}

export function paintPictures(
  ctx: CanvasRenderingContext2D,
  pixels: number,
  still: CanvasImageSource | null,
): Pictures {
  const atlas = createAtlas(ctx, pixels);
  return {
    white: atlas.add(64, 64, (c, w, h) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, w, h);
    }),
    poster: atlas.add(1024, 704, announcement(still)),
    name: atlas.add(1536, 256, sign('КІНОТЕАТР «КНЄЖА»')),
    tickets: atlas.add(768, 192, sign('КАСА')),
    snacks: atlas.add(768, 192, sign('БУФЕТ')),
    hall: atlas.add(768, 192, sign('ГЛЯДАЦЬКА ЗАЛА')),
    quiet: atlas.add(1024, 192, sign('ПРОХАННЯ ВИМКНУТИ ЗВУК ТЕЛЕФОНІВ', '#1d3a2a')),
    exit: atlas.add(384, 128, sign('ВИХІД', '#14603a')),
    /** White whose alpha fades along the way of the projector's light. */
    beam: atlas.add(64, 256, (c, w, h) => {
      const fade = c.createLinearGradient(0, 0, 0, h);
      fade.addColorStop(0, 'rgba(255,255,255,0.15)');
      fade.addColorStop(1, 'rgba(255,255,255,1)');
      c.fillStyle = fade;
      c.fillRect(0, 0, w, h);
    }),
  };
}
