// B4 «Бюджет» widget texts and palette contrast (pure, no DOM).
import { describe, expect, test } from 'bun:test';
import { CITY_VIEW_MODES } from '../../src/render/city-view';
import {
  BUDGET_LEVELS,
  budgetPalette,
  contrast,
  luminance,
  readableText,
} from '../../src/build/budget-overlay-palette';
import { budgetReport, formatBytes, formatShare } from '../../src/build/budget-overlay-report';
import { delta, fixtureHeat } from './cb-b4-heat-fixture';

const plain = (s: string) => s.replace(/\s/g, ' ');

describe('B4 budget report', () => {
  test('aimed tile: id, worst share, rows with limits; meshes have no limit', () => {
    const heat = fixtureHeat();
    if (!heat.ok) throw new Error('fixture');
    const r = budgetReport(heat, heat.tiles[1]!);
    expect(r.status).toBe('ready');
    expect(r.badge).toBe('5/6');
    expect(plain(r.limits)).toBe('Ліміти low (орієнтовні): 102 000 трикутників · 2,55 МБ на тайл');
    const t = r.tile!;
    expect(t.title).toBe('Тайл 1_0');
    expect(t.level).toBe('near');
    expect(t.percent).toBe('88 %');
    expect(t.approximate).toBe(false);
    expect(t.rows.map(x => [x.key, plain(x.value), plain(x.limit), x.share])).toEqual([
      ['triangles', '90 000', 'з 102 000', '88 %'],
      ['bytes', '300 КБ', 'з 2,55 МБ', '12 %'],
      ['meshes', '7', 'ліміту немає', null],
    ]);
    expect(t.notes).toEqual([]);
  });

  test('session delta is marked approximate with signed deltas and notes', () => {
    const d = delta({
      '0_0': {
        triangles: 1_240,
        bytes: 22_000,
        meshes: 2,
        instancedTrees: 30,
        private: { triangles: 500, bytes: 0, meshes: 0 },
      },
    });
    d.unresolved = ['b/7'];
    const heat = fixtureHeat(d);
    if (!heat.ok) throw new Error('fixture');
    const t = budgetReport(heat, heat.tiles[0]!).tile!;
    expect(t.approximate).toBe(true);
    expect(t.rows.map(x => x.delta && plain(x.delta))).toEqual(['+1 740', '+22 КБ', '+2']);
    expect(t.notes.join('|')).toContain('Оцінка');
    expect(t.notes.join('|')).not.toContain('±20 %');
    expect(t.notes.join('|')).toContain('Приватна забудова');
    expect(t.notes.join('|')).toContain('Дерева +30');
    expect(t.notes.join('|')).toContain('Без ціни: 1');
  });

  test('stale or missing package: no numbers, the reason is shown', () => {
    const stale = budgetReport(
      { ok: false, reason: 'tiles', message: 'Індекс бюджету застарів' },
      null,
    );
    expect(stale).toMatchObject({
      status: 'stale',
      tile: null,
      message: 'Індекс бюджету застарів',
    });
    expect(budgetReport(null, null).status).toBe('missing');
    expect(budgetReport(fixtureHeat(), null).message).toBe('Наведіть приціл на тайл міста');
  });

  test('shares never round across the limit; bytes in decimal units', () => {
    expect(formatShare(1.002, true)).toBe('101 %');
    expect(formatShare(0.998, false)).toBe('100 %');
    expect(formatShare(1, false)).toBe('100 %');
    expect(plain(formatBytes(369_720))).toBe('370 КБ');
    expect(formatBytes(-22_000).startsWith('-')).toBe(true);
  });
});

describe('B4 budget palettes', () => {
  test.each([...CITY_VIEW_MODES])(
    '%s: levels differ in luminance, chips readable, edge crisp',
    mode => {
      const p = budgetPalette(mode);
      const [ok, near, over] = BUDGET_LEVELS.map(l => p.level[l]);
      // Greyscale order near > ok > over, each step distinguishable.
      expect(luminance(near!)).toBeGreaterThan(luminance(ok!));
      expect(luminance(ok!)).toBeGreaterThan(luminance(over!));
      expect(contrast(near!, ok!)).toBeGreaterThanOrEqual(1.25);
      expect(contrast(ok!, over!)).toBeGreaterThanOrEqual(1.5);
      for (const level of BUDGET_LEVELS) {
        const colour = p.level[level];
        // WCAG AA text on the chip, AA graphics for the tile edge.
        expect(contrast(readableText(colour), colour)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.edge, colour)).toBeGreaterThanOrEqual(3);
        expect(contrast(p.hover, colour)).toBeGreaterThanOrEqual(1.1);
      }
      expect(contrast(p.hover, p.hoverCasing)).toBeGreaterThanOrEqual(7);
      expect(p.fill.ok).toBeLessThan(p.fill.near);
      expect(p.fill.near).toBeLessThan(p.fill.over);
    },
  );
});
