// The exam of the driving school in the running game: L or the 🚦 button puts the driven car at
// the start, the examiner sits down beside, asks and marks. The rules are in game/driving-exam.ts.
import {
  createExam,
  examMark,
  FAULTS,
  LIGHTS,
  START,
  type Exam,
  type ExamNews,
} from '../game/driving-exam';
import { QUESTIONS, type Place } from '../game/exam-questions';
import { riderId } from '../render/pedestrian-guests';
import { carRenderer } from '../traffic/car-renderer';
import { isTextField } from '../ui/escape';
import { createTaskHud } from '../ui/exam-hud';
import { createExamPanel } from '../ui/exam-panel';
import type { Waypoint } from '../ui/waypoint';
import { drivenSize } from './driving';
import { roadRules } from './road-rules';
import type { Session } from './session';
import { travelTo } from './travel';

const BEST_KEY = 'bell.driving-school';
/** The examiner waits while the driver is no farther from the car than this, m. */
const PATIENCE_M = 40;
/** The jump to the start may miss it by so much, m. */
const LANDED_M = 5;
/** Standing before a light that has turned green for so long, s. */
const DREAMING_S = 4;
const BUTTON = {
  id: 'bell-exam',
  icon: '🚦',
  word: 'Іспит',
  name: 'Автошкола',
  key: 'L',
};
const NOT_THERE = 'Авто не доїхало до старту, тож іспит не почався. Спробуй ще раз.';

export interface DrivingExam {
  /** Once a frame of the game being played. */
  update(dt: number): void;
  /** The driven car hit something, m/s. */
  crash(mps: number): void;
  /** The driven car knocked somebody down. */
  knock(): void;
  /** Where to drive now; null without an exam. */
  target(): Waypoint | null;
  active(): boolean;
  /** The scenario is switched off: the exam ends without a mark. */
  cancel(): void;
}

export function createDrivingExam(s: Session, storage: Storage | null): DrivingExam {
  let exam: Exam | null = null;
  let mesh: NonNullable<Session['drivenCar']>['mesh'] | null = null;
  let starting = false;
  /** Raised by every start and end, so that a late jump to the start is dropped. */
  let turn = 0;
  let standingS = 0;

  const best = (): number => {
    const mark = Math.floor(Number(storage?.getItem(BEST_KEY)));
    return mark >= 1 && mark <= 12 ? mark : 0;
  };
  const keep = (mark: number): void => {
    try {
      if (mark > best()) storage?.setItem(BEST_KEY, String(mark));
    } catch {
      // Storage is full or forbidden: the mark is still on the screen.
    }
  };

  const seat = (taken: boolean): void => {
    const body = mesh && carRenderer(s.scene).bodyOf?.(mesh);
    if (!body) return;
    if (taken) body.rider = riderId('woman', 1);
    else delete body.rider;
  };
  /** The exam is over, one way or another. */
  const finish = (line?: string): void => {
    turn++;
    seat(false);
    exam = mesh = null;
    starting = false;
    panel.close();
    hud.show(null);
    if (line) hud.say(line);
  };

  /** Why there can be no exam now. */
  const obstacle = (): string | null => {
    if (!s.driveActive || !s.drive) return 'Для іспиту потрібне авто: сядь за кермо.';
    if (s.law?.stars()) return 'Спершу розберись із патрулем, тоді іспит.';
    if (s.orders?.target()) return 'Спершу заверши замовлення: клієнт на іспит не записувався.';
    return null;
  };

  const ask = (place: Exclude<Place, 'finish'>): void => {
    const list = QUESTIONS[place];
    panel.ask(list[Math.floor(Math.random() * list.length)]!, right => {
      if (exam) tell(exam.answered(right));
    });
  };

  const start = async (): Promise<void> => {
    if (obstacle() || starting) return;
    finish();
    const mine = turn;
    starting = true;
    try {
      await travelTo(s, { ...START, exactPose: true });
      if (mine !== turn) return;
      const pose = s.driveActive ? s.drive?.pose() : null;
      if (!pose || Math.hypot(pose.x - START.x, pose.z - START.z) > LANDED_M)
        return finish(NOT_THERE);
      exam = createExam(roadRules(s));
      mesh = s.drivenCar!.mesh;
      seat(true);
      starting = false;
      ask('start');
    } catch (error) {
      console.error('The driving exam did not start', error);
      if (mine === turn) finish(NOT_THERE);
    }
  };

  const tell = (news: readonly ExamNews[]): void => {
    for (const item of news) {
      if (!exam) return;
      if (item.kind === 'mistake') {
        if (FAULTS[item.mistake].line) hud.say(FAULTS[item.mistake].line, true);
      } else if (item.kind === 'leg') hud.say(item.leg.say);
      else if (item.kind === 'slow') hud.say('У місті 50. Стрілка вже хоче більше.');
      else if (item.kind === 'ask') {
        if (item.place !== 'finish') ask(item.place);
      } else {
        const { mistakes } = exam;
        const mark = examMark(mistakes);
        keep(mark);
        finish();
        panel.result(mark, mistakes, best());
      }
    }
  };

  const hud = createTaskHud(BUTTON, () => toggle());
  const panel = createExamPanel({
    onStart: () => void start(),
    onQuit: () => finish('Іспит завершено без оцінки. Повертайся, коли захочеш.'),
    onOpen: () => s.setKeyboardOwner('exam', true),
    onClose: () => s.setKeyboardOwner('exam', false),
  });
  const toggle = (): void => {
    if (panel.isOpen) return panel.close();
    if (!s.scenarios.drivingSchool || s.editor || s.keyboardOwned() || s.law?.detained()) return;
    if (!exam && (!s.driveActive || !s.walk)) return;
    panel.menu({ running: exam !== null, best: best(), obstacle: exam ? null : obstacle() });
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'KeyL' || event.repeat || isTextField(event.target)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    toggle();
  };
  addEventListener('keydown', onKeyDown);
  s.onDispose(() => {
    removeEventListener('keydown', onKeyDown);
    panel.dispose();
    hud.dispose();
  });

  /** Why the exam cannot go on; null while it can. */
  const broken = (): string | null => {
    if (s.law?.stars() || s.law?.detained())
      return 'Іспит перервано: тобою зацікавилась інша комісія. Оцінки нема.';
    if (s.sinking?.active() || s.impacts.kind())
      return 'Іспит перервано. Плавання й польоти здають окремо.';
    if (!s.driveActive) {
      const at = s.heliActive ? s.helicopter?.pose() : s.walker?.get();
      const car = mesh!.position;
      const left = !at || s.heliActive || Math.hypot(at.x - car.x, at.z - car.z) > PATIENCE_M;
      return left ? 'Іспит перервано: водій пішов, а кермо лишилось.' : null;
    }
    return s.drivenCar?.mesh === mesh ? null : 'Іспит перервано: екзаменаторка в іншій машині.';
  };

  /** A word to somebody who sleeps through the green. */
  const wake = (dt: number, x: number, z: number, speed: number, yaw: number): void => {
    const rules = roadRules(s);
    let green = false;
    rules.forNear(x, z, 20, gate => {
      if (gate.kind !== 'stop' || !gate.signal) return;
      const along = (x - gate.x) * gate.hx + (z - gate.z) * gate.hz;
      const ahead = -Math.sin(yaw) * gate.hx - Math.cos(yaw) * gate.hz > 0.8;
      if (ahead && along < 0 && rules.color(gate.signal) === 'green') green = true;
    });
    const before = standingS;
    standingS = green && Math.abs(speed) < 0.3 ? standingS + dt : 0;
    if (before < DREAMING_S && standingS >= DREAMING_S)
      hud.say('Зелений. Кращого кольору вже не буде.');
  };

  return {
    active: () => exam !== null,
    cancel: () => {
      if (exam || starting) finish('Автошколу вимкнено. Далі їдеш вільно.');
      else panel.close();
    },
    target() {
      if (!exam) return null;
      const { x, z, label } = exam.leg();
      return { x, z, label };
    },
    crash(mps) {
      if (exam) tell(exam.crash(mps, roadRules(s).now()));
    },
    knock() {
      if (exam && s.driveActive)
        finish('Іспит перервано: пішохід важливіший за оцінку. Почни спочатку, повільніше.');
    },
    update(dt) {
      const idle = s.driveActive && s.scenarios.drivingSchool && !s.orders?.target();
      hud.setVisible(s.walk && !s.editor && (exam !== null || idle));
      if (!exam) return;
      const reason = broken();
      if (reason) return finish(reason);
      if (s.driveActive) {
        const { x, z, yaw, speed } = s.drive!.pose();
        const half = drivenSize(s).length / 2;
        const nose = { x: x - Math.sin(yaw) * half, z: z - Math.cos(yaw) * half, yaw, speed };
        tell(exam.update(dt, nose, roadRules(s).now()));
        wake(dt, nose.x, nose.z, speed, yaw);
      }
      if (exam) hud.show(`${exam.lights()}/${LIGHTS} · оцінка ${examMark(exam.mistakes)}`);
    },
  };
}
