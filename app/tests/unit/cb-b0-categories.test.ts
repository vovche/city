import { afterEach, describe, expect, test } from 'bun:test';
import {
  CATEGORIES,
  categoryForKey,
  categoryOfTool,
  defaultTool,
} from '../../src/build/categories';
import { open, press, type Harness } from './cb-b0-harness';

let h: Harness | null = null;
afterEach(() => {
  h?.close();
  h = null;
});

describe('CB-B0 category registry', () => {
  test('keys 1-6 map to the six categories in order', () => {
    expect(CATEGORIES.map(c => c.key)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(CATEGORIES.map(c => c.id)).toEqual([
      'roads',
      'zones',
      'buildings',
      'nature',
      'fences',
      'bulldozer',
    ]);
    expect(categoryForKey('6')?.id).toBe('bulldozer');
    expect(categoryForKey('7')).toBeUndefined();
  });

  test('each category has a default tool that maps back to its own category', () => {
    expect(CATEGORIES.map(c => defaultTool(c.id))).toEqual([
      'road',
      'zone',
      'select',
      'tree',
      'fence',
      'bulldozer',
    ]);
    for (const c of CATEGORIES) {
      for (const tool of c.tools) expect(categoryOfTool(tool.id)).toBe(c.id);
    }
    expect(defaultTool('unknown')).toBeNull();
  });

  test('all sub-tools remain available', () => {
    const tools = (id: string) => CATEGORIES.find(c => c.id === id)!.tools.map(t => t.id);
    expect(tools('buildings')).toEqual(['select', 'building']);
    expect(tools('nature')).toEqual(['tree', 'brush', 'clear']);
    expect(tools('fences')).toEqual(['fence']);
    expect(tools('bulldozer')).toEqual(['bulldozer']);
    expect(categoryOfTool('building')).toBe('buildings');
    expect(categoryOfTool('fence')).toBe('fences');
    expect(defaultTool('buildings')).toBe('select');
  });
});

describe('CB-B0 categories in the editor', () => {
  test('digit keys switch the category and its default tool', () => {
    h = open();
    expect(h.editor.category).toBe('buildings');
    press('Digit4', '4');
    expect([h.editor.category, h.editor.tool]).toEqual(['nature', 'tree']);
    press('Digit5', '5');
    expect([h.editor.category, h.editor.tool]).toEqual(['fences', 'fence']);
    press('Digit6', '6');
    expect([h.editor.category, h.editor.tool]).toEqual(['bulldozer', 'bulldozer']);
    press('Digit3', '3');
    expect([h.editor.category, h.editor.tool]).toEqual(['buildings', 'select']);
  });

  test('both planning tools activate from keys and the API, unknown categories do not', () => {
    h = open();
    press('Digit4', '4');
    press('Digit1', '1');
    expect([h.editor.category, h.editor.tool]).toEqual(['roads', 'road']);
    press('Digit2', '2');
    expect([h.editor.category, h.editor.tool]).toEqual(['zones', 'zone']);
    expect(h.editor.setCategory('roads')).toBe(true);
    expect(h.editor.setCategory('zones')).toBe(true);
    expect(h.editor.notice).toBeNull();
    h.editor.notice = 'Keep the current feedback';
    expect(h.editor.setCategory('nope')).toBe(false);
    expect([h.editor.category, h.editor.tool]).toEqual(['zones', 'zone']);
    expect(h.editor.notice).toBe('Keep the current feedback');
  });

  test('a sub-tool of a category keeps the category (Новий будинок)', () => {
    h = open();
    h.editor.setTool('building');
    expect([h.editor.category, h.editor.tool]).toEqual(['buildings', 'building']);
  });

  test('the debug api mirrors the editor', () => {
    h = open();
    h.editor.api.setCategory('fences');
    expect(h.editor.api.category()).toBe('fences');
    expect(h.editor.api.tool()).toBe('fence');
    h.editor.api.setCategory('roads');
    expect(h.editor.api.category()).toBe('roads');
    expect(h.editor.api.tool()).toBe('road');
    const stats = h.editor.api.stats()!;
    expect(stats.buildings).toBe(2);
    expect(stats.roadsKm).toBeCloseTo(0.14, 6);
    expect(stats.changes).toBe(0);
    expect(stats.saved).toBe(true);
  });
});
