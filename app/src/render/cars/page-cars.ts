// Cars on the pages of the town: starts the worker that makes the models, hands their catalogue to
// traffic, parked cars and the player's garage, and gives the renderer a layer that draws them.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import {
  CAR_MANIFEST_URL,
  findCarSpec,
  parseCarManifest,
  type CarModelSpec,
} from '../../traffic/car-catalog';
import type { CarLibrary } from '../../traffic/car-library';
import { buildCarGeometry, CAR_DIMENSIONS, CAR_KINDS, type CarKind } from '../../traffic/car-model';
import { setCarRenderer } from '../../traffic/car-renderer';
import { CYBERTRUCK_SIZE } from '../../drive/hero/cybertruck-geometry';
import { CYBERTRUCK_MODEL } from '../../drive/water-rules';
import { getHeightfieldState } from '../city-heightfield';
import { publicUrl } from '../public-url';
import type { CityContext } from '../city/city-layer';
import { createCarLayer, type CarLayer } from './car-layer';
import { createRearBuses, rearBusModel, type RearBuses } from './rear-buses';
import { createCarLists } from './car-lists';
import { packCar, type PackedCar } from './car-pack';
import { picturePlace } from './car-picture';
import { layoutSheet, sheetBytes, uploadSheet } from './car-sheet';
import { createCarStock } from './car-stock';
import { receiveCars, PLATES, PANELS, type NamedPicture } from './car-delivery';
import type { CarOrder, CarsRequest } from './car-worker';

export type CarQuality = 'low' | 'medium' | 'high';

const TRIANGLE_BUDGET: Record<CarQuality, number> = { low: 40_000, medium: 160_000, high: 320_000 };
/** On High, fit two 1024 px pictures across with a 16 px rim each. */
const PICTURE_SIDE: Record<CarQuality, number> = { low: 512, medium: 1024, high: 2080 };
const FAR_WHEEL_M = 0.33;

export interface PageCars {
  readonly layer: CarLayer;
  /** The catalogue; its meshes are only places in the world. */
  readonly library: Promise<CarLibrary>;
}

export interface PageCarsOptions {
  scene: Scene;
  context: CityContext;
  quality: CarQuality;
  refreshSun(): void;
  rearBuses?: RearBuses;
  onProblem(message: string): void;
}

const farId = (kind: CarKind): string => `far/${kind}`;

async function loadSpecs(signal: AbortSignal): Promise<CarModelSpec[]> {
  const response = await fetch(publicUrl(CAR_MANIFEST_URL), { cache: 'no-cache', signal });
  if (!response.ok) throw new Error(`car manifest: HTTP ${response.status}`);
  const specs = parseCarManifest(await response.json());
  if (!specs) throw new Error('car manifest is malformed');
  return specs;
}

const nextTask = (): Promise<void> => new Promise(done => setTimeout(done));

/** The distant look of every car of a kind. */
function silhouette(kind: CarKind): PackedCar {
  const { positions, normals, colors, indices } = buildCarGeometry(kind);
  const geometry = {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    uvs: null,
    colours: Uint8Array.from(colors, value => Math.round(value * 255)),
    wheels: null,
    indices: Uint32Array.from(indices),
  };
  const size = CAR_DIMENSIONS[kind];
  return packCar([geometry], { id: farId(kind), size, wheelRadius: () => FAR_WHEEL_M });
}

/** The game's own car first: the player may already sit in it. */
function ordersOf(specs: readonly CarModelSpec[]): CarOrder[] {
  const root = CAR_MANIFEST_URL.replace(/\/[^/]*$/, '');
  return [
    { id: 'hero/sedan', hero: 'sedan', size: CAR_DIMENSIONS.sedan },
    { id: CYBERTRUCK_MODEL, hero: 'cybertruck', size: CYBERTRUCK_SIZE },
    // The player's own car before the others.
    ...[...specs]
      .sort((a, b) => Number(b.role === 'hero') - Number(a.role === 'hero'))
      .map(({ id, file, wheels, length, width, height, sha256 }): CarOrder => {
        const size = { length, width, height };
        return {
          id,
          url: `${root}/${file}?c=${sha256.slice(0, 10)}`,
          size,
          ...(wheels && { wheels }),
        };
      }),
  ];
}

export function createPageCars(options: PageCarsOptions): PageCars {
  const { scene, context, quality, onProblem } = options;
  const { gl, raw } = context;
  const { texture: heights, meta } = getHeightfieldState(scene)!;
  const lists = createCarLists(context.lean);
  const stock = createCarStock(context);
  const buses = !context.lean && options.rearBuses;
  const layer = createCarLayer(context, {
    ...(buses && { rearBuses: createRearBuses(stock, buses) }),
    lists,
    stock,
    triangleBudget: TRIANGLE_BUDGET[quality],
    picture: () => ({
      height: context.engine.getRenderHeight(),
      fov: scene.activeCamera?.fov ?? 0.8,
    }),
    refreshSun: options.refreshSun,
    heights: heights.getInternalTexture()!._hardwareTexture!.underlyingResource as WebGLTexture,
    metresOfRed: 255 * meta.heightScale,
  });
  context.memory.add('layers', 'машини', () => stock.bytes + pictureBytes);
  setCarRenderer(scene, lists);
  const shapes = CAR_KINDS.map(silhouette);
  if (buses) shapes.push(rearBusModel('city'), rearBusModel('intercity'));
  raw(() => stock.addMany(shapes));

  const controller = new AbortController();
  const { signal } = controller;
  const textureLimit = context.engine.getCaps().maxTextureSize;
  const highDetail = quality === 'high' && !context.lean && textureLimit >= PICTURE_SIDE.high;
  const side = PICTURE_SIDE[quality === 'high' && !highDetail ? 'medium' : quality];
  let pictureBytes = 0;

  /** Keep the starting cars available immediately. Traffic waits for the full library. */
  async function receiveModels() {
    let specs: readonly CarModelSpec[] = [];
    const traffic: PackedCar[] = [];
    const kindOf = (id: string): CarKind => findCarSpec(specs, id)?.kind ?? 'sedan';
    const upload = (batch: PackedCar[]) =>
      raw(() => stock.addMany(batch, id => stock.find(farId(kindOf(id)))));
    const worker = new Worker(new URL('./car-worker.ts', import.meta.url), { type: 'module' });
    // Fetch the manifest while the browser starts the car worker.
    const request = async (): Promise<CarsRequest> => {
      specs = await loadSpecs(signal);
      return {
        orders: ordersOf(specs),
        finest: context.lean ? 1 : 0,
        highDetail,
        pictureSide: side,
      };
    };
    const pictures = await receiveCars(worker, request, signal, {
      car(packed) {
        const spec = findCarSpec(specs, packed.id);
        if (!spec || spec.role === 'hero') upload([packed]);
        else traffic.push(packed);
      },
      finish: () => upload(traffic),
      onProblem,
    });
    return { pictures, specs };
  }

  async function showPictures(pictures: readonly NamedPicture[]): Promise<void> {
    const bitmaps = pictures.map(({ picture }) => picture);
    let layout;
    try {
      layout = layoutSheet(
        pictures.map(p => p.area ?? p.picture),
        side,
        textureLimit,
      );
    } catch (error) {
      for (const image of bitmaps) image.close();
      throw error;
    }
    // Babylon already read the limits. Asking GL again after texStorage3D can stall the upload.
    const { maxAnisotropy } = context.engine.getCaps();
    const texture = await uploadSheet(gl, raw, bitmaps, layout, maxAnisotropy, nextTask, signal);
    if (signal.aborted) {
      gl.deleteTexture(texture);
      signal.throwIfAborted();
    }
    layer.setPictures(texture);
    pictureBytes = sheetBytes(layout);
    pictures.forEach(({ id }, i) => {
      const cell = layout.cells[i]!;
      const uv = picturePlace(cell, layout);
      if (id === PLATES || id === PANELS) stock.placeShared(id, cell.layer, uv);
      else stock.place(id, cell.layer, uv);
    });
  }

  async function load(): Promise<CarLibrary> {
    const { pictures, specs } = await receiveModels();
    await showPictures(pictures);
    const loaded = specs.filter(({ id }) => stock.find(id));
    if (!loaded.length) throw new Error('no car models loaded');
    return {
      specs: loaded,
      spec: id => findCarSpec(loaded, id),
      createMesh: (id, name) => (stock.find(id) ? new Mesh(name, scene) : null),
      dispose: () => undefined,
    };
  }

  // A worker can report an error before traffic has subscribed to the library.
  const library = load();
  library.catch(() => undefined);
  return {
    layer: {
      ...layer,
      dispose() {
        controller.abort();
        setCarRenderer(scene, null);
        layer.dispose();
      },
    },
    library,
  };
}
