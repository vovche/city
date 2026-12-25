import { describe, expect, test } from 'bun:test';
import { MONEY } from '../../src/game/economy';
import {
  answerOf,
  drawTable,
  markOf,
  payOfMark,
  payTest,
  ROWS,
  TOPICS,
  type TestLog,
} from '../../src/game/quiz';

/** The grammar, written apart from the data: the word for each person. */
const GRAMMAR: Record<string, string> = {
  'pronouns-subject': '1s I|2 You|3m He|3f She|3n It|1p We|3p They',
  'pronouns-object': '1s me|2 you|3m him|3f her|3n it|1p us|3p them',
  'pronouns-possessive': '1s my|2 your|3m his|3f her|3n its|1p our|3p their',
  'be-present': '1s am|2 are|3m is|3f is|3n is|1p are|3p are',
  'be-past': '1s was|2 were|3m was|3f was|3n was|1p were|3p were',
};
const PAST = /yesterday|last|ago/i;

describe('English test', () => {
  for (const topic of TOPICS) {
    test(`${topic.id}: every sentence has one gap and the right word`, () => {
      const forms = Object.fromEntries(GRAMMAR[topic.id]!.split('|').map(p => p.split(' ')));
      expect(topic.forms).toEqual(forms);
      expect(topic.items.length).toBeGreaterThanOrEqual(ROWS * 2);
      for (const item of topic.items) {
        expect(item.text.split('___').length).toBe(2);
        expect(answerOf(topic, item.who)).toBeDefined();
        if (topic.id === 'be-past') expect(item.text).toMatch(PAST);
      }
      expect(new Set(topic.items.map(i => i.text)).size).toBe(topic.items.length);
      // An extra word is never also an answer.
      for (const word of topic.extra) expect(Object.values(topic.forms)).not.toContain(word);
    });

    test(`${topic.id}: a table has a word for every row`, () => {
      for (let n = 0; n < 50; n++) {
        const table = drawTable(topic);
        expect(table.rows.length).toBe(ROWS);
        expect([...table.words].sort()).toEqual(
          [...table.rows.map(r => r.answer), ...topic.extra].sort(),
        );
      }
    });
  }

  test('marks out of 12 and pay by them', () => {
    expect(markOf(ROWS, ROWS)).toBe(12);
    expect(markOf(0, ROWS)).toBe(1);
    expect(payOfMark(markOf(4, ROWS))).toBe(0);
    expect(payOfMark(12)).toBeGreaterThan(payOfMark(9));
  });

  test('the same topic pays less the same day and in full the next', () => {
    const log: TestLog = { day: '', paid: {} };
    expect(payTest(log, 'be-past', 12, 'd1')).toBe(300);
    expect(payTest(log, 'be-past', 3, 'd1')).toBe(0);
    expect(payTest(log, 'be-past', 12, 'd1')).toBe(150);
    expect(payTest(log, 'be-past', 12, 'd1')).toBe(75);
    expect(payTest(log, 'be-past', 12, 'd1')).toBe(0);
    expect(payTest(log, 'be-present', 12, 'd1')).toBe(300);
    expect(payTest(log, 'be-past', 12, 'd2')).toBe(300);
  });

  test('one good test is worth much more than waiting', () => {
    expect(payOfMark(12)).toBeGreaterThan(MONEY.allowance * 10);
  });
});
