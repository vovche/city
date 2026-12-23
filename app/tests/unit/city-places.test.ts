import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { createCityCollision, type CollisionSurface } from '../../src/drive/city-collision';
import {
  DEFAULT_CITY_MAP_BOUNDS,
  extractCityPlaces,
  filterCityPlaces,
  findSafeLandingSpot,
  mapNormToWorld,
  normalizePlaceSearch,
  readCityMapBounds,
  worldToMapNorm,
} from '../../src/drive/city-places';
import type { HeroEntry } from '../../src/render/hero-lod';
import { playerMarkerAngleRad } from '../../src/ui/city-map';

const OKHTYRKA_DIR = resolve(import.meta.dir, '../../public/okhtyrka');

function loadRealOkhtyrka(): { world: Record<string, unknown>; heroes: HeroEntry[] } {
  const world = JSON.parse(readFileSync(resolve(OKHTYRKA_DIR, 'world.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  const rawHeroes = JSON.parse(readFileSync(resolve(OKHTYRKA_DIR, 'heroes.json'), 'utf8')) as {
    heroes: { id: string; position: [number, number, number]; yaw: number }[];
  };
  const heroes: HeroEntry[] = rawHeroes.heroes.map(h => ({
    id: h.id,
    position: h.position,
    yaw: h.yaw,
    fullUrl: `/okhtyrka/heroes/${h.id}.glb`,
    switchM: { preloadM: 250, showFullM: 120, hideFullM: 140, unloadM: 400 },
  }));
  return { world, heroes };
}

describe('city places & projection', () => {
  test('lists sights and the bus station with their own subtitles', () => {
    const places = extractCityPlaces({
      places: [
        { id: 443081838, name: 'Планетарій', x: 533.5, z: 130.9, kind: 'sight' },
        { id: 200155713, name: 'Автостанція', x: 845.7, z: 1195.2, kind: 'bus' },
      ],
    });
    const subtitle = (name: string) => places.find(p => p.name === name)?.subtitle;
    expect(subtitle('Планетарій')).toBe('Цікаве місце · Охтирка');
    expect(subtitle('Автостанція')).toBe('Автобуси · Охтирка');
  });

  test('extracts curated landmarks and all 63 villages from real Okhtyrka world.json', () => {
    const { world, heroes } = loadRealOkhtyrka();
    const places = extractCityPlaces(world, heroes);

    const landmarks = places.filter(p => p.category === 'landmark');
    const settlements = places.filter(p => p.category === 'settlement');

    expect(settlements.length).toBe(63);
    expect(landmarks.length).toBeGreaterThanOrEqual(20);

    const names = new Set(places.map(p => p.name));
    expect(names.has('Центр Охтирки')).toBe(true);
    expect(names.has('Школа (с. Високе)')).toBe(true);
    expect(names.has('Охтирська школа №2')).toBe(true);
    expect(names.has('Охтирська школа №3')).toBe(true);
    expect(names.has('Охтирська школа №5')).toBe(true);
    expect(names.has('Покровський собор')).toBe(true);
    expect(names.has('Вокзал Охтирка')).toBe(true);
    expect(names.has('Краєзнавчий музей')).toBe(true);
    expect(names.has('Високе')).toBe(true);
    expect(names.has('Чернеччина')).toBe(true);
    expect(names.has('Климентове')).toBe(true);
    expect(names.has('Хухра')).toBe(true);
    expect(names.has('Каплунівка')).toBe(true);

    // Excludes noisy photo/fuel entries and generic unnamed Каплиця.
    expect(names.has('АГЗС')).toBe(false);
    expect(names.has('Каплиця')).toBe(false);
    expect(places.some(p => p.name.includes('.jpg'))).toBe(false);

    // All IDs are unique and every point fits within the 31.28 km region bounds.
    const ids = new Set<string>();
    const bounds = readCityMapBounds(world);
    expect(bounds).toEqual(DEFAULT_CITY_MAP_BOUNDS);
    for (const p of places) {
      expect(ids.has(p.id)).toBe(false);
      ids.add(p.id);
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(bounds.x0);
      expect(p.x).toBeLessThanOrEqual(bounds.x0 + bounds.size);
      expect(p.z).toBeGreaterThanOrEqual(bounds.z0);
      expect(p.z).toBeLessThanOrEqual(bounds.z0 + bounds.size);
    }
  });

  test('map normalized coordinates round-trip across center and corners', () => {
    const samples = [
      { x: 0, z: 0 },
      { x: -15640, z: -15640 },
      { x: 15640, z: 15640 },
      { x: 10285.5, z: 2920.4 },
    ];
    for (const pt of samples) {
      const norm = worldToMapNorm(pt.x, pt.z, DEFAULT_CITY_MAP_BOUNDS);
      const back = mapNormToWorld(norm.u, norm.v, DEFAULT_CITY_MAP_BOUNDS);
      expect(back.x).toBeCloseTo(pt.x, 6);
      expect(back.z).toBeCloseTo(pt.z, 6);
    }
  });

  test('search filters by category and ignores Ukrainian apostrophe variants', () => {
    const { world, heroes } = loadRealOkhtyrka();
    const places = extractCityPlaces(world, heroes);

    expect(normalizePlaceSearch("П'ятницька  церква")).toBe('пятницька церква');
    const church = filterCityPlaces(places, 'Пятницька', 'landmark');
    expect(church.some(p => p.name === "П'ятницька церква")).toBe(true);

    const kamianka = filterCityPlaces(places, 'Камянка', 'settlement');
    expect(kamianka.some(p => p.name === 'Кам’янка')).toBe(true);

    const vysokeAll = filterCityPlaces(places, 'високе', 'all');
    expect(vysokeAll.some(p => p.name === 'Високе')).toBe(true);
    expect(vysokeAll.some(p => p.name === 'Школа (с. Високе)')).toBe(true);

    const landmarksOnly = filterCityPlaces(places, '', 'landmark');
    expect(landmarksOnly.every(p => p.category === 'landmark')).toBe(true);
  });

  test('findSafeLandingSpot pushes outside building colliders and aims yaw at the target', () => {
    // 20x20 building centered at (100, 100), terrain flat at y=15.
    const surface: CollisionSurface = {
      terrain: {
        x0: -200,
        z0: -200,
        cell: 100,
        n: 4,
        heights: Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 15)),
      },
      buildings: [[90, 90, 110, 90, 110, 110, 90, 110, 15, 25]],
    };
    const collision = createCityCollision(surface);

    // Clear point remains unchanged with preferred yaw.
    const open = findSafeLandingSpot(0, 0, collision, 2.0, 1.25);
    expect(open.x).toBe(0);
    expect(open.z).toBe(0);
    expect(open.y).toBe(15);
    expect(open.yaw).toBe(1.25);

    // Target inside building center gets pushed outside safely.
    const landed = findSafeLandingSpot(100, 100, collision, 2.0);
    expect(collision.isClear(landed.x, landed.z, 2.0)).toBe(true);
    expect(Math.hypot(landed.x - 100, landed.z - 100)).toBeGreaterThanOrEqual(11);
    expect(landed.y).toBe(15);

    // Engine forward (-sin(yaw), -cos(yaw)) points back toward (100, 100).
    const fx = -Math.sin(landed.yaw);
    const fz = -Math.cos(landed.yaw);
    const toTargetX = 100 - landed.x;
    const toTargetZ = 100 - landed.z;
    const dist = Math.hypot(toTargetX, toTargetZ);
    const dot = (fx * toTargetX + fz * toTargetZ) / dist;
    expect(dot).toBeGreaterThan(0.99);

    // Out-of-bounds point gets clamped inside bounds.
    const clamped = findSafeLandingSpot(9999, -9999, collision, 2.0);
    const b = collision.bounds();
    expect(clamped.x).toBeLessThanOrEqual(b.maxX - 4);
    expect(clamped.z).toBeGreaterThanOrEqual(b.minZ + 4);
  });

  test('north-up player marker rotation matches engine forward vector (-sin yaw, -cos yaw)', () => {
    const checkYaw = (yaw: number) => {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const theta = playerMarkerAngleRad(yaw);
      // Canvas 2D rotates up vector (0, -1) to (sin(theta), -cos(theta)).
      const sx = Math.sin(theta);
      const sy = -Math.cos(theta);
      expect(sx).toBeCloseTo(fx, 8);
      expect(sy).toBeCloseTo(fz, 8);
    };
    checkYaw(0);
    checkYaw(Math.PI / 2);
    checkYaw(-Math.PI / 2);
    checkYaw(Math.PI);
    checkYaw(0.73);
  });
});
