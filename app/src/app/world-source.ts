import type { WorldJson } from './world-json';
import type { WorldSource } from '../render/world';
import { worldHashFromBytes } from './sha256';
import {
  parseHeroManifest,
  parseWorldChunks,
  splitWorldChunks,
  type WorldChunkManifest,
} from './world-chunks';
import type { HeroEntry } from '../render/hero-lod';

import { TOWN, TOWNS } from './town';
import { fetchCachedText, pruneWorldCache } from './world-cache';

/** Okhtyrka tile manifest; null (single-GLB fallback) when absent or invalid so old packages keep working. */
async function fetchChunkManifest(url: string): Promise<WorldChunkManifest | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache', priority: 'high' });
    return res.ok ? parseWorldChunks(await res.json()) : null;
  } catch {
    return null;
  }
}

/** Lazy hero full models; undefined when absent/invalid so packages without heroes keep working. */
async function fetchHeroes(
  url: string,
  versioned: (path: string) => string,
  root: string,
): Promise<HeroEntry[] | undefined> {
  try {
    const res = await fetch(url, { cache: 'no-cache', priority: 'high' });
    if (!res.ok) return undefined;
    const heroes = parseHeroManifest(await res.json());
    if (!heroes) return undefined;
    return heroes.map(hero => ({ ...hero, fullUrl: versioned(`${root}/${hero.fullUrl}`) }));
  } catch {
    return undefined;
  }
}

/** `crypto.subtle` only exists in secure contexts; plain http on a LAN address uses the fallback. */
export async function worldHash(text: string): Promise<string | null> {
  return worldHashFromBytes(new TextEncoder().encode(text), globalThis.crypto?.subtle);
}

// A preview uses a pinned URL for every file. Never mix it with an offline copy of the public map.
export async function resolveCitySource(root = TOWN.root) {
  const preview = !TOWNS.some(town => town.root === root);
  const [text, versionText] = await Promise.all([
    preview
      ? fetch(root + '/world.json', { cache: 'no-store' }).then(r => (r.ok ? r.text() : null))
      : fetchCachedText(`${root}/world.json`),
    preview
      ? ''
      : fetch(`${root}/world.version`, { cache: 'no-cache', priority: 'high' })
          .then(res => (res.ok ? res.text() : ''))
          .catch(() => ''),
  ]);
  if (!text) throw new Error(`Не вдалося прочитати ${root}/world.json`);
  const hash = await worldHash(text);
  const assetVersion = versionText.trim().slice(0, 24);
  const version = assetVersion && hash ? `${hash}-${assetVersion}` : hash;
  const versioned = (path: string): string => (!preview && version ? `${path}?v=${version}` : path);
  // Tiles are cached per version; drop the previous release's tiles so the device does not keep ~100 MB twice.
  // The other town keeps its own: its version is not this one.
  const others = TOWNS.filter(town => town.root !== root).map(town => `${town.root}/`);
  if (!preview && version) void pruneWorldCache(version, others);
  const [manifest, heroes] = await Promise.all([
    fetchChunkManifest(versioned(root + '/chunks.json')),
    fetchHeroes(versioned(root + '/heroes.json'), versioned, root),
  ]);
  // No manifest means the 255 MB single GLB would be the only way left: fail loudly instead.
  if (!manifest) throw new Error(`Немає або пошкоджено ${root}/chunks.json: світ не зібрано`);
  const budgetIndex = preview
    ? await fetch(root + '/tile-budget-index.json', { cache: 'no-store' })
        .then(res => (res.ok ? res.json() : null))
        .catch(() => null)
    : undefined;
  const tiles = splitWorldChunks(manifest);
  const packageVersion = versionText.trim() || manifest.world;
  return {
    cityPackage: { worldVersion: packageVersion, manifest, budgetIndex },
    source: {
      cityRoot: root,
      packageVersion,
      glbUrl: versioned(`${root}/${tiles.first.glb}`),
      glbBytes: tiles.first.bytes,
      bctBytes: tiles.first.bctBytes,
      spawnChunkId: tiles.first.id,
      // Every tile, the spawn one included: radius streaming can unload and reload it as well.
      chunks: manifest.chunks.map(c => ({
        id: c.id,
        glbUrl: versioned(`${root}/${c.glb}`),
        glbBytes: c.bytes,
        bctBytes: c.bctBytes,
        centre: c.centre,
        ...(c.bounds ? { bounds: c.bounds } : {}),
        ...(c.far
          ? {
              farUrl: versioned(`${root}/${c.far.glb}`),
              farBytes: c.far.bytes,
              farBctBytes: c.far.bctBytes,
            }
          : {}),
      })),
      json: JSON.parse(text) as WorldJson,
      hash,
      ...(heroes?.length ? { heroes } : {}),
    } satisfies WorldSource,
  };
}

export type EarlyWorld = Promise<Awaited<ReturnType<typeof resolveCitySource>> | null>;

/** The published map, or in Vite dev with `?pkg=preview` the newest locally baked package. */
export async function resolveWorldSource(early?: EarlyWorld) {
  if (
    import.meta.env?.DEV &&
    new URLSearchParams(globalThis.location?.search).get('pkg') === 'preview'
  ) {
    const { latestPackage } = await import('../build/bake-api');
    return resolveCitySource(await latestPackage());
  }
  if (early) {
    const ready = await early;
    if (ready) return ready;
  }
  return resolveCitySource();
}
