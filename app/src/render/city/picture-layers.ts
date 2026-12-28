// Pictures of the map package (facade sheets, signs, fences) as layers of one texture array.
// A picture is asked for when the first page that shows it arrives.
import { publicUrl } from '../public-url';
import type { LayerArray } from './blocks/layer-press';
import type { RawGl } from './city-layer';
import type { LayerDecoder } from './layer-decoder';
import type { LayerWorkshop } from './layer-workshop';
import { SHOP_ROOMS, SHOP_SHEET } from './shop-sheet';
import { createSmallLayers } from './small-layers';

// A single optional layer for twelve furnished walls and four foreground plants.
export const HOME_ROOMS = '/assets/things/home-interiors.webp';
const LAYERS = 24;
/**
 * What a layer shows until its picture arrives: walls the grey of old plaster, sRGB. Fences and
 * leaves drop everything with this alpha, so they appear with their picture.
 */
const WAITING = new Uint8Array([150, 146, 138, 0]);

export interface PictureLayers {
  /** The array to draw with now: it changes once, when the compressed one takes over. */
  readonly texture: WebGLTexture;
  layerOf(url: string): number;
  dispose(): void;
}

export function createPictureLayers(
  gl: WebGL2RenderingContext,
  raw: RawGl,
  root: string,
  decoder: LayerDecoder,
  opening: Promise<LayerWorkshop>,
  onProblem: (message: string) => void,
): PictureLayers {
  let texture = raw(() =>
    createSmallLayers(
      gl,
      'colour',
      1,
      Array.from({ length: LAYERS }, () => WAITING),
    ),
  );
  const layers = new Map<string, number>();
  let disposed = false;

  /** The compressed array, grey all over: a layer without a picture must not be black. */
  async function open(): Promise<LayerArray | undefined> {
    const { queue, createArray } = await opening;
    if (disposed || queue.closed) return;
    const array = createArray('colour', LAYERS);
    await Promise.all(
      Array.from({ length: LAYERS }, (_, layer) =>
        queue.add(array, layer, { data: WAITING, side: 1 }),
      ),
    );
    if (disposed || queue.closed) return;
    raw(() => gl.deleteTexture(texture));
    texture = array.texture;
    return array;
  }
  const opened = open();

  async function load(url: string, layer: number): Promise<void> {
    const { queue, sides } = await opening;
    const array = await opened;
    if (!array || disposed || queue.closed) return;
    const side = sides.colour;
    const [picture] = await decoder.decode(
      url === SHOP_SHEET
        ? { kind: 'shops', side }
        : {
            kind: 'picture',
            colours: url === SHOP_ROOMS || url === HOME_ROOMS ? publicUrl(url) : `${root}/${url}`,
            side,
          },
    );
    if (!disposed) await queue.add(array, layer, { data: picture!.colours, side });
  }

  return {
    get texture() {
      return texture;
    },
    layerOf(url) {
      const known = layers.get(url);
      if (known !== undefined) return known;
      const layer = layers.size;
      if (layer >= LAYERS) {
        onProblem(`Забагато картинок карти: ${url}`);
        return 0;
      }
      layers.set(url, layer);
      load(url, layer).catch((error: unknown) => onProblem(`Картинка карти: ${String(error)}`));
      return layer;
    },
    dispose() {
      disposed = true;
      gl.deleteTexture(texture);
    },
  };
}
