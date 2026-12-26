import { describe, expect, test } from 'bun:test';
import { HUNGER } from '../../src/game/economy';
import { hungerLevel, hungerText } from '../../src/ui/hunger-text';

const state = { stomach: HUNGER.low, items: 0, money: 100, cheapest: 10 };

describe('hunger warning', () => {
  test('levels follow the thresholds', () => {
    expect(hungerLevel(HUNGER.low + 1)).toBeNull();
    expect(hungerLevel(HUNGER.low)).toBe('hungry');
    expect(hungerLevel(HUNGER.critical)).toBe('critical');
    expect(hungerLevel(0)).toBe('critical');
  });

  test('the advice fits the bag, the wallet and the screen', () => {
    expect(hungerText({ ...state, stomach: HUNGER.max }, false)).toBeNull();
    expect(hungerText(state, false)!.advice).toContain('карта — M');
    expect(hungerText(state, true)!.advice).not.toContain('M)');
    expect(hungerText({ ...state, items: 1 }, true)!.advice).toContain('торкніться');
    expect(hungerText({ ...state, money: 0 }, false)!.advice).toContain('тест');
    expect(hungerText({ ...state, stomach: 0 }, false)!.title).toContain('тане');
  });
});
