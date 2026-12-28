import { MAX_PACKET_BYTES } from '../render/tile-binary';
import type { HeroEntry } from '../render/hero-lod';
import { HERO_DEFAULT_SWITCH_M, type HeroSwitchDistances } from '../render/hero-switch';

/** Spatial tile manifest published as `/okhtyrka/chunks.json` next to `world.glb`. */
/** The optional sibling .bct uses the same basename, version and atlas directory as the GLB. */
function optionalPacket(n: unknown): { bctBytes?: number } {
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && n <= MAX_PACKET_BYTES
    ? { bctBytes: n }
    : {};
}

export interface WorldChunkLod {
  bctBytes?: number;
  glb: string;
  bytes: number;
  triangles: number;
}

export interface WorldChunkEntry {
  bctBytes?: number;
  id: string;
  glb: string;
  centre: [number, number];
  bytes: number;
  triangles: number;
  /** world-space rectangle `[minX, minZ, maxX, maxZ]`; derived from `centre` and `tileSize` when absent */
  bounds?: [number, number, number, number];
  /** lighter far-distance GLB; absent → the full `glb` serves the far zone too */
  far?: WorldChunkLod;
}

export interface WorldChunkManifest {
  /** Package identifier from chunks.json. Older manifests omit it. */
  world?: string;
  /** Binary plants and their optional version. Older packages have trees.json instead. */
  vegetation?: string;
  spawn: string;
  chunks: WorldChunkEntry[];
  /** edge of one tile, m; lets the parser derive `bounds` for manifests that do not publish them */
  tileSize?: number;
}

const GLB_NAME = /^[a-z0-9_-]+\.glb$/i;

function finite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isGlb(v: unknown): v is string {
  return typeof v === 'string' && GLB_NAME.test(v);
}

/** Optional `far` block; undefined when absent, null when present but invalid. */
function parseFar(raw: unknown): WorldChunkLod | null | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'object' || raw === null) return null;
  const e = raw as Record<string, unknown>;
  if (!isGlb(e.glb) || !finite(e.bytes) || e.bytes <= 0) return null;
  if (!finite(e.triangles) || e.triangles < 0) return null;
  return { glb: e.glb, bytes: e.bytes, triangles: e.triangles, ...optionalPacket(e.bctBytes) };
}

/** Optional `bounds`; undefined when absent, null when present but invalid. */
function parseBounds(raw: unknown): [number, number, number, number] | null | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every(finite)) return null;
  const [minX, minZ, maxX, maxZ] = raw as [number, number, number, number];
  if (minX >= maxX || minZ >= maxZ) return null;
  return [minX, minZ, maxX, maxZ];
}

/** Strict parse of the manifest; returns null for anything unexpected so callers can fall back. */
export function parseWorldChunks(raw: unknown): WorldChunkManifest | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  if (m.format !== 1 || !Array.isArray(m.chunks) || m.chunks.length === 0) return null;
  const tileSize = finite(m.tileSize) && m.tileSize > 0 ? m.tileSize : undefined;
  const chunks: WorldChunkEntry[] = [];
  const ids = new Set<string>();
  for (const c of m.chunks as unknown[]) {
    if (typeof c !== 'object' || c === null) return null;
    const e = c as Record<string, unknown>;
    const centre = e.centre;
    if (
      typeof e.id !== 'string' ||
      e.id === '' ||
      ids.has(e.id) ||
      !isGlb(e.glb) ||
      !Array.isArray(centre) ||
      centre.length !== 2 ||
      !finite(centre[0]) ||
      !finite(centre[1]) ||
      !finite(e.bytes) ||
      e.bytes <= 0 ||
      !finite(e.triangles) ||
      e.triangles < 0
    ) {
      return null;
    }
    const far = parseFar(e.far);
    if (far === null) return null;
    const explicit = parseBounds(e.bounds);
    if (explicit === null) return null;
    const bounds =
      explicit ??
      (tileSize === undefined
        ? undefined
        : ([
            centre[0] - tileSize / 2,
            centre[1] - tileSize / 2,
            centre[0] + tileSize / 2,
            centre[1] + tileSize / 2,
          ] as [number, number, number, number]));
    ids.add(e.id);
    chunks.push({
      id: e.id,
      glb: e.glb,
      centre: [centre[0], centre[1]],
      bytes: e.bytes,
      ...optionalPacket(e.bctBytes),
      triangles: e.triangles,
      ...(bounds ? { bounds } : {}),
      ...(far ? { far } : {}),
    });
  }
  const spawn = typeof m.spawn === 'string' && ids.has(m.spawn) ? m.spawn : chunks[0]!.id;
  return {
    spawn,
    chunks,
    ...(typeof m.world === 'string' && m.world ? { world: m.world } : {}),
    ...(typeof m.vegetation === 'string' && m.vegetation ? { vegetation: m.vegetation } : {}),
    ...(tileSize === undefined ? {} : { tileSize }),
  };
}

const HERO_ID = /^[a-z0-9-]+$/;
const HERO_URL = /^heroes\/[a-z0-9_-]+\.glb$/i;
const SHA256_HEX = /^[0-9a-f]{64}$/i;

/** Switch distances with per-field defaults; null when a present field is invalid or misordered. */
function parseSwitch(raw: unknown): HeroSwitchDistances | null {
  if (raw === undefined) return { ...HERO_DEFAULT_SWITCH_M };
  if (typeof raw !== 'object' || raw === null) return null;
  const e = raw as Record<string, unknown>;
  const pick = (key: keyof HeroSwitchDistances): number | null => {
    const v = e[key];
    if (v === undefined) return HERO_DEFAULT_SWITCH_M[key];
    return finite(v) && v > 0 ? v : null;
  };
  const showFullM = pick('showFullM');
  const hideFullM = pick('hideFullM');
  const preloadM = pick('preloadM');
  const unloadM = pick('unloadM');
  if (showFullM === null || hideFullM === null || preloadM === null || unloadM === null)
    return null;
  if (!(showFullM < hideFullM && hideFullM <= preloadM && preloadM < unloadM)) return null;
  return { showFullM, hideFullM, preloadM, unloadM };
}

/**
 * Strict parse of `/okhtyrka/heroes.json` (lazy full hero models). Entries keep their
 * package-relative `heroes/<id>.glb` url; the world source versions it. Null on anything
 * unexpected so old packages (no heroes file) simply run without heroes.
 */
export function parseHeroManifest(raw: unknown): HeroEntry[] | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  if (m.format !== 1 || !Array.isArray(m.heroes)) return null;
  const heroes: HeroEntry[] = [];
  const ids = new Set<string>();
  for (const h of m.heroes as unknown[]) {
    if (typeof h !== 'object' || h === null) return null;
    const e = h as Record<string, unknown>;
    const full = e.full;
    if (typeof full !== 'object' || full === null) return null;
    const f = full as Record<string, unknown>;
    const pos = e.position;
    if (
      typeof e.id !== 'string' ||
      !HERO_ID.test(e.id) ||
      ids.has(e.id) ||
      !Array.isArray(pos) ||
      pos.length !== 3 ||
      !pos.every(finite) ||
      !finite(e.yaw) ||
      typeof f.url !== 'string' ||
      !HERO_URL.test(f.url) ||
      !finite(f.bytes) ||
      f.bytes <= 0 ||
      (f.sha256 !== undefined && (typeof f.sha256 !== 'string' || !SHA256_HEX.test(f.sha256))) ||
      (f.triangles !== undefined && (!finite(f.triangles) || f.triangles < 0))
    ) {
      return null;
    }
    const switchM = parseSwitch(e.switch);
    if (switchM === null) return null;
    ids.add(e.id);
    heroes.push({
      id: e.id,
      position: [pos[0], pos[1], pos[2]] as [number, number, number],
      yaw: e.yaw,
      fullUrl: f.url,
      fullBytes: f.bytes,
      ...(typeof f.sha256 === 'string' ? { sha256: f.sha256 } : {}),
      ...(finite(f.triangles) ? { triangles: f.triangles } : {}),
      switchM,
    });
  }
  return heroes;
}

/** Splits the manifest into the tile loaded before ready and the rest streamed afterwards. */
export function splitWorldChunks(manifest: WorldChunkManifest): {
  first: WorldChunkEntry;
  rest: WorldChunkEntry[];
} {
  const first = manifest.chunks.find(c => c.id === manifest.spawn) ?? manifest.chunks[0]!;
  return { first, rest: manifest.chunks.filter(c => c !== first) };
}
