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
import type { CityContext } from '../city/city-layer';
import { textureBytes } from '../city/memory-ledger';
import { createCarLayer, type CarLayer } from './car-layer';
import { createCarLists } from './car-lists';
import { packCar, type PackedCar } from './car-pack';
import { layoutSheet, uploadSheet } from './car-sheet';
import { createCarStock } from './car-stock';
import type { CarOrder, CarsReply, CarsRequest } from './car-worker';

export type CarQuality = 'low' | 'medium' | 'high';

const TRIANGLE_BUDGET: Record<CarQuality, number> = { low: 40_000, medium: 160_000, high: 320_000 };
/** On High, fit two 1024 px pictures across with a 16 px rim each. */
const PICTURE_SIDE: Record<CarQuality, number> = { low: 512, medium: 1024, high: 2080 };
/** Name of the picture with the number plates among those of the models. */
const PLATES = 'plates';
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
  onProblem(message: string): void;
}

interface NamedPicture {
  id: string;
  picture: ImageBitmap;
}

const farId = (kind: CarKind): string => `far/${kind}`;

async function loadSpecs(): Promise<CarModelSpec[]> {
  const response = await fetch(CAR_MANIFEST_URL, { cache: 'no-cache' });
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
  const lists = createCarLists();
  const stock = createCarStock(context);
  const layer = createCarLayer(context, {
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
  raw(() => stock.addMany(CAR_KINDS.map(silhouette)));

  const worker = new Worker(new URL('./car-worker.ts', import.meta.url), { type: 'module' });
  const highDetail =
    quality === 'high' &&
    !context.lean &&
    gl.getParameter(gl.MAX_TEXTURE_SIZE) >= PICTURE_SIDE.high;
  const side = PICTURE_SIDE[quality === 'high' && !highDetail ? 'medium' : quality];
  let disposed = false;
  let pictureBytes = 0;

  /** Keep the starting cars available immediately. Traffic waits for the full library. */
  function receiveModels(specs: readonly CarModelSpec[]): Promise<NamedPicture[]> {
    const pictures: NamedPicture[] = [];
    const traffic: PackedCar[] = [];
    const kindOf = (id: string): CarKind => findCarSpec(specs, id)?.kind ?? 'sedan';
    const upload = (batch: PackedCar[]) =>
      raw(() => stock.addMany(batch, id => stock.find(farId(kindOf(id)))));
    return new Promise((resolve, reject) => {
      worker.onerror = event => reject(new Error(event.message || 'the car worker stopped'));
      worker.onmessage = ({ data }: MessageEvent<CarsReply>) => {
        if (disposed) return;
        try {
          if ('done' in data) {
            upload(traffic);
            traffic.length = 0;
            resolve(pictures);
          } else if ('plates' in data) pictures.push({ id: PLATES, picture: data.plates });
          else if ('error' in data) onProblem(`car ${data.id}: ${data.error}`);
          else {
            const { id, packed, picture } = data;
            const spec = findCarSpec(specs, id);
            if (!spec || spec.role === 'hero') upload([packed]);
            else traffic.push(packed);
            if (picture) pictures.push({ id, picture });
          }
        } catch (error) {
          reject(error);
        }
      };
      const finest = context.lean ? 1 : 0;
      const request: CarsRequest = {
        orders: ordersOf(specs),
        finest,
        highDetail,
        pictureSide: side,
      };
      worker.postMessage(request);
    });
  }

  async function showPictures(pictures: readonly NamedPicture[]): Promise<void> {
    const bitmaps = pictures.map(({ picture }) => picture);
    const layout = layoutSheet(bitmaps, side);
    const texture = await uploadSheet(gl, raw, bitmaps, layout, side, nextTask);
    if (disposed) return gl.deleteTexture(texture);
    layer.setPictures(texture);
    pictureBytes = textureBytes(side, { layers: layout.layers });
    pictures.forEach(({ id }, i) => {
      const cell = layout.cells[i]!;
      if (id !== PLATES) return stock.place(id, cell, side);
      const { x, y, width, height } = cell;
      layer.setPlates(cell.layer, [x / side, y / side, width / side, height / side]);
    });
  }

  async function load(): Promise<CarLibrary> {
    const specs = await loadSpecs();
    const pictures = await receiveModels(specs).finally(() => worker.terminate());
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

  return {
    layer: {
      ...layer,
      dispose() {
        disposed = true;
        worker.terminate();
        setCarRenderer(scene, null);
        layer.dispose();
      },
    },
    library: load(),
  };
}
