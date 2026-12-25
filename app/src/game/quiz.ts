// The English test of the Vysoke school: a matching table of sentences with a gap and the words that
// fill them, a mark out of 12 and the pay for it. Pure; the topics are files in quiz-topics/.
import bePast from './quiz-topics/be-past.json';
import bePresent from './quiz-topics/be-present.json';
import object from './quiz-topics/pronouns-object.json';
import possessive from './quiz-topics/pronouns-possessive.json';
import subject from './quiz-topics/pronouns-subject.json';

export interface Topic {
  id: string;
  title: string;
  task: string;
  /** The word that fits, by whom a sentence is about. */
  forms: Readonly<Record<string, string>>;
  /** Words on the table that fit nowhere. */
  extra: readonly string[];
  items: readonly { text: string; who: string }[];
}

export const TOPICS: readonly Topic[] = [subject, object, possessive, bePresent, bePast];

export const ROWS = 8;
/** The same word is asked at most this often in one table. */
const SAME_ANSWER = 2;

export interface Row {
  text: string;
  answer: string;
}
export interface Table {
  rows: Row[];
  /** The words to put in: one for each row and the extra ones, shuffled. */
  words: string[];
}

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export const answerOf = (topic: Topic, who: string): string => topic.forms[who]!;

/** The word as it stands in its sentence: with a capital at the start of one. */
export const wordIn = (text: string, word: string): string =>
  text.startsWith('___') ? word.charAt(0).toUpperCase() + word.slice(1) : word;

/** Sentences and words for one test, different each time. */
export function drawTable(topic: Topic, random: () => number = Math.random): Table {
  const used = new Map<string, number>();
  // With only two or three different words they have to come round more often.
  const kinds = new Set(Object.values(topic.forms)).size;
  const limit = Math.max(SAME_ANSWER, Math.ceil(ROWS / kinds));
  const rows: Row[] = [];
  for (const item of shuffle(topic.items, random)) {
    const answer = answerOf(topic, item.who);
    const times = used.get(answer) ?? 0;
    if (times >= limit) continue;
    used.set(answer, times + 1);
    rows.push({ text: item.text, answer });
    if (rows.length === ROWS) break;
  }
  return { rows, words: shuffle([...rows.map(r => r.answer), ...topic.extra], random) };
}

/** A mark of the Ukrainian school, 1–12. */
export const markOf = (right: number, total: number): number =>
  Math.max(1, Math.round((right / total) * 12));

/** ₴ for a mark: nothing below the «достатній» level. */
export function payOfMark(mark: number): number {
  if (mark >= 12) return 300;
  if (mark >= 10) return 220;
  if (mark >= 7) return 120;
  return 0;
}

/** What the same topic pays on the same day: the first time all, then less, then nothing. */
const REPEAT = [1, 0.5, 0.25] as const;

export interface TestLog {
  /** Local date the counts belong to. */
  day: string;
  /** Paid tests of each topic that day. */
  paid: Record<string, number>;
}

export const shareToday = (log: TestLog, topic: string, day: string): number =>
  REPEAT[log.day === day ? (log.paid[topic] ?? 0) : 0] ?? 0;

/** The pay of a finished test; counts it when it earns something. */
export function payTest(log: TestLog, topic: string, mark: number, day: string): number {
  const pay = Math.round(payOfMark(mark) * shareToday(log, topic, day));
  if (log.day !== day) Object.assign(log, { day, paid: {} });
  if (pay > 0) log.paid[topic] = (log.paid[topic] ?? 0) + 1;
  return pay;
}
