/// <reference lib="webworker" />
// Makes the cars of the page renderer away from the main thread: reads the files, adds the wheels,
// packs the vertices, decodes the pictures, draws the number plates.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { cybertruckGeometry, CYBERTRUCK_WHEEL } from '../../drive/hero/cybertruck-geometry';
import { heroGeometry } from '../../drive/hero/hero-geometry';
import { HERO_SPECS } from '../../drive/hero/hero-spec';
import { WHEEL_KIND } from '../../traffic/car-parts';
import { withWheels, type CarGeometryData, type WheelSpec } from '../../traffic/car-wheels';
import { decodeMeshoptGlb } from '../tile-decode';
import { refinePanels } from './car-curves';
import { carDownloads } from './car-downloads';
import { fitBody } from './car-fittings';
import { readCarFile } from './car-file';
import { packCar, type CarSize, type PackedCar } from './car-pack';
import { carCabin } from './cabin-shell';
import { carWipers } from './car-wipers';
import { withoutFixedWipers } from './car-wiper-mounts';
import { drawInstruments } from './cabin-instruments';
import { sampledArea } from './car-picture';
import type { PictureArea } from './car-sheet';
import { drawPlates } from './car-plates';

/** A model to load, or the game's own car (`hero`). */
export interface CarOrder {
  id: string;
  size: CarSize;
  url?: string;
  hero?: 'sedan' | 'hatchback' | 'van' | 'cybertruck';
  wheels?: { front: WheelSpec; rear: WheelSpec };
}

export interface CarsRequest {
  orders: CarOrder[];
  /** Levels finer than this stay in the file: phones never draw them. */
  finest: number;
  highDetail: boolean;
  /** Longest side of a picture, pixels. */
  pictureSide: number;
}

export type CarsReply =
  | { id: string; packed: PackedCar; picture: ImageBitmap | null; area?: PictureArea }
  | { id: string; error: string }
  | { plates: ImageBitmap; panels: ImageBitmap }
  | { done: true };

/** Triangles of the game's own car at each level, and how far its surface may move, m. */
const HERO_LEVELS = [
  [Infinity, 0],
  [15_000, 0.006],
  [6_000, 0.02],
  [2_200, 0.05],
] as const;

async function heroLevels(kind: NonNullable<CarOrder['hero']>): Promise<CarGeometryData[]> {
  const made = kind === 'cybertruck' ? cybertruckGeometry() : heroGeometry(kind);
  const full: CarGeometryData = {
    positions: new Float32Array(made.positions),
    normals: new Float32Array(made.normals),
    uvs: null,
    colours: new Uint8Array(made.colours),
    wheels: new Float32Array(made.wheels),
    indices: new Uint32Array(made.indices),
  };
  const { MeshoptSimplifier } = await import('meshoptimizer/simplifier');
  await MeshoptSimplifier.ready;
  return HERO_LEVELS.map(([triangles, error]) =>
    triangles === Infinity
      ? full
      : {
          ...full,
          indices: MeshoptSimplifier.simplifyWithAttributes(
            full.indices as Uint32Array<ArrayBuffer>,
            full.positions,
            3,
            full.normals,
            3,
            [0.4, 0.4, 0.4],
            null,
            triangles * 3,
            error,
            ['ErrorAbsolute', 'Prune', 'Permissive'],
          )[0],
        },
  );
}

/** Drops the vertices no triangle of this level uses. */
function compact(level: CarGeometryData): CarGeometryData {
  const { positions, normals, uvs, colours, wheels, indices } = level;
  const place = new Map<number, number>();
  const renamed = Uint32Array.from(indices, index => {
    let to = place.get(index);
    if (to === undefined) place.set(index, (to = place.size));
    return to;
  });
  const from = [...place.keys()];
  const take = <T extends Float32Array | Uint8Array>(data: T, width: number): T => {
    const out = new (data.constructor as new (n: number) => T)(from.length * width);
    from.forEach((source, v) => {
      for (let k = 0; k < width; k++) out[v * width + k] = data[source * width + k]!;
    });
    return out;
  };
  return {
    positions: take(positions, 3),
    normals: take(normals, 3),
    uvs: uvs && take(uvs, 2),
    colours: take(colours, 4),
    wheels: wheels && take(wheels, 4),
    indices: renamed,
  };
}

async function picture(
  { bytes, type }: { bytes: Uint8Array<ArrayBuffer>; type: string },
  side: number,
): Promise<ImageBitmap> {
  const blob = new Blob([bytes], { type });
  // The alpha tells sheet from glass: it must never be multiplied into the colours.
  const plain = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const;
  const whole = await createImageBitmap(blob, plain);
  const scale = side / Math.max(whole.width, whole.height);
  if (scale >= 1) return whole;
  const resizeWidth = Math.round(whole.width * scale);
  const resizeHeight = Math.round(whole.height * scale);
  whole.close();
  return createImageBitmap(blob, {
    ...plain,
    resizeWidth,
    resizeHeight,
    resizeQuality: 'high',
  });
}

async function make(
  { id, size, hero, wheels }: CarOrder,
  { finest, highDetail, pictureSide }: CarsRequest,
  bytes: ArrayBuffer | null,
): Promise<{ packed: PackedCar; picture: ImageBitmap | null }> {
  const cabin = carCabin(id, finest !== 0, wheels);
  let wipers = finest === 0 ? carWipers(id) : undefined;
  if (hero) {
    const levels = (await heroLevels(hero)).slice(finest).map(compact);
    const wheelRadius =
      hero === 'cybertruck' ? CYBERTRUCK_WHEEL.radius : HERO_SPECS[hero].wheelRadius;
    return {
      packed: packCar(levels, { id, size, cabin, wipers, wheelRadius: () => wheelRadius }),
      picture: null,
    };
  }
  const file = readCarFile(await decodeMeshoptGlb(bytes!, MeshoptDecoder));
  const { levels: bodies, wheels: own } = file;
  if (!bodies.length) throw new Error('no body');
  const first = Math.min(finest, bodies.length - 1);
  const levels = bodies.slice(first).map((body, index) => {
    const level = index + first;
    if (level === 0 && wipers) {
      const bare = withoutFixedWipers(body, id);
      if (bare) body = bare;
      else wipers = undefined;
    }
    const detailed = highDetail && level === 0;
    const shell = fitBody(detailed ? refinePanels(body) : body, id, size.height, level, finest);
    const wheel = own[Math.min(level, own.length - 1)];
    return wheels ? withWheels(shell, wheels, level, wheel, id, detailed) : shell;
  });
  const radiusOf = (kind: number): number =>
    (kind === WHEEL_KIND.front ? wheels?.front : wheels?.rear)?.radius ?? 0.3;
  return {
    packed: packCar(levels, { id, size, cabin, wipers, wheelRadius: radiusOf }),
    picture: file.picture && (await picture(file.picture, pictureSide)),
  };
}

const answer = (reply: CarsReply, transfer: Transferable[] = []): void =>
  postMessage(reply, transfer);

self.onmessage = async ({ data }: MessageEvent<CarsRequest>) => {
  for await (const download of carDownloads(data)) {
    const { order } = download;
    const { id } = order;
    try {
      if ('error' in download) throw download.error;
      const { packed, picture } = await make(order, data, download.bytes);
      const buffers = [packed.vertices.buffer, packed.indices.buffer, packed.row.buffer];
      const area = picture ? sampledArea(packed.vertices, picture) : undefined;
      answer({ id, packed, picture, area }, picture ? [...buffers, picture] : buffers);
    } catch (error) {
      answer({ id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  const plates = drawPlates(data.pictureSide);
  const panels = drawInstruments(data.pictureSide);
  answer({ plates, panels }, [plates, panels]);
  answer({ done: true });
};
