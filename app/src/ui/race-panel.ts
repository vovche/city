// The windows of the race under the bridge: the invitation, the pause and the result.
import './race.css';
import { MISSED_S, RIVALS, seconds } from '../game/air-race';
import { button, createSheet, el } from './sheet';

export interface RaceRow {
  name: string;
  timeS: number;
  me?: boolean;
}

export interface RacePanel {
  readonly isOpen: boolean;
  menu(state: { best: number | null; obstacle: string | null; running: boolean }): void;
  /** `rows` from the fastest to the slowest. */
  result(state: { place: number; rows: readonly RaceRow[]; missed: number; record: boolean; best: number }): void; // prettier-ignore
  failed(heading: string, why: string): void;
  close(): void;
  dispose(): void;
}

export interface RacePanelOptions {
  touch(): boolean;
  onStart(): void;
  onQuit(): void;
  onOpen(): void;
  onClose(): void;
}

const HEADINGS = ['🥇 Перше місце!', '🥈 Друге місце', '🥉 Третє місце', 'Четверте місце'];
const WORDS = [
  'Оксана просить показати, де в тебе захований мотор.',
  'Оксана озирнулась двічі. Це вже визнання.',
  'Дядько Льоня наливає тобі чаю з термоса.',
  'Баба Галя каже: фіранки теж не одразу полетіли.',
];
const nothing = (): void => undefined;

export function createRacePanel(options: RacePanelOptions): RacePanel {
  const sheet = createSheet('bell-race-sheet', 'Гонка під мостом', options);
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
    menu({ best, obstacle, running }) {
      if (running)
        return sheet.show(
          'Гонка під мостом',
          go('Далі', nothing),
          go('Спочатку', options.onStart),
          go('Закінчити гонку', options.onQuit),
        );
      const start = go('На старт!', options.onStart);
      start.disabled = obstacle !== null;
      sheet.show(
        '🪂 Гонка під мостом',
        text(
          `Пролети під «Стрімкою ланню» й дотягни до фінішу. Понад мостом чи збоку від опор не рахується, а пропущене кільце додає ${MISSED_S} с.`,
        ),
        text(
          options.touch()
            ? 'Палець угору: розбіг і пікірування. Вниз: гальмо. Убік: поворот.'
            : 'W: розбіг і пікірування. S: гальмо. A і D: поворот.',
        ),
        text('Пірнаєш — швидше, але нижче. Жовтий стовп теплого повітря піднімає.'),
        text(`Суперники: ${RIVALS.map(({ name, about }) => `${name} (${about})`).join(', ')}.`),
        ...(best === null ? [] : [text(`Твій рекорд: ${seconds(best)}.`)]),
        ...(obstacle ? [text(obstacle)] : []),
        start,
      );
    },
    result({ place, rows, missed, record, best }) {
      const table = el('ol', 'bell-race__table');
      for (const { name, timeS, me } of rows) {
        const row = el('li', '');
        row.append(el('span', '', name), el('b', '', seconds(timeS)));
        row.toggleAttribute('data-me', me === true);
        table.append(row);
      }
      sheet.show(
        HEADINGS[place - 1]!,
        table,
        text(WORDS[place - 1]!),
        ...(missed ? [text(`Пропущено кілець: ${missed}, це +${missed * MISSED_S} с.`)] : []),
        text(record ? '🏆 Новий рекорд!' : `Твій рекорд: ${seconds(best)}.`),
        go('Ще раз', options.onStart),
        go('Досить', options.onQuit),
      );
    },
    failed(heading, why) {
      sheet.show(heading, text(why), go('Ще раз', options.onStart), go('Досить', options.onQuit));
    },
    close: sheet.dismiss,
    dispose: sheet.dispose,
  };
}
