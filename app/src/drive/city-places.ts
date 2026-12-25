// Okhtyrka landmarks, surrounding villages, map projection and collision-safe teleport landing.
import type { HeroEntry } from '../render/hero-lod';
import type { CityCollision } from './city-collision';
import { HELIPAD } from './helicopter-site';

export type CityPlaceCategory = 'landmark' | 'settlement';

export type CityPlaceKind =
  | 'center'
  | 'cathedral'
  | 'church'
  | 'school'
  | 'station'
  | 'museum'
  | 'culture'
  | 'cinema'
  | 'library'
  | 'admin'
  | 'hotel'
  | 'post'
  | 'bus'
  | 'sight'
  | 'hero'
  | 'village';

export type CityPlaceFilter = 'all' | CityPlaceCategory;

export interface CityPlace {
  id: string;
  name: string;
  subtitle: string;
  category: CityPlaceCategory;
  kind: CityPlaceKind;
  x: number;
  z: number;
  yaw?: number;
  distanceM: number;
}

export interface CityMapBounds {
  x0: number;
  z0: number;
  size: number;
  px: number;
}

export const DEFAULT_CITY_MAP_BOUNDS: CityMapBounds = {
  x0: -15640,
  z0: -15640,
  size: 31280,
  px: 8192,
};

interface RawPlaceEntry {
  id?: string | number;
  name?: unknown;
  x?: unknown;
  z?: unknown;
  kind?: unknown;
}

interface HeroMeta {
  name: string;
  subtitle: string;
  kind: CityPlaceKind;
  order: number;
}

const HERO_META: Record<string, HeroMeta> = {
  'school-vysoke': {
    name: 'Школа (с. Високе)',
    subtitle: 'с. Високе · тест з англійської в кабінеті №4 — заробіток',
    kind: 'school',
    order: 1,
  },
  'school-2': {
    name: 'Охтирська школа №2',
    subtitle: 'Деталізована 3D-модель · м. Охтирка',
    kind: 'school',
    order: 5,
  },
  'school-3': {
    name: 'Охтирська школа №3',
    subtitle: 'Деталізована 3D-модель · м. Охтирка',
    kind: 'school',
    order: 5,
  },
  'school-5': {
    name: 'Охтирська школа №5',
    subtitle: 'Деталізована 3D-модель · м. Охтирка',
    kind: 'school',
    order: 5,
  },
  'kyivska-101': {
    name: 'вул. Київська, 101',
    subtitle: 'Деталізований будинок · м. Охтирка',
    kind: 'hero',
    order: 8,
  },
  'peremohy-11': {
    name: 'пл. Перемоги, 11',
    subtitle: 'Деталізований будинок · м. Охтирка',
    kind: 'hero',
    order: 8,
  },
  'tabirnyi-6': {
    name: 'пров. Табірний, 6',
    subtitle: 'Деталізований будинок · м. Охтирка',
    kind: 'hero',
    order: 8,
  },
};

const LANDMARK_KINDS = new Set<string>([
  'cathedral',
  'church',
  'station',
  'museum',
  'culture',
  'cinema',
  'library',
  'admin',
  'hotel',
  'post',
  'school',
  'bus',
  'sight',
]);

const DEFAULT_SPAWN = { x: 573.9, z: 356.9, yaw: -0.312 };
const HERO_DEDUP_RADIUS_M = 40;
const CITY_CORE_RADIUS_M = 4200;

export function formatDistanceKm(distanceM: number): string {
  const safe = Math.max(0, Number.isFinite(distanceM) ? distanceM : 0);
  if (safe < 1000) return `${Math.round(safe)} м`;
  return `${(safe / 1000).toFixed(1).replace('.', ',')} км`;
}

export function worldToMapNorm(
  x: number,
  z: number,
  bounds: CityMapBounds = DEFAULT_CITY_MAP_BOUNDS,
): { u: number; v: number } {
  const size = bounds.size || DEFAULT_CITY_MAP_BOUNDS.size;
  return {
    u: (x - bounds.x0) / size,
    v: (z - bounds.z0) / size,
  };
}

export function mapNormToWorld(
  u: number,
  v: number,
  bounds: CityMapBounds = DEFAULT_CITY_MAP_BOUNDS,
): { x: number; z: number } {
  return {
    x: bounds.x0 + u * bounds.size,
    z: bounds.z0 + v * bounds.size,
  };
}

export function normalizePlaceSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’`ʼ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function readCityMapBounds(
  worldJson: unknown,
  surfaceMap?: { x0?: unknown; z0?: unknown; size?: unknown; px?: unknown } | null,
): CityMapBounds {
  if (
    surfaceMap &&
    typeof surfaceMap.x0 === 'number' &&
    typeof surfaceMap.z0 === 'number' &&
    typeof surfaceMap.size === 'number' &&
    surfaceMap.size > 0
  ) {
    return {
      x0: surfaceMap.x0,
      z0: surfaceMap.z0,
      size: surfaceMap.size,
      px: typeof surfaceMap.px === 'number' && surfaceMap.px > 0 ? surfaceMap.px : 8192,
    };
  }
  const region = (
    worldJson as {
      region?: {
        bounds?: { minX?: unknown; maxX?: unknown; minZ?: unknown };
        minimap?: { px?: unknown };
      };
    } | null
  )?.region;
  const b = region?.bounds;
  if (
    b &&
    typeof b.minX === 'number' &&
    typeof b.maxX === 'number' &&
    typeof b.minZ === 'number' &&
    b.maxX > b.minX
  ) {
    const px =
      typeof region?.minimap?.px === 'number' && region.minimap.px > 0 ? region.minimap.px : 8192;
    return {
      x0: b.minX,
      z0: b.minZ,
      size: b.maxX - b.minX,
      px,
    };
  }
  return { ...DEFAULT_CITY_MAP_BOUNDS };
}

function landmarkOrderForKind(kind: CityPlaceKind): number {
  switch (kind) {
    case 'center':
      return 0;
    case 'cathedral':
      return 2;
    case 'station':
      return 3;
    case 'museum':
      return 4;
    case 'school':
      return 5;
    case 'church':
      return 6;
    case 'culture':
    case 'cinema':
    case 'library':
    case 'admin':
    case 'hotel':
    case 'post':
    case 'bus':
    case 'sight':
      return 7;
    case 'hero':
      return 8;
    default:
      return 9;
  }
}

function subtitleForLandmark(kind: CityPlaceKind, distanceM: number): string {
  switch (kind) {
    case 'cathedral':
      return 'Собор · Охтирка';
    case 'church':
      return distanceM > CITY_CORE_RADIUS_M ? 'Храм · район' : 'Храм · Охтирка';
    case 'station':
      return 'Залізничний вокзал';
    case 'museum':
      return 'Музей · Охтирка';
    case 'culture':
      return 'Будинок культури';
    case 'cinema':
      return 'Кінотеатр · Охтирка';
    case 'library':
      return 'Бібліотека · Охтирка';
    case 'admin':
      return 'Адміністрація · Охтирка';
    case 'hotel':
      return 'Готель · Охтирка';
    case 'post':
      return 'Пошта · Охтирка';
    case 'bus':
      return 'Автобуси · Охтирка';
    case 'sight':
      return 'Цікаве місце · Охтирка';
    case 'school':
      return distanceM > CITY_CORE_RADIUS_M ? 'Школа · район' : 'Школа · Охтирка';
    default:
      return 'Охтирка';
  }
}

export function extractCityPlaces(worldJson: unknown, heroes?: readonly HeroEntry[]): CityPlace[] {
  const worldObj = (worldJson && typeof worldJson === 'object' ? worldJson : {}) as {
    spawn?: { x?: unknown; z?: unknown; yaw?: unknown };
    places?: unknown;
  };
  const spawnX = typeof worldObj.spawn?.x === 'number' ? worldObj.spawn.x : DEFAULT_SPAWN.x;
  const spawnZ = typeof worldObj.spawn?.z === 'number' ? worldObj.spawn.z : DEFAULT_SPAWN.z;
  const spawnYaw = typeof worldObj.spawn?.yaw === 'number' ? worldObj.spawn.yaw : DEFAULT_SPAWN.yaw;

  const landmarksWithOrder: { place: CityPlace; order: number }[] = [];
  const usedIds = new Set<string>();
  const heroCoords: { x: number; z: number; kind: CityPlaceKind }[] = [];

  const centerPlace: CityPlace = {
    id: 'okhtyrka-center',
    name: 'Центр Охтирки',
    subtitle: 'Старт · центр міста',
    category: 'landmark',
    kind: 'center',
    x: spawnX,
    z: spawnZ,
    yaw: spawnYaw,
    distanceM: 0,
  };
  landmarksWithOrder.push({ place: centerPlace, order: 0 });
  usedIds.add(centerPlace.id);
  landmarksWithOrder.push({
    place: {
      id: 'okhtyrka-helicopter',
      name: 'Гелікоптер',
      subtitle: 'Вертолітний майданчик · біля центру',
      category: 'landmark',
      kind: 'sight',
      x: HELIPAD.x,
      z: HELIPAD.z,
      yaw: HELIPAD.yaw,
      distanceM: Math.hypot(HELIPAD.x - spawnX, HELIPAD.z - spawnZ),
    },
    order: 1,
  });
  usedIds.add('okhtyrka-helicopter');

  for (const hero of heroes ?? []) {
    const meta = HERO_META[hero.id];
    const hx = hero.position?.[0];
    const hz = hero.position?.[2];
    if (!meta || typeof hx !== 'number' || typeof hz !== 'number') continue;
    const id = `hero:${hero.id}`;
    if (usedIds.has(id)) continue;
    usedIds.add(id);
    const distanceM = Math.hypot(hx - spawnX, hz - spawnZ);
    landmarksWithOrder.push({
      place: {
        id,
        name: meta.name,
        subtitle: meta.subtitle,
        category: 'landmark',
        kind: meta.kind,
        x: hx,
        z: hz,
        yaw: typeof hero.yaw === 'number' ? hero.yaw : undefined,
        distanceM,
      },
      order: meta.order,
    });
    heroCoords.push({ x: hx, z: hz, kind: meta.kind });
  }

  const settlements: CityPlace[] = [];
  const rawPlaces = Array.isArray(worldObj.places) ? (worldObj.places as RawPlaceEntry[]) : [];
  for (let i = 0; i < rawPlaces.length; i++) {
    const entry = rawPlaces[i];
    if (!entry || typeof entry !== 'object') continue;
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const kind = typeof entry.kind === 'string' ? entry.kind.trim() : '';
    const x = entry.x;
    const z = entry.z;
    if (!name || typeof x !== 'number' || !Number.isFinite(x)) continue;
    if (typeof z !== 'number' || !Number.isFinite(z)) continue;

    const rawId = entry.id !== undefined ? String(entry.id) : `${kind}-${i}`;
    const distanceM = Math.hypot(x - spawnX, z - spawnZ);

    if (kind === 'village') {
      const id = usedIds.has(`village:${rawId}`) ? `village:${rawId}:${i}` : `village:${rawId}`;
      usedIds.add(id);
      settlements.push({
        id,
        name,
        subtitle: `Село · ${formatDistanceKm(distanceM)} від центру`,
        category: 'settlement',
        kind: 'village',
        x,
        z,
        distanceM,
      });
      continue;
    }

    if (!LANDMARK_KINDS.has(kind)) continue;
    if (kind === 'church' && name.toLowerCase() === 'каплиця') continue;

    const typedKind = kind as CityPlaceKind;
    const overlapsHero = heroCoords.some(
      h => h.kind === typedKind && Math.hypot(h.x - x, h.z - z) <= HERO_DEDUP_RADIUS_M,
    );
    if (overlapsHero) continue;

    const id = usedIds.has(`place:${rawId}`) ? `place:${rawId}:${i}` : `place:${rawId}`;
    usedIds.add(id);
    landmarksWithOrder.push({
      place: {
        id,
        name,
        subtitle: subtitleForLandmark(typedKind, distanceM),
        category: 'landmark',
        kind: typedKind,
        x,
        z,
        distanceM,
      },
      order: landmarkOrderForKind(typedKind),
    });
  }

  landmarksWithOrder.sort(
    (a, b) => a.order - b.order || a.place.name.localeCompare(b.place.name, 'uk'),
  );
  settlements.sort((a, b) => a.name.localeCompare(b.name, 'uk'));

  return [...landmarksWithOrder.map(item => item.place), ...settlements];
}

export function filterCityPlaces(
  places: readonly CityPlace[],
  query: string,
  category: CityPlaceFilter,
): CityPlace[] {
  const normQuery = normalizePlaceSearch(query);
  return places.filter(place => {
    if (category !== 'all' && place.category !== category) return false;
    if (!normQuery) return true;
    const hay = normalizePlaceSearch(`${place.name} ${place.subtitle}`);
    return hay.includes(normQuery);
  });
}

const SAFE_RING_RADII_M = [8, 16, 24, 34, 46, 60, 80, 100];
const SAFE_RING_STEPS = 16;

export function findSafeLandingSpot(
  targetX: number,
  targetZ: number,
  collision: Pick<CityCollision, 'bounds' | 'isClear' | 'collideCircle' | 'walkHeight'> | null,
  radius = 1.6,
  preferredYaw?: number,
): { x: number; y: number; z: number; yaw: number } {
  if (!collision) {
    return { x: targetX, y: 0, z: targetZ, yaw: preferredYaw ?? 0 };
  }

  const b = collision.bounds();
  const inset = 4;
  const clampedX = Math.min(Math.max(targetX, b.minX + inset), b.maxX - inset);
  const clampedZ = Math.min(Math.max(targetZ, b.minZ + inset), b.maxZ - inset);

  const clampPoint = (px: number, pz: number): { x: number; z: number } => ({
    x: Math.min(Math.max(px, b.minX + inset), b.maxX - inset),
    z: Math.min(Math.max(pz, b.minZ + inset), b.maxZ - inset),
  });

  let landX = clampedX;
  let landZ = clampedZ;

  if (!collision.isClear(landX, landZ, radius)) {
    let found = false;
    let px = clampedX;
    let pz = clampedZ;
    for (let iter = 0; iter < 6; iter++) {
      const pushed = collision.collideCircle(px, pz, radius + 1.0);
      const next = clampPoint(pushed.x, pushed.z);
      px = next.x;
      pz = next.z;
      if (collision.isClear(px, pz, radius)) {
        landX = px;
        landZ = pz;
        found = true;
        break;
      }
      if (!pushed.hit) break;
    }

    if (!found) {
      outer: for (const ringR of SAFE_RING_RADII_M) {
        for (let step = 0; step < SAFE_RING_STEPS; step++) {
          const angle = (step / SAFE_RING_STEPS) * Math.PI * 2;
          const candidate = clampPoint(
            clampedX + Math.cos(angle) * ringR,
            clampedZ + Math.sin(angle) * ringR,
          );
          if (collision.isClear(candidate.x, candidate.z, radius)) {
            landX = candidate.x;
            landZ = candidate.z;
            found = true;
            break outer;
          }
        }
      }
    }
  }

  const moved = Math.hypot(clampedX - landX, clampedZ - landZ) > 0.5;
  const yaw = moved ? Math.atan2(-(clampedX - landX), -(clampedZ - landZ)) : (preferredYaw ?? 0);

  return {
    x: landX,
    y: collision.walkHeight(landX, landZ),
    z: landZ,
    yaw,
  };
}
