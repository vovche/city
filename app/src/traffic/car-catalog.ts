// Pure catalogue and placement rules for the licensed Okhtyrka car models in
// public/assets/cars. No Babylon or DOM imports: manifest parsing, traffic/bus assignment,
// parked-car model choice and fleet choices are unit-testable without a scene.
import { CAR_KINDS, type CarKind } from './car-model';
import type { WheelSpec } from './car-wheels';

/** `hero`: the player's own car; never in traffic or at the kerb. */
export type CarRole = 'car' | 'bus' | 'hero' | 'police';

/** One optimised GLB from public/assets/cars/manifest.json. */
export interface CarModelSpec {
  id: string;
  name: string;
  file: string;
  kind: CarKind;
  role: CarRole;
  /** Share among the cars of the town; absent = OLD_CAR_WEIGHT. */
  weight?: number;
  /** Normalised model bounds: nose at −z, ground at y = 0, centred in x/z, m. */
  length: number;
  width: number;
  height: number;
  /** Triangles of the finest level, without the wheels the game adds. */
  triangles: number;
  bytes: number;
  sha256: string;
  credits: string;
  /** Lacquer of the original, sRGB 0…1. */
  paint?: readonly [number, number, number];
  /** Where the turning wheels go; a model without them keeps its own. */
  wheels?: { front: WheelSpec; rear: WheelSpec };
}

export const CAR_MANIFEST_URL = '/assets/cars/manifest.json';
/** Per-model ceilings: 0.6 MB of download and 14k body triangles, drawn only next to the camera. */
export const CAR_MODEL_BYTE_BUDGET = 600_000;
export const CAR_MODEL_TRIANGLE_BUDGET = 14_000;
/** Main road kinds that occasionally carry a Bogdan bus or GAZelle minibus. */
export const MAIN_ROAD_KINDS: ReadonlySet<string> = new Set([
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'trunk_link',
  'primary_link',
  'secondary_link',
  'tertiary_link',
]);
/** Number of main-road traffic cars promoted to buses. */
export const BUS_TRAFFIC_SLOTS = 2;
/** Weight of the old cars; the modern ones weigh less, so that they stay a minority. */
export const OLD_CAR_WEIGHT = 3;
/** Cars shorter than this never stretch over a parked row and take one row in COMPACT_ONE_IN. */
const COMPACT_LENGTH_M = 3.2;
const COMPACT_ONE_IN = 24;
/** The player's own car, where the game starts. */
export const HERO_CAR_MODEL = 'jetta';

/** Each model as often as its weight says. */
const weighted = (specs: readonly CarModelSpec[]): CarModelSpec[] =>
  specs.flatMap(spec => Array<CarModelSpec>(spec.weight ?? OLD_CAR_WEIGHT).fill(spec));

const FLEET_PREFERENCE: Record<CarKind, readonly string[]> = {
  sedan: ['vaz2107', 'vaz2101', 'nexia', 'octavia'],
  hatchback: ['samara', 'tavria'],
  van: ['gazelle'],
};

/** Deterministic 32-bit mix so model choices never vary between clients. */
export function hashIndex(value: number): number {
  let x = (value | 0) + 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return (x ^ (x >>> 16)) >>> 0;
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function positiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function parsePaint(value: unknown): CarModelSpec['paint'] {
  const valid = Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
  return valid ? (value as [number, number, number]) : undefined;
}

function parseWheel(value: unknown): WheelSpec | null {
  const { x, z, radius, width } = (value ?? {}) as Record<string, unknown>;
  if (!positiveNumber(x) || !positiveNumber(radius) || !positiveNumber(width)) return null;
  return typeof z === 'number' && Number.isFinite(z) ? { x, z, radius, width } : null;
}

function parseWheels(value: unknown): CarModelSpec['wheels'] {
  const row = (value ?? {}) as Record<string, unknown>;
  const [front, rear] = [parseWheel(row.front), parseWheel(row.rear)];
  return front && rear ? { front, rear } : undefined;
}

/** Strict parser for the car manifest; null means unusable, malformed rows are skipped. */
export function parseCarManifest(value: unknown): CarModelSpec[] | null {
  if (!value || typeof value !== 'object') return null;
  const raw = (value as { models?: unknown }).models;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const models: CarModelSpec[] = [];
  const ids = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const { id, name, file, kind, role, length, width, height, triangles, bytes, sha256, credits } =
      r;
    if (
      !nonEmptyString(id) ||
      !nonEmptyString(name) ||
      !nonEmptyString(file) ||
      file.includes('/') ||
      !CAR_KINDS.includes(kind as CarKind) ||
      (role !== 'car' && role !== 'bus' && role !== 'hero' && role !== 'police') ||
      !positiveNumber(length) ||
      !positiveNumber(width) ||
      !positiveNumber(height) ||
      !positiveNumber(triangles) ||
      !positiveNumber(bytes) ||
      !nonEmptyString(sha256) ||
      !/^[0-9a-f]{64}$/.test(sha256) ||
      !nonEmptyString(credits) ||
      ids.has(id)
    )
      continue;
    ids.add(id);
    const paint = parsePaint(r.paint);
    const wheels = parseWheels(r.wheels);
    models.push({
      id,
      name,
      file,
      kind: kind as CarKind,
      role,
      ...(positiveNumber(r.weight) ? { weight: Math.round(r.weight) } : {}),
      length,
      width,
      height,
      triangles,
      bytes,
      sha256,
      credits,
      ...(paint ? { paint } : {}),
      ...(wheels ? { wheels } : {}),
    });
  }
  return models.length > 0 ? models : null;
}

export function findCarSpec(specs: readonly CarModelSpec[], id: string): CarModelSpec | null {
  return specs.find(spec => spec.id === id) ?? null;
}

export function mainRoad(kind: string): boolean {
  return MAIN_ROAD_KINDS.has(kind);
}

/**
 * Picks one model per traffic car: ordinary cars hash over every `role: 'car'` model; up to
 * BUS_TRAFFIC_SLOTS cars on main roads become the bus models (Bogdan first, then GAZelle).
 * Falls back to whatever role is present when a manifest subset failed to load.
 */
export function assignTrafficModels(
  roadKinds: readonly string[],
  specs: readonly CarModelSpec[],
  inCity?: readonly boolean[],
): string[] {
  const ordinary = specs.filter(spec => spec.role === 'car');
  const pool = weighted(ordinary.length > 0 ? ordinary : specs);
  const buses = specs.filter(spec => spec.role === 'bus');
  const models = roadKinds.map((_, index) => pool[hashIndex(index) % pool.length]!.id);
  if (buses.length === 0) return models;
  const mainIndices = roadKinds
    .map((kind, index) => ({ kind, index }))
    .filter(entry => mainRoad(entry.kind) && (inCity?.[entry.index] ?? true))
    .map(entry => entry.index)
    .sort((a, b) => hashIndex(a) - hashIndex(b));
  for (let slot = 0; slot < Math.min(BUS_TRAFFIC_SLOTS, mainIndices.length); slot++) {
    const bus = buses[slot % buses.length]!;
    models[mainIndices[slot]!] = bus.id;
  }
  return models;
}

/** One marked patrol per group of moving cars. Keep the two bus routes and the parked pool intact. */
export function movingFleet(kinds: readonly string[], specs: readonly CarModelSpec[]): string[] {
  const models = assignTrafficModels(kinds, specs);
  const patrols = specs.filter(spec => spec.role === 'police');
  if (!patrols.length) return models;
  const groupSize = 20;
  for (let first = 0, patrol = 0; first < models.length; first += groupSize) {
    // Start near the front of the active set so the smallest traffic preset gets a patrol too.
    for (let i = first + 4; i < Math.min(first + groupSize, models.length); i++) {
      if (findCarSpec(specs, models[i]!)?.role !== 'car') continue;
      models[i] = patrols[patrol++ % patrols.length]!.id;
      break;
    }
  }
  return models;
}

/**
 * Chooses the model for a parked car row from its footprint `[cx,cz,tx,tz,length,width]`.
 * The three closest car models are sorted deterministically; a van-sized row occasionally gets
 * the GAZelle minibus. Returns null when the catalogue has no models at all.
 */
export function carModelForParked(
  specs: readonly CarModelSpec[],
  index: number,
  length: number,
  width: number,
): CarModelSpec | null {
  if (specs.length === 0) return null;
  const gazelle = findCarSpec(specs, 'gazelle');
  if (gazelle && length >= 4.7 && width >= 1.85 && hashIndex(index * 7 + 3) % 3 === 0)
    return gazelle;
  const cars = specs.filter(spec => spec.role === 'car');
  const compact = cars.filter(spec => spec.length < COMPACT_LENGTH_M);
  if (compact.length > 0 && hashIndex(index * 11 + 5) % COMPACT_ONE_IN === 0)
    return compact[hashIndex(index * 13 + 1) % compact.length]!;
  const full = cars.filter(spec => spec.length >= COMPACT_LENGTH_M);
  const pool = full.length > 0 ? full : cars.length > 0 ? cars : specs;
  const ranked = [...pool].sort((a, b) => {
    const score = (spec: CarModelSpec): number =>
      Math.abs(spec.length - length) * 2.2 + Math.abs(spec.width - width);
    return score(a) - score(b) || a.id.localeCompare(b.id);
  });
  const top = weighted(ranked.slice(0, Math.min(4, ranked.length)));
  return top[hashIndex(index) % top.length]!;
}

/** Non-uniform fit of a model onto the row footprint while keeping the height sane. */
export function parkedScale(
  spec: CarModelSpec,
  length: number,
  width: number,
): { x: number; y: number; z: number } {
  if (spec.length < COMPACT_LENGTH_M) return { x: 1, y: 1, z: 1 };
  const z = length / spec.length;
  const x = width / spec.width;
  const y = Math.min(1.25, Math.max(0.8, (x + z) / 2));
  return { x, y, z };
}

/** Drivable fleet model for a body kind and paint slot (hero car stays separate). */
export function carModelForFleet(
  specs: readonly CarModelSpec[],
  kind: CarKind,
  paint: number,
): CarModelSpec | null {
  if (specs.length === 0) return null;
  const preferred = FLEET_PREFERENCE[kind]
    .map(id => findCarSpec(specs, id))
    .filter((spec): spec is CarModelSpec => spec !== null);
  if (preferred.length > 0) {
    const slot = ((paint % preferred.length) + preferred.length) % preferred.length;
    return preferred[slot]!;
  }
  const others = specs.filter(spec => spec.role === 'car' || spec.role === 'bus');
  const sameKind = others.filter(spec => spec.kind === kind);
  const pool = sameKind.length > 0 ? sameKind : others.length > 0 ? others : specs;
  const slot = ((paint % pool.length) + pool.length) % pool.length;
  return pool[slot]!;
}
