// The scanned surfaces of the town as two texture arrays, one layer per surface. One small file
// shows all of them blurred before the first frame; the sharp ones follow while the game runs, the
// ones that lie in front of the player first. A town may bring a set of its own on top of the common
// one: a surface of the same name takes the place of the common one, the others are added.
import type { LayerArray } from './blocks/layer-press';
import type { RawGl } from './city-layer';
import type { LayerDecoder } from './layer-decoder';
import type { LayerSides, LayerWorkshop } from './layer-workshop';
import type { LookSources, SurfaceEntry } from './look-table';
import { createSmallLayers } from './small-layers';

/** `public/assets/surfaces/surfaces.json`, written by tools/surfaces/pack.py: most seen first. */
export interface SurfaceManifest {
  /** Side of a tile of `previews.webp`, pixels. */
  previewSide: number;
  /** Side of `<name>-small.webp`, pixels. */
  smallSide: number;
  surfaces: SurfaceFacts[];
}
interface SurfaceFacts {
  name: string;
  sizeM: number;
  mean: [number, number, number];
  rough: number;
}

export const SURFACES_ROOT = '/assets/surfaces';
const FALLBACK = 'plaster_smooth';

/** A surface and the folder its pictures lie in. */
export interface LaidSurface extends SurfaceFacts {
  root: string;
}

/** The layers of a town: the common surfaces with those of the town put over them by name. */
export function layTownSurfaces(
  common: readonly LaidSurface[],
  own: readonly LaidSurface[],
): LaidSurface[] {
  const named = new Map(own.map(surface => [surface.name, surface]));
  const known = new Set(common.map(({ name }) => name));
  return [
    ...common.map(surface => named.get(surface.name) ?? surface),
    ...own.filter(({ name }) => !known.has(name)),
  ];
}
/** Decoded pictures that wait for the press; each takes up to 5 MB. */
const DECODED_AHEAD = 2;

export interface SurfaceLibrary extends Pick<LookSources, 'surface'> {
  /** The arrays to draw with now; they change once, when the compressed ones take over. */
  colours: WebGLTexture;
  reliefs: WebGLTexture;
  /** Names of the layers in their order. */
  readonly names: readonly string[];
  /** Pixels along the side of a colour layer and of a relief layer. */
  readonly size: number;
  readonly reliefSize: number;
  /**
   * For shaders that name their surfaces: `SCAN_SAND` = vec2(layer, repeats per metre) and
   * `MEAN_SAND` = its average linear colour, and so on for every surface.
   */
  readonly defines: readonly string[];
  /** Loads the sharp pictures; resolves when the last one is on the GPU. */
  sharpen(): Promise<void>;
  dispose(): void;
}

/** Surfaces somebody asked for come first, then the order of the manifest. Takes the next one out. */
export function takeNext(left: number[], asked: ReadonlySet<number>): number | undefined {
  const at = left.findIndex(layer => asked.has(layer));
  return left.splice(Math.max(at, 0), 1)[0];
}

/** Ready as soon as the previews can be drawn. */
export async function loadSurfaces(
  gl: WebGL2RenderingContext,
  raw: RawGl,
  decoder: LayerDecoder,
  opening: Promise<LayerWorkshop>,
  /** What the workshop was asked for. */
  sides: LayerSides,
  onProblem: (message: string) => void,
  /** Folder of the surfaces only this town has, below `SURFACES_ROOT`. */
  town?: string,
): Promise<SurfaceLibrary> {
  const openSet = async (root: string) => {
    const response = await fetch(`${root}/surfaces.json`);
    if (!response.ok) throw new Error(`${response.status} ${root}/surfaces.json`);
    const manifest = (await response.json()) as SurfaceManifest;
    const pictures = await decoder.decode({
      kind: 'previews',
      colours: `${root}/previews.webp`,
      side: manifest.previewSide,
      count: manifest.surfaces.length,
    });
    const laid = manifest.surfaces.map((facts): LaidSurface => ({ ...facts, root }));
    return { ...manifest, laid, preview: new Map(laid.map((one, i) => [one, pictures[i]!])) };
  };
  const [common, own] = await Promise.all([
    openSet(SURFACES_ROOT),
    // Without its own set a town still has walls: names it does not know become plaster.
    town
      ? openSet(`${SURFACES_ROOT}/${town}`).catch((error: unknown) => {
          onProblem(`Поверхні міста «${town}»: ${String(error)}`);
          return null;
        })
      : null,
  ]);
  const { previewSide, smallSide } = common;
  const surfaces = layTownSurfaces(common.laid, own?.laid ?? []);
  const entries = new Map<string, SurfaceEntry>(
    surfaces.map(({ name, sizeM, mean, rough }, layer) => [name, { layer, sizeM, mean, rough }]),
  );
  const previews = surfaces.map(surface => {
    const { colours, reliefs } = (common.preview.get(surface) ?? own?.preview.get(surface))!;
    return { colours: colours as Uint8Array, reliefs: reliefs! };
  });

  const asked = new Set<number>();
  let disposed = false;
  const library: SurfaceLibrary = {
    ...raw(() => ({
      colours: createSmallLayers(
        gl,
        'colour',
        previewSide,
        previews.map(({ colours }) => colours),
      ),
      reliefs: createSmallLayers(
        gl,
        'pair',
        previewSide,
        previews.map(({ reliefs }) => reliefs),
      ),
    })),
    names: surfaces.map(({ name }) => name),
    size: sides.colour,
    reliefSize: sides.pair,
    defines: surfaces.flatMap(({ name, sizeM, mean }, layer) => [
      `SCAN_${name.toUpperCase()} vec2(${layer}.0, ${(1 / sizeM).toFixed(5)})`,
      `MEAN_${name.toUpperCase()} vec3(${mean.map(v => v.toFixed(4)).join(', ')})`,
    ]),
    surface(name) {
      const entry = entries.get(name) ?? entries.get(FALLBACK);
      if (!entry) return { layer: 0, sizeM: 2, mean: [0.5, 0.5, 0.5], rough: 0.9 };
      asked.add(entry.layer);
      return entry;
    },
    async sharpen() {
      await blownUp;
      if (disposed) return;
      const left = surfaces.map((_, layer) => layer);
      await Promise.all(Array.from({ length: DECODED_AHEAD }, () => sharpenSome(left)));
    },
    dispose() {
      disposed = true;
      dropTextures();
    },
  };

  function dropTextures(): void {
    gl.deleteTexture(library.colours);
    gl.deleteTexture(library.reliefs);
  }

  /** The big arrays begin as the previews blown up, so nobody sees them take over. */
  async function blowUp(): Promise<[LayerArray, LayerArray] | undefined> {
    const { queue, createArray } = await opening;
    if (disposed || queue.closed) return;
    const colours = createArray('colour', surfaces.length);
    const reliefs = createArray('pair', surfaces.length);
    await Promise.all(
      previews.flatMap((preview, layer) => [
        queue.add(colours, layer, { data: preview.colours, side: previewSide }),
        queue.add(reliefs, layer, { data: preview.reliefs, side: previewSide }),
      ]),
    );
    if (disposed || queue.closed) return;
    raw(dropTextures);
    library.colours = colours.texture;
    library.reliefs = reliefs.texture;
    return [colours, reliefs];
  }
  const blownUp = blowUp();

  async function sharpenSome(left: number[]): Promise<void> {
    const { sides: made, queue } = await opening;
    const layers = await blownUp;
    if (!layers) return;
    const [colours, reliefs] = layers;
    const small = made.colour <= smallSide ? '-small' : '';
    for (let layer; !disposed && !queue.closed && (layer = takeNext(left, asked)) !== undefined;) {
      const { name, root } = surfaces[layer]!;
      try {
        const [sharp] = await decoder.decode({
          kind: 'surface',
          colours: `${root}/${name}${small}.webp`,
          relief: `${root}/${name}-r.webp`,
          side: made.colour,
          reliefSide: made.pair,
        });
        if (disposed) return;
        await Promise.all([
          queue.add(colours, layer, { data: sharp!.colours, side: made.colour }),
          queue.add(reliefs, layer, { data: sharp!.reliefs!, side: made.pair }),
        ]);
      } catch (error) {
        onProblem(`Поверхня «${name}»: ${String(error)}`);
      }
    }
  }
  return library;
}
