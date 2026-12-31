// The windows of the driving exam: the invitation, a question at a stop and the marked sheet.
import { EXAMINER, FAULTS, PASS_MARK, verdict, type Mistake } from '../game/driving-exam';
import type { Question } from '../game/exam-questions';
import { button, createSheet, el } from './sheet';

export interface ExamPanel {
  readonly isOpen: boolean;
  menu(state: { running: boolean; best: number; obstacle: string | null }): void;
  /** `done` is called once; a closed window counts as a wrong answer. */
  ask(question: Question, done: (right: boolean) => void): void;
  result(mark: number, mistakes: readonly Mistake[], best: number): void;
  close(): void;
  dispose(): void;
}

export interface ExamPanelOptions {
  onStart(): void;
  onQuit(): void;
  onOpen(): void;
  onClose(): void;
}

export function createExamPanel(options: ExamPanelOptions): ExamPanel {
  const sheet = createSheet('bell-exam-sheet', 'Автошкола', options);
  const { body, show, close } = sheet;
  const text = (words: string): HTMLElement => el('p', 'bell-exam-sheet__text', words);
  const go = (words: string, click: () => void): HTMLButtonElement =>
    button('bell-exam-sheet__go', words, () => {
      sheet.dismiss();
      click();
    });

  return {
    get isOpen() {
      return sheet.isOpen;
    },
    menu({ running, best, obstacle }) {
      if (running)
        return show(
          'Іспит триває',
          go('Їхати далі', () => undefined),
          go('Почати спочатку', options.onStart),
          go('Завершити без оцінки', options.onQuit),
        );
      const begin = go('Почати іспит', options.onStart);
      begin.disabled = obstacle !== null;
      show(
        'Автошкола: іспит',
        text(
          `${EXAMINER} сідає поруч. Три проїзди на світлофор, коло і чотири запитання, хвилин на п’ять. Авто саме опиниться на старті.`,
        ),
        text(
          `Стоп-ліній на асфальті нема, тож на червоне стій перед переходом або перехрестям. Складено від ${PASS_MARK} балів.`,
        ),
        ...(best ? [text(`Твоя найкраща оцінка: ${best} з 12.`)] : []),
        ...(obstacle ? [text(obstacle)] : []),
        begin,
      );
    },
    ask({ ask, options: answers, why }, done) {
      let right = false;
      const order = answers.map((words, i) => ({ words, i, key: Math.random() }));
      order.sort((a, b) => a.key - b.key);
      const choices = order.map(({ words, i }, n) =>
        button('bell-exam-sheet__answer', `${n + 1}. ${words}`, () => {
          right = i === 0;
          choices.forEach((choice, k) => {
            choice.disabled = true;
            if (order[k]!.i === 0) choice.toggleAttribute('data-right', true);
          });
          choices[n]!.toggleAttribute('data-chosen', true);
          body.append(
            text(`${right ? '✓ Правильно.' : '✗ Ні.'} ${why}`),
            button('bell-exam-sheet__go', 'Їдемо далі', close),
          );
          body.scrollTop = body.scrollHeight;
        }),
      );
      show(`${EXAMINER} питає`, text(ask), ...choices);
      sheet.onLeave(() => done(right));
    },
    result(mark, mistakes, best) {
      const passed = mark >= PASS_MARK;
      const stamp = el('div', 'bell-exam-sheet__mark', `${mark}`);
      stamp.toggleAttribute('data-passed', passed);
      stamp.append(el('small', '', passed ? 'СКЛАДЕНО' : 'НЕ СКЛАДЕНО'));
      const list = el('ul', 'bell-exam-sheet__list');
      for (const kind of new Set(mistakes)) {
        const times = mistakes.filter(other => other === kind).length;
        const { title: name, why, cost } = FAULTS[kind];
        const item = el('li', '');
        const label = `${name}${times > 1 ? ` ×${times}` : ''}: −${cost * times}. `;
        item.append(el('b', '', label), why);
        list.append(item);
      }
      show(
        `Оцінка: ${mark} з 12`,
        stamp,
        text(`${EXAMINER}: «${verdict(mark)}»`),
        ...(mistakes.length ? [list] : []),
        text(`Найкраща оцінка: ${best} з 12.`),
        go('Перескласти', options.onStart),
        go('Їхати вільно', () => undefined),
      );
    },
    // Closed by the game and not by the player: nothing has been answered.
    close: sheet.dismiss,
    dispose: sheet.dispose,
  };
}
