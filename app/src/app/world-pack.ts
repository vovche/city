// World package v2: a small root index listing independently published packs, and a pack manifest
// whose sparse tiles are keyed by cell id. Format 1 (today's single Okhtyrka package) stays parsed
// by world-chunks.ts and is presented as one synthetic pack, so the runtime can switch later
// without changing the current package.
import type { WorldChunkEntry, WorldChunkManifest } from './world-chunks';

const SHA = /^[0-9a-f]{8,64}$/i;
const FILE = /^[a-z0-9_./-]+$/i;
const CELL = /^-?\d+_-?\d+$/;

export interface WorldIndexPack {
  id: string;
  url: string;
  tier?: 'base' | 'region' | 'town' | 'corridor';
  hash?: string;
  bounds?: readonly [number, number, number, number];
  route?: string;
}

export interface WorldIndex {
  format: 2;
  release?: string;
  cell?: number;
  packs: WorldIndexPack[];
}

export interface PackFile {
  file: string;
  hash: string;
  bytes: number;
  triangles?: number;
}

export interface PackTile {
  near: PackFile;
  far?: PackFile;
  bounds?: readonly [number, number, number, number];
  meta?: string;
}

export interface WorldPack {
  format: 2;
  pack: string;
  spawn: string;
  manifest: WorldChunkManifest;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

const boundsOf = (raw: unknown): [number, number, number, number] | null => {
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every(finite)) return null;
  const [x0, z0, x1, z1] = raw as [number, number, number, number];
  return x0 < x1 && z0 < z1 ? [x0, z0, x1, z1] : null;
};

/** Strict root index parse; null means a malformed or foreign document. */
export function parseWorldIndex(raw: unknown): WorldIndex | null {
  if (!raw || typeof raw !== 'object') return null;
  const doc = raw as Record<string, unknown>;
  if (doc.format !== 2 || !Array.isArray(doc.packs)) return null;
  const packs: WorldIndexPack[] = [];
  const ids = new Set<string>();
  for (const item of doc.packs) {
    if (!item || typeof item !== 'object') return null;
    const p = item as Record<string, unknown>;
    if (!text(p.id) || !text(p.url) || !FILE.test(p.url) || ids.has(p.id)) return null;
    if (p.hash !== undefined && (!text(p.hash) || !SHA.test(p.hash))) return null;
    if (
      p.tier !== undefined &&
      p.tier !== 'base' &&
      p.tier !== 'region' &&
      p.tier !== 'town' &&
      p.tier !== 'corridor'
    )
      return null;
    const bounds = p.bounds === undefined ? undefined : boundsOf(p.bounds);
    if (p.bounds !== undefined && !bounds) return null;
    if (p.route !== undefined && (!text(p.route) || !FILE.test(p.route))) return null;
    ids.add(p.id);
    packs.push({
      id: p.id,
      url: p.url,
      ...(p.tier !== undefined ? { tier: p.tier } : {}),
      ...(p.hash !== undefined ? { hash: p.hash } : {}),
      ...(bounds ? { bounds } : {}),
      ...(p.route !== undefined ? { route: p.route } : {}),
    });
  }
  return {
    format: 2,
    ...(typeof doc.release === 'string' ? { release: doc.release } : {}),
    ...(finite(doc.cell) && doc.cell > 0 ? { cell: doc.cell } : {}),
    packs,
  };
}

const fileOf = (raw: unknown): PackFile | null => {
  if (!raw || typeof raw !== 'object') return null;
  const f = raw as Record<string, unknown>;
  if (!text(f.file) || !FILE.test(f.file)) return null;
  if (!text(f.hash) || !SHA.test(f.hash)) return null;
  if (!finite(f.bytes) || f.bytes <= 0) return null;
  if (f.triangles !== undefined && (!finite(f.triangles) || f.triangles < 0)) return null;
  return {
    file: f.file,
    hash: f.hash,
    bytes: f.bytes,
    ...(f.triangles !== undefined ? { triangles: f.triangles } : {}),
  };
};

const chunkOf = (id: string, raw: unknown): WorldChunkEntry | null => {
  if (!raw || typeof raw !== 'object') return null;
  const tile = raw as Record<string, unknown>;
  const near = fileOf(tile.near);
  const far = tile.far === undefined ? undefined : fileOf(tile.far);
  if (!near || far === null) return null;
  const bounds = tile.bounds === undefined ? undefined : boundsOf(tile.bounds);
  if (tile.bounds !== undefined && !bounds) return null;
  if (tile.meta !== undefined && !text(tile.meta)) return null;
  const centre: [number, number] = bounds
    ? [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2]
    : [0, 0];
  return {
    id,
    glb: near.file,
    bytes: near.bytes,
    triangles: near.triangles ?? 0,
    centre,
    ...(bounds ? { bounds } : {}),
    ...(far
      ? {
          far: {
            glb: far.file,
            bytes: far.bytes,
            triangles: far.triangles ?? 0,
          },
        }
      : {}),
  };
};

/** Parses a format-2 pack into the same tile manifest the runtime already consumes. */
export function parsePackManifest(raw: unknown): WorldPack | null {
  if (!raw || typeof raw !== 'object') return null;
  const doc = raw as Record<string, unknown>;
  if (doc.format !== 2 || !text(doc.pack) || !text(doc.spawn)) return null;
  if (!doc.tiles || typeof doc.tiles !== 'object' || Array.isArray(doc.tiles)) return null;
  const tiles = doc.tiles as Record<string, unknown>;
  const entries: WorldChunkEntry[] = [];
  for (const [id, tile] of Object.entries(tiles)) {
    if (!CELL.test(id)) return null;
    const chunk = chunkOf(id, tile);
    if (!chunk) return null;
    entries.push(chunk);
  }
  if (!entries.some(c => c.id === doc.spawn)) return null;
  const tileSize = finite(doc.tileSize) && doc.tileSize > 0 ? doc.tileSize : undefined;
  return {
    format: 2,
    pack: doc.pack,
    spawn: doc.spawn,
    manifest: {
      spawn: doc.spawn,
      chunks: entries,
      ...(tileSize !== undefined ? { tileSize } : {}),
    },
  };
}

/** A single format-1 package, seen by callers as one pack. */
export function legacyPack(id: string, manifest: WorldChunkManifest): WorldPack {
  return { format: 2, pack: id, spawn: manifest.spawn, manifest };
}
