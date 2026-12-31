// A tourist speaks in the taxi: the English words, the choices, a hint, and what it all meant.
import './tourist.css';
import { bonusFor } from '../game/tourist';
import type { Riddle } from '../game/riddles';
import { button, createSheet, el } from './sheet';

export interface TouristPanel {
  /** `done` gets the ₴ earned, once; a closed window earns nothing. */
  ask(name: string, riddle: Riddle, done: (bonus: number) => void): void;
  /** Closed by the game: `done` is not called. */
  close(): void;
  dispose(): void;
}

export function createTouristPanel(hooks: { onOpen(): void; onClose(): void }): TouristPanel {
  const sheet = createSheet('bell-tourist-sheet', 'Турист говорить', hooks);
  const { body } = sheet;
  return {
    ask(name, { say, ask, options, hint, why }, done) {
      let misses = 0;
      let hinted = false;
      let bonus = 0;
      const speech = el('p', 'bell-tourist__say', say);
      speech.lang = 'en';
      const task = el('p', 'bell-exam-sheet__text', ask);
      const answers = options.map(option => {
        const node = button('bell-exam-sheet__answer', '', () => choose(node, option.reply));
        return { option, node, key: Math.random() };
      });
      answers.sort((a, b) => a.key - b.key);
      /** The keys 1, 2, 3 press what can still be chosen. */
      const number = (): void => {
        let n = 0;
        for (const { node, option } of answers)
          node.textContent = node.disabled ? `✗ ${option.text}` : `${++n}. ${option.text}`;
      };
      const tell = (verdict: string): void => {
        for (const { node, option } of answers) {
          node.disabled = true;
          node.toggleAttribute('data-right', !option.reply);
        }
        help.remove();
        body.append(
          el('p', 'bell-exam-sheet__text', `${verdict} ${why}`),
          button('bell-exam-sheet__go', 'Далі', sheet.close),
        );
        body.scrollTop = body.scrollHeight;
      };
      const choose = (node: HTMLButtonElement, reply?: string): void => {
        if (!reply) {
          bonus = bonusFor(misses, hinted);
          return tell(bonus ? `✓ Правильно, +${bonus} ₴.` : '✓ Так, це воно.');
        }
        misses++;
        node.disabled = true;
        node.toggleAttribute('data-chosen', true);
        number();
        speech.textContent = reply;
        task.textContent = `Ні, не те. Перша фраза була: «${say}» ${ask}`;
        body.scrollTop = 0;
      };
      const help = el('div', 'bell-tourist__help');
      const clue = button('bell-tourist__hint', '💡 Підказка, але бонус менший', () => {
        hinted = true;
        clue.remove();
        help.append(el('p', 'bell-exam-sheet__text', `💡 ${hint}`));
      });
      const giveUp = button('bell-tourist__hint', 'Покажи відповідь', () =>
        tell('Ось що це було.'),
      );
      help.append(clue, giveUp);
      number();
      sheet.show(`${name} каже`, speech, task, ...answers.map(({ node }) => node), help);
      sheet.onLeave(() => done(bonus));
    },
    close: sheet.dismiss,
    dispose: sheet.dispose,
  };
}
