import { QUALITIES, type Quality } from '../quality-levels';

export interface Spec {
  width: number;
  height: number;
  space: 'srgb' | 'linear';
  bc7: string;
  astc: string;
  webp: string;
}
export type ArtEntry = Record<Quality, Spec> & {
  /** Legacy top-tier art textures: the current high level uses them when present. */
  film?: Spec;
  metres?: number;
  pivotUV?: [number, number];
};
export interface ArtLod {
  url: string;
  triangles: number;
  lights: Record<'day' | 'dusk' | 'night', string>;
  materials: Record<string, string>;
}
export interface ArtCatalog {
  version: 1;
  textures: Record<string, ArtEntry>;
  objects: Record<'station' | 'house', { title: string; lods: ArtLod[] }>;
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid city art catalog');
}

export function artUrl(path: string): string {
  check(
    typeof path === 'string' &&
      path.split('/').every(s => /^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(s)),
  );
  return '/assets/okh-nb3/' + path;
}

function record(value: unknown): asserts value is Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value));
}
function dimension(n: unknown) {
  return typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 16384;
}

export function parseCatalog(data: unknown): ArtCatalog {
  record(data);
  check(data.version === 1);
  record(data.textures);
  record(data.objects);
  const catalog = data as unknown as ArtCatalog;
  for (const entry of Object.values(catalog.textures)) {
    record(entry);
    if (entry.metres !== undefined) check(Number.isFinite(entry.metres) && entry.metres > 0);
    if (entry.pivotUV !== undefined)
      check(
        Array.isArray(entry.pivotUV) &&
          entry.pivotUV.length === 2 &&
          entry.pivotUV.every(Number.isFinite),
      );
    const checkSpec = (spec: unknown) => {
      record(spec);
      check(dimension(spec.width) && dimension(spec.height));
      check(spec.space === 'srgb' || spec.space === 'linear');
      check(
        typeof spec.bc7 === 'string' &&
          typeof spec.astc === 'string' &&
          typeof spec.webp === 'string',
      );
      artUrl(spec.bc7 as string);
      artUrl(spec.astc as string);
      artUrl(spec.webp as string);
    };
    for (const q of QUALITIES) checkSpec(entry[q]);
    if (entry.film !== undefined) checkSpec(entry.film);
  }
  for (const obj of [catalog.objects.station, catalog.objects.house]) {
    check(typeof obj?.title === 'string' && Array.isArray(obj.lods) && obj.lods.length);
    for (const lod of obj.lods) {
      artUrl(lod.url);
      check(lod.url.endsWith('.glb') && Number.isSafeInteger(lod.triangles) && lod.triangles > 0);
      record(lod.materials);
      record(lod.lights);
      check(Object.keys(lod.materials).length);
      for (const key of [
        ...Object.values(lod.materials),
        lod.lights.day,
        lod.lights.dusk,
        lod.lights.night,
      ]) {
        check(typeof key === 'string' && Object.hasOwn(catalog.textures, key));
      }
    }
  }
  return catalog;
}
