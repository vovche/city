import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Material } from '@babylonjs/core/Materials/material';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import { HttpError, fetchCached } from '../app/world-cache';

/**
 * Shared atlases (OKH-W2-B4). The tiler writes identical textures once to `atlases/<sha>.<ext>` and every tile
 * GLB points at them by relative URI. glTF import still builds one Texture per tile, so after each import the
 * duplicates are swapped for the first Texture seen for that file; the duplicates are disposed and one GPU
 * texture serves all tiles. The shared Texture is released by the existing orphan sweep only when no material
 * of any live tile uses it any more.
 */

const ATLAS_URI = /atlases\/[0-9a-f]{16}\.[a-z0-9]+$/;

const SLOTS = [
  'diffuseTexture',
  'ambientTexture',
  'opacityTexture',
  'emissiveTexture',
  'bumpTexture',
  'lightmapTexture',
  'specularTexture',
  'reflectionTexture',
  'refractionTexture',
  'albedoTexture',
  'metallicTexture',
  'reflectivityTexture',
] as const;

/** One cache per scene: shared textures are scene resources. */
const caches = new WeakMap<Scene, Map<string, BaseTexture>>();

type SamplerLike = BaseTexture & {
  url?: string | null;
  wrapU?: number;
  wrapV?: number;
  uOffset?: number;
  vOffset?: number;
  uScale?: number;
  vScale?: number;
};

/** Directory (with trailing slash) of a tile URL, query and hash dropped. */
function directoryOf(url: string): string {
  const clean = url.split(/[?#]/)[0] ?? url;
  return clean.slice(0, clean.lastIndexOf('/') + 1);
}

/**
 * Atlas bytes by absolute URL, as object URLs: each atlas file is requested from the network once per
 * session, however many tiles reference it. The glTF loader still decodes it per tile, but from memory.
 */
const atlasBlobs = new Map<string, Promise<string>>();

async function fetchAtlasBlob(url: string): Promise<string> {
  const res = await fetchCached(url);
  if (!res.ok) throw new HttpError(res.status, url);
  return URL.createObjectURL(await res.blob());
}

/** Absolute URL of every atlas uri seen by the resolver: where its relief companion lives. */
const atlasAbsolute = new Map<string, string>();

/** Forgets every cached atlas download (tests; a new session). Object URLs are released. */
export function resetAtlasDownloads(): void {
  for (const blob of atlasBlobs.values()) {
    void blob.then(
      url => URL.revokeObjectURL(url),
      () => undefined,
    );
  }
  atlasBlobs.clear();
  atlasAbsolute.clear();
}

/**
 * glTF loader hook (`preprocessUrlAsync`): tiles are imported from a blob URL (see `resolveCachedAsset`), so the
 * relative atlas URI would resolve against the blob; point it at the atlas next to the real tile URL instead,
 * and hand the loader a cached object URL so the file crosses the network once.
 */
export function atlasUrlResolver(tileUrl: string): (url: string) => Promise<string> {
  const base = directoryOf(tileUrl);
  return async url => {
    const match = ATLAS_URI.exec(url.split(/[?#]/)[0] ?? url);
    if (!match) return url;
    const absolute = base + match[0];
    atlasAbsolute.set(match[0], absolute);
    if (typeof fetch !== 'function' || typeof URL.createObjectURL !== 'function') return absolute;
    let download = atlasBlobs.get(absolute);
    if (!download) {
      download = fetchAtlasBlob(absolute);
      atlasBlobs.set(absolute, download);
      // A failed download is retried by the next tile instead of poisoning the session.
      download.catch(() => {
        if (atlasBlobs.get(absolute) === download) atlasBlobs.delete(absolute);
      });
    }
    try {
      return await download;
    } catch {
      return absolute;
    }
  };
}

/** The atlas file a texture was loaded from, with its sampler state, or null for embedded textures. */
export function atlasKey(texture: BaseTexture): string | null {
  const t = texture as SamplerLike;
  const match = t.url ? ATLAS_URI.exec(t.url) : null;
  if (!match) return null;
  const sampler = [
    t.wrapU,
    t.wrapV,
    t.samplingMode,
    t.uOffset,
    t.vOffset,
    t.uScale,
    t.vScale,
    t.coordinatesIndex,
    t.hasAlpha ? 1 : 0,
  ];
  return `${match[0]}|${sampler.join(',')}`;
}

/** Borrow an already uploaded static albedo with the exact glTF sampler.
 * The caller attaches it to a material synchronously before any further await. */
export function sharedAtlas(
  scene: Scene,
  uri: string,
  u: number,
  v: number,
  mask: boolean,
): Texture | undefined {
  const sampler = [u, v, Texture.TRILINEAR_SAMPLINGMODE, 0, 0, 1, 1, 0, mask ? 1 : 0];
  const key = uri + '|' + sampler.join(',');
  const texture = caches.get(scene)?.get(key);
  return texture instanceof Texture &&
    texture.isReady() &&
    texture.getInternalTexture() &&
    atlasKey(texture) === key
    ? texture
    : undefined;
}

/**
 * Points every material slot that holds a duplicate atlas Texture at the shared one and disposes the duplicate.
 * Returns how many duplicates were folded away.
 */
export function shareAtlasTextures(scene: Scene, materials: readonly Material[]): number {
  let cache = caches.get(scene);
  if (!cache) {
    cache = new Map();
    caches.set(scene, cache);
  }
  const shared = cache;
  const replaced = new Map<BaseTexture, BaseTexture>();
  for (const material of materials) {
    const bag = material as unknown as Record<string, unknown>;
    for (const slot of SLOTS) {
      const texture = bag[slot] as BaseTexture | null | undefined;
      if (!texture || typeof texture.dispose !== 'function') continue;
      const key = atlasKey(texture);
      if (key === null) continue;
      let target = replaced.get(texture);
      if (!target) {
        const known = shared.get(key);
        if (!known) {
          shared.set(key, texture);
          const uri = ATLAS_URI.exec(key.split('|')[0] ?? '')?.[0];
          if (uri && RELIEF_FAMILY.test(material.name ?? '')) loadAtlasRelief(scene, texture, uri);
          texture.onDisposeObservable.addOnce(() => {
            if (shared.get(key) === texture) shared.delete(key);
          });
          target = texture;
        } else {
          target = known;
        }
        replaced.set(texture, target);
      }
      if (target !== texture) bag[slot] = target;
    }
  }
  let folded = 0;
  for (const [duplicate, target] of replaced) {
    if (duplicate === target) continue;
    duplicate.dispose();
    folded++;
  }
  return folded;
}

/**
 * Relief companions of the facade atlases (OKH-W3-B1): `<atlas>-nha.webp`, RGBA = normal.x, normal.y,
 * height, AO, drawn by the generator from the same layout as the atlas. One per shared atlas Texture;
 * the facade and window plugins read it by the atlas Texture they find on a material.
 */
export type AtlasReliefState = 'loading' | 'ready' | 'failed';

export interface AtlasRelief {
  state: AtlasReliefState;
  texture: BaseTexture | null;
}

/** Atlases that carry a relief companion; the other atlases (street, sign, brick) never request one. */
const RELIEF_FAMILY = /house[-_]facade|kit[-_]atlas/i;

const reliefs = new WeakMap<BaseTexture, AtlasRelief>();

export function getAtlasRelief(atlas: BaseTexture | null | undefined): AtlasRelief | undefined {
  return atlas ? reliefs.get(atlas) : undefined;
}

/** URL of the relief file next to an atlas file. */
export function reliefUrlOf(atlasUrl: string): string {
  return atlasUrl.replace(/\.[a-z0-9]+$/, '-nha.webp');
}

function markUsers(scene: Scene, atlas: BaseTexture): void {
  for (const material of scene.materials) {
    const user = material as unknown as { diffuseTexture?: unknown; albedoTexture?: unknown };
    if (user.diffuseTexture === atlas || user.albedoTexture === atlas) {
      material.markAsDirty(Material.MiscDirtyFlag);
      material.markDirty(false);
    }
  }
}

/**
 * Attaches a ready relief texture to an atlas (the loader, and tests). The texture is owned by the
 * atlas: it is disposed with it. Materials using the atlas recompile once to switch the look on.
 */
export function setAtlasRelief(
  scene: Scene,
  atlas: BaseTexture,
  texture: BaseTexture | null,
): void {
  const entry = reliefs.get(atlas) ?? { state: 'loading' as AtlasReliefState, texture: null };
  const first = !reliefs.has(atlas);
  entry.state = texture ? 'ready' : 'failed';
  entry.texture = texture;
  reliefs.set(atlas, entry);
  if (first) {
    atlas.onDisposeObservable.addOnce(() => {
      entry.texture?.dispose();
      reliefs.delete(atlas);
    });
  }
  markUsers(scene, atlas);
}

/** Starts the relief download of an atlas; a missing file (older package) leaves the plain look. */
function loadAtlasRelief(scene: Scene, atlas: BaseTexture, atlasUri: string): void {
  const absolute = atlasAbsolute.get(atlasUri);
  if (!absolute || typeof fetch !== 'function' || typeof URL.createObjectURL !== 'function') return;
  reliefs.set(atlas, { state: 'loading', texture: null });
  atlas.onDisposeObservable.addOnce(() => {
    reliefs.get(atlas)?.texture?.dispose();
    reliefs.delete(atlas);
  });
  void (async () => {
    try {
      const res = await fetchCached(reliefUrlOf(absolute));
      if (!res.ok) throw new HttpError(res.status, absolute);
      const objectUrl = URL.createObjectURL(await res.blob());
      const sampler = atlas as SamplerLike;
      const texture = new Texture(
        objectUrl,
        scene,
        false,
        false, // invertY: the glTF loader leaves the atlas unflipped, the relief must match it
        Texture.TRILINEAR_SAMPLINGMODE,
        () => {
          URL.revokeObjectURL(objectUrl);
          if (reliefs.get(atlas)?.state === 'loading') setAtlasRelief(scene, atlas, texture);
          else texture.dispose();
        },
        () => {
          URL.revokeObjectURL(objectUrl);
          texture.dispose();
          if (reliefs.get(atlas)) setAtlasRelief(scene, atlas, null);
        },
        null,
        false,
        undefined,
        'image/webp',
      );
      texture.name = reliefUrlOf(atlasUri);
      if (sampler.wrapU !== undefined) texture.wrapU = sampler.wrapU;
      if (sampler.wrapV !== undefined) texture.wrapV = sampler.wrapV;
      texture.gammaSpace = false;
    } catch {
      if (reliefs.get(atlas)) setAtlasRelief(scene, atlas, null);
    }
  })();
}
