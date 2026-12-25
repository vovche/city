import { describe, expect, test } from 'bun:test';
import { advanceKnockdown } from '../../src/render/pedestrian-impact';

describe('a beaten person', () => {
  test('stays down until taken away', () => {
    const person = { knock: { elapsedS: 0, dirX: 1, dirZ: 0, held: true }, immuneS: 0 };
    for (let i = 0; i < 1000; i++) expect(advanceKnockdown(person, 0.1)).toBe(true);
    expect(person.knock).not.toBeNull();
  });
});
