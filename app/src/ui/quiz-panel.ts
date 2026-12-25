// The test on the screen: the list of topics, the matching table (tap a word, then a gap, or the
// other way round) and the marked work with the right answers.
import './quiz.css';
import { drawTable, markOf, TOPICS, wordIn, type Table, type Topic } from '../game/quiz';
import { pushEscapeLayer } from './escape';
import { mountHud, unmountHud } from './hud-regions';

export interface QuizPanel {
  readonly isOpen: boolean;
  open(): void;
  close(): void;
  dispose(): void;
}

export interface QuizOptions {
  /** What a topic pays today, as a share of the full pay. */
  share(topic: string): number;
  /** Pays for a finished test; the sum in ₴. */
  finish(topic: string, mark: number): number;
  onOpen(): void;
  onClose(): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
};
const button = (cls: string, text: string, click: () => void): HTMLButtonElement => {
  const node = el('button', cls, text);
  node.type = 'button';
  node.onclick = click;
  return node;
};

export function createQuizPanel(options: QuizOptions): QuizPanel {
  const panel = el('div', 'bell-quiz');
  panel.id = 'bell-quiz';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Тест з англійської');
  panel.hidden = true;
  const title = el('span', '');
  const head = el('div', 'bell-quiz__head');
  const body = el('div', 'bell-quiz__body');
  let leaveEscape: (() => void) | null = null;

  const close = (): void => {
    if (panel.hidden) return;
    panel.hidden = true;
    leaveEscape?.();
    leaveEscape = null;
    options.onClose();
  };
  const shut = button('bell-quiz__close', '✕', close);
  shut.setAttribute('aria-label', 'Закрити');
  head.append(title, shut);
  panel.append(head, body);
  mountHud(panel, 'center');

  const topics = (): void => {
    title.textContent = 'Тест з англійської';
    const note = el(
      'p',
      'bell-quiz__task',
      'Обери тему. 12 балів — 300 ₴, 10–11 — 220 ₴, 7–9 — 120 ₴, менше — без оплати. Повтор тієї самої теми сьогодні платить менше.',
    );
    body.replaceChildren(
      note,
      ...TOPICS.map(topic => {
        const share = options.share(topic.id);
        const item = button('bell-quiz__topic', topic.title, () => run(topic));
        const pay =
          share === 1 ? '' : share ? ` · сьогодні ${share * 100}%` : ' · сьогодні без оплати';
        item.append(el('small', '', pay));
        return item;
      }),
    );
  };

  const run = (topic: Topic): void => {
    const table = drawTable(topic);
    title.textContent = topic.title;
    /** Which word of the list lies in each row. */
    const put: (number | null)[] = table.rows.map(() => null);
    let word: number | null = null;
    let row: number | null = null;
    const rows = el('ol', 'bell-quiz__rows');
    const bank = el('div', 'bell-quiz__bank');
    const done = button('bell-quiz__go', 'Здати роботу', () => mark(topic, table, put));

    const place = (r: number, w: number): void => {
      const old = put.indexOf(w);
      if (old >= 0) put[old] = null;
      put[r] = w;
      word = row = null;
    };
    const draw = (): void => {
      rows.replaceChildren(
        ...table.rows.map(({ text }, r) => {
          const [before, after] = text.split('___');
          const w = put[r];
          const gap = button(
            'bell-quiz__gap',
            w === null ? '___' : wordIn(text, table.words[w!]!),
            () => {
              if (word !== null) place(r, word);
              else if (put[r] !== null) put[r] = null;
              else row = row === r ? null : r;
              draw();
            },
          );
          gap.toggleAttribute('data-on', row === r);
          const line = el('li', 'bell-quiz__row');
          line.append(before!, gap, after!);
          return line;
        }),
      );
      bank.replaceChildren(
        ...table.words.map((text, w) => {
          const card = button('bell-quiz__word', text, () => {
            if (row !== null) place(row, w);
            else word = word === w ? null : w;
            draw();
          });
          card.toggleAttribute('data-on', word === w);
          card.toggleAttribute('data-used', put.includes(w));
          return card;
        }),
      );
      done.disabled = put.includes(null);
    };
    draw();
    body.replaceChildren(el('p', 'bell-quiz__task', topic.task), rows, bank, done);
  };

  const mark = (topic: Topic, table: Table, put: readonly (number | null)[]): void => {
    const given = put.map(w => (w === null ? '—' : table.words[w]!));
    const right = table.rows.filter((r, i) => r.answer === given[i]).length;
    const grade = markOf(right, table.rows.length);
    const pay = options.finish(topic.id, grade);
    title.textContent = `Оцінка: ${grade} з 12`;
    const summary = el(
      'p',
      'bell-quiz__task',
      `Правильно ${right} з ${table.rows.length}. ${pay ? `Зароблено ${pay} ₴.` : 'Цього разу без оплати.'}`,
    );
    const list = el('ol', 'bell-quiz__rows');
    table.rows.forEach(({ text, answer }, i) => {
      const line = el('li', 'bell-quiz__row');
      const ok = given[i] === answer;
      line.toggleAttribute('data-wrong', !ok);
      line.textContent = `${ok ? '✓' : '✗'} ${text.replace('___', wordIn(text, answer))}`;
      if (!ok)
        line.append(
          el(
            'small',
            '',
            ` — у тебе «${wordIn(text, given[i]!)}», правильно «${wordIn(text, answer)}»`,
          ),
        );
      list.append(line);
    });
    body.replaceChildren(
      summary,
      list,
      button('bell-quiz__go', 'Інша тема', topics),
      button('bell-quiz__go', 'Ще раз', () => run(topic)),
    );
    body.scrollTop = 0;
  };

  return {
    get isOpen() {
      return !panel.hidden;
    },
    open() {
      if (!panel.hidden) return;
      panel.hidden = false;
      leaveEscape = pushEscapeLayer(close);
      topics();
      options.onOpen();
    },
    close,
    dispose() {
      close();
      unmountHud(panel);
    },
  };
}
