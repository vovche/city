import { describe, expect, test } from 'bun:test';
import { parseHeroManifest } from '../../src/app/world-chunks';
import {
  HERO_DEFAULT_SWITCH_M,
  heroDecision,
  heroLodNodeName,
  type HeroSwitchDistances,
} from '../../src/render/hero-lod';

const CFG: HeroSwitchDistances = { preloadM: 250, showFullM: 120, hideFullM: 140, unloadM: 400 };

describe('heroDecision', () => {
  test('unknown distance never loads, shows or unloads', () => {
    expect(heroDecision(null, false, false, CFG)).toEqual({
      full: false,
      load: false,
      unload: false,
    });
    expect(heroDecision(Number.NaN, true, true, CFG)).toEqual({
      full: false,
      load: false,
      unload: false,
    });
  });

  test('far away: no load, LOD shows (unload reports the range; nothing loaded to dispose)', () => {
    expect(heroDecision(1000, false, false, CFG)).toEqual({
      full: false,
      load: false,
      unload: true,
    });
    expect(heroDecision(CFG.preloadM + 1, false, false, CFG).load).toBe(false);
  });

  test('inside the preload range the full model starts loading', () => {
    expect(heroDecision(CFG.preloadM - 1, false, false, CFG)).toEqual({
      full: false,
      load: true,
      unload: false,
    });
    expect(heroDecision(200, false, false, CFG).load).toBe(true);
    expect(heroDecision(200, false, true, CFG).load).toBe(false);
  });

  test('loaded but still beyond the show range: LOD stays up', () => {
    expect(heroDecision(200, false, true, CFG).full).toBe(false);
    expect(heroDecision(CFG.showFullM, false, true, CFG).full).toBe(false);
  });

  test('inside the show range the full model replaces the LOD', () => {
    expect(heroDecision(CFG.showFullM - 1, false, true, CFG).full).toBe(true);
    expect(heroDecision(30, false, true, CFG).full).toBe(true);
    expect(heroDecision(30, false, false, CFG).full).toBe(false);
  });

  test('hysteresis: a shown full model stays through the band and drops beyond it', () => {
    expect(heroDecision(130, true, true, CFG).full).toBe(true);
    expect(heroDecision(CFG.hideFullM - 1, true, true, CFG).full).toBe(true);
    expect(heroDecision(CFG.hideFullM, true, true, CFG).full).toBe(false);
    expect(heroDecision(130, false, true, CFG).full).toBe(false);
  });

  test('beyond the unload range the full model is disposed, never shown', () => {
    expect(heroDecision(CFG.unloadM + 1, true, true, CFG)).toEqual({
      full: false,
      load: false,
      unload: true,
    });
    expect(heroDecision(CFG.unloadM, true, true, CFG).unload).toBe(false);
    expect(heroDecision(500, false, false, CFG).unload).toBe(true);
    expect(heroDecision(500, false, false, CFG).load).toBe(false);
  });

  test('defaults are the manifest distances', () => {
    expect(HERO_DEFAULT_SWITCH_M).toEqual(CFG);
    expect(heroDecision(100, false, true).full).toBe(true);
  });
});

const heroEntry = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: 'peremohy-11',
  position: [875.758, 16.5938, 177.825],
  yaw: -0.240117,
  full: {
    url: 'heroes/peremohy-11.glb',
    sha256: 'a'.repeat(64),
    bytes: 8233348,
    triangles: 117600,
  },
  lod: { sha256: 'b'.repeat(64), bytes: 378736, triangles: 3540 },
  switch: { preloadM: 250, showFullM: 120, hideFullM: 140, unloadM: 400 },
  ...over,
});
const heroManifest = (heroes: unknown): Record<string, unknown> => ({ format: 1, heroes });

describe('parseHeroManifest', () => {
  test('parses a full entry with switch distances', () => {
    const parsed = parseHeroManifest(heroManifest([heroEntry()]))!;
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      id: 'peremohy-11',
      position: [875.758, 16.5938, 177.825],
      yaw: -0.240117,
      fullUrl: 'heroes/peremohy-11.glb',
      fullBytes: 8233348,
      triangles: 117600,
      switchM: CFG,
    });
    expect(parsed[0]!.sha256).toBe('a'.repeat(64));
  });

  test('missing switch block falls back to the defaults', () => {
    const entry = heroEntry();
    delete entry.switch;
    const parsed = parseHeroManifest(heroManifest([entry]))!;
    expect(parsed[0]!.switchM).toEqual(HERO_DEFAULT_SWITCH_M);
  });

  test('empty heroes list is valid; garbage is not', () => {
    expect(parseHeroManifest(heroManifest([]))).toEqual([]);
    expect(parseHeroManifest(null)).toBeNull();
    expect(parseHeroManifest({ format: 2, heroes: [] })).toBeNull();
    expect(parseHeroManifest({ format: 1 })).toBeNull();
  });

  test('rejects traversal urls, duplicate ids and misordered distances', () => {
    const badUrl = heroEntry({
      full: { url: '../heroes/peremohy-11.glb', bytes: 10 },
    });
    expect(parseHeroManifest(heroManifest([badUrl]))).toBeNull();
    expect(parseHeroManifest(heroManifest([heroEntry(), heroEntry()]))).toBeNull();
    const badSwitch = heroEntry({
      switch: { preloadM: 250, showFullM: 120, hideFullM: 140, unloadM: 200 },
    });
    expect(parseHeroManifest(heroManifest([badSwitch]))).toBeNull();
    const badPos = heroEntry({ position: [1, 2] });
    expect(parseHeroManifest(heroManifest([badPos]))).toBeNull();
  });

  test('tile node name for a hero', () => {
    expect(heroLodNodeName('peremohy-11')).toBe('hero_lod_peremohy-11');
  });
});
