// The English test in the running game: inside classroom №4 of the Vysoke school the action key
// opens it. It is the main way to earn money (game/quiz.ts).
import { ENGLISH_ROOM } from '../site/school-signs';
import { worldToSchool, worldYToSchool } from '../site/school-world';
import { createQuizPanel } from '../ui/quiz-panel';
import type { Session } from './session';

export interface SchoolTest {
  /** True when the player is in the classroom and the test owns the action button. */
  prompt(hint: HTMLElement): boolean;
  /** The action key: opens the test; false when the player is not in the classroom. */
  toggle(): boolean;
}

export function createSchoolTest(s: Session): SchoolTest {
  const panel = createQuizPanel({
    share: topic => s.economy?.testShare(topic) ?? 0,
    finish: (topic, mark) => s.economy?.payTest(topic, mark) ?? 0,
    onOpen: () => s.setKeyboardOwner('quiz', true),
    onClose: () => s.setKeyboardOwner('quiz', false),
  });
  s.onDispose(() => panel.dispose());

  const inRoom = (): boolean => {
    const at = s.current;
    if (!s.school || s.site !== s.school || !at) return false;
    const { x, z } = worldToSchool(at.x, at.z);
    const { x0, x1, z0, z1, floorY } = ENGLISH_ROOM;
    return x > x0 && x < x1 && z > z0 && z < z1 && Math.abs(worldYToSchool(at.y) - floorY) < 1;
  };

  return {
    prompt(hint) {
      if (!inRoom()) return false;
      const text = 'G — тест з англійської (заробіток)';
      if (hint.textContent !== text) hint.textContent = text;
      if (hint.style.display !== '') hint.style.display = '';
      s.touchControls.setCanEnter(true, 'quiz');
      return true;
    },
    toggle() {
      if (!inRoom()) return false;
      if (!s.keyboardOwned()) panel.open();
      return true;
    },
  };
}
