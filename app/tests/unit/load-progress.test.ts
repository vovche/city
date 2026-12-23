import { describe, expect, test } from 'bun:test';
import {
  createLoadModel,
  LOAD_FAILED_TEXT,
  LOADING_TEXT,
  RETRY_LOAD_TEXT,
} from '../../src/ui/load-progress';

describe('load progress model', () => {
  test('percent follows real progress inside the world stage and never goes down', () => {
    const m = createLoadModel();
    expect(m.view().percent).toBe(0);
    m.set('world', 0.5);
    expect(m.view().percent).toBe(33); // 65% of the bar belongs to the download
    m.set('world', 0.2);
    expect(m.view().percent).toBe(33);
    m.set('world', 1);
    expect(m.view().percent).toBe(65);
  });

  test('stages move forward only; late events of an earlier stage are ignored', () => {
    const m = createLoadModel();
    m.set('world', 1);
    m.set('city', 0.5);
    m.set('world', 0.3); // the model parser reports its own 0..1 after the download
    const view = m.view();
    expect(view.percent).toBe(83);
  });

  test('two stages reach 100% when the city is built', () => {
    const m = createLoadModel();
    m.set('city', 1);
    expect(m.view().percent).toBe(100);
  });

  test('junk fractions are clamped', () => {
    const m = createLoadModel();
    m.set('world', Number.NaN);
    expect(m.view().percent).toBe(0);
    m.set('world', 7);
    expect(m.view().percent).toBe(65);
  });

  test('texts have no technical jargon', () => {
    const all = [LOADING_TEXT, LOAD_FAILED_TEXT, RETRY_LOAD_TEXT];
    expect(LOADING_TEXT).toContain('Будуємо місто');
    for (const text of all) expect(text).not.toMatch(/glb|json|hash|http|wasm|\d{3}/i);
  });
});
