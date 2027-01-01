import { createStadiumReplay } from './stadium-replay';
// «У дев’ятку» in the running game: a ball lies on the pitch of «Нафтовик»; five kicks from five
// places at one goal, no keeper. The rules are in game/five-shots.ts, the flight in game/goal-shot.ts.
import {
  ATTEMPTS,
  ballOf,
  resultOf,
  RIGHT_POWER,
  speedAt,
  type Target,
  wayOf,
} from '../game/five-shots';
import {
  BALL_M,
  createShot,
  findGoal,
  mouthOf,
  toWorld,
  type Goal,
  type Shot,
  type Spot,
} from '../game/goal-shot';
import { createShotsRecord } from '../game/shots-record';
import { seasonNow } from '../season/state';
import { lockPointer } from '../input/pointer-lock';
import { createStadiumBall, type StadiumBall } from '../render/stadium-ball';
import { pushEscapeLayer } from '../ui/escape';
import { aimHint, createKicksHud } from '../ui/kicks-hud';
import { createKicksPanel } from '../ui/kicks-panel';
import type { Session } from './session';
import { createKickAim } from './stadium-aim';
import { playBoot, playEnding, playWood } from './stadium-sounds';
import { createStance } from './stadium-stance';

/** The north goal of the stadium (OSM way 849937344), where its collider stands in drive.json. */
export const GOAL_AT = { x: 189.4, z: 1486.2 };
/** The ball is on the pitch while the player is this near, m, and may be kicked from here, m. */
const SEEN_M = 160;
const REACH_M = 2.6;
/** Keep the spare practice ball out of the match until the walker approaches it. */
const PRACTICE_M = 7;
const LEVEL_M = 1.5;
/** The run to the ball, s. */
const RUN_S = 0.36;
/** The clip of the kick is a high one: its foot passes the ball soon after it starts, on its way
 *  up. Both moments are counted from the start of the run, s. */
const KICK = { clip: 'kick', speed: 1.2, startS: 0.32 } as const;
const HIT_S = 0.41;
/** The result is read before the next ball, s. */
const REST_S = 1.9;
/** Somebody moved the player away: the map, a wave of the hand of the game, m. */
const MOVED_M = 1.5;
export interface StadiumKicks {
  /** Once a frame of the game being played. */
  update(): void;
  /** True when the ball owns the action button. */
  prompt(hint: HTMLElement): boolean;
  /** The action key: opens the invitation; false when no ball is near. */
  toggle(): boolean;
  /** For the city map; null where there is no goal. */
  pin(): { x: number; z: number } | null;
  /** The round as it is, for the tests; null outside. */
  state(): { ball: number; points: readonly number[]; aim: Spot; ending: string | null } | null;
  /** The scenario is switched off: the round ends without a result. */
  cancel(): void;
}

export function createStadiumKicks(s: Session, storage: Storage | null): StadiumKicks {
  let goal: Goal | null | undefined;
  let scene: StadiumBall | null = null;
  let round: {
    stage: NonNullable<Session['stage']>;
    points: number[];
    phase: 'aim' | 'run' | 'fly';
    timeS: number;
    aim: Spot;
    power: number;
    shot: Shot | null;
    knocks: number;
    judged: boolean;
    at: { x: number; z: number };
    leaveEscape: () => void;
  } | null = null;
  const replay = createStadiumReplay(s);
  const { view, stand } = createStance(s);
  const { best, keep } = createShotsRecord(storage);

  const findIt = (): Goal | null => {
    if (goal === undefined && s.surface) goal = findGoal(s.surface.buildings, GOAL_AT.x, GOAL_AT.z);
    return goal ?? null;
  };
  const grassAt = (g: Goal, along: number, across: number): number => {
    const { x, z } = toWorld(g, { along, across, up: 0 });
    return s.walker!.groundAt(x, z) - g.y;
  };
  const attempt = () => ATTEMPTS[Math.min(round?.points.length ?? 0, ATTEMPTS.length - 1)]!;
  const lying = (g: Goal): Spot => {
    const { ahead, across } = attempt();
    return ballOf(attempt(), grassAt(g, -ahead, across));
  };
  /** Why there can be no round now. */
  const obstacle = (): string | null => {
    if (s.law?.stars()) return 'Спершу розберись із патрулем.';
    if (s.orders?.target()) return 'Спершу заверши замовлення.';
    return null;
  };
  const near = (): boolean => {
    const g = scene && findIt();
    const at = s.walkerOnRoad();
    if (!g || !at || !at.grounded || round || s.stage || s.walker!.riding()) return false;
    const ball = toWorld(g, lying(g));
    return Math.hypot(at.x - ball.x, at.z - ball.z) < REACH_M && Math.abs(at.y - ball.y) < LEVEL_M;
  };

  const task = (): void =>
    hud.show({ points: round!.points, of: ATTEMPTS.length, text: attempt().task });
  const place = (g: Goal): void => {
    const { top } = mouthOf(g.width);
    Object.assign(round!, { phase: 'aim', timeS: 0, shot: null, knocks: 0, judged: false });
    round!.aim = { along: 0, across: 0, up: top / 2 };
    hands.drop();
    const from = lying(g);
    scene!.targets(attempt().targets(g.width));
    scene!.ball(from, from.up - BALL_M);
    // The mouse and the finger turn the aim, never the look of the walker.
    s.input.setLook(0, 0);
    round!.at = stand(g, from, round!.aim, 0);
    view(g, from, round!.aim);
    task();
  };

  const release = (): void => {
    if (!round) return;
    const { stage, leaveEscape } = round;
    round = null;
    hands.drop();
    leaveEscape();
    if (s.stage === stage) s.stage = null;
    s.playerCamera.setScene(null);
    s.playerCamera.body.stop();
    if (s.current) s.input.setLook(s.current.yaw, 0);
    s.input.releaseTouch();
    scene?.targets([]);
    scene?.aim(null);
    hud.power(null);
    hud.show(null);
  };
  const start = (): void => {
    const g = findIt();
    if (!g || !near() || obstacle() || !s.scenarios.stadiumKicks) return;
    s.emotes?.stop();
    s.playerCamera.body.preload();
    const stage = { step, skip: release };
    round = {
      ...{ stage, points: [], phase: 'aim', timeS: 0, power: 0, shot: null, knocks: 0 },
      ...{ judged: false, aim: { along: 0, across: 0, up: 0 }, at: { x: 0, z: 0 } },
      leaveEscape: pushEscapeLayer(release),
    };
    s.stage = stage;
    place(g);
    if (!s.touchControls.visible) lockPointer(s.canvas);
  };
  const finish = (): void => {
    const points = round!.points.reduce((sum, n) => sum + n, 0);
    const record = keep(points);
    release();
    panel.result(points, Math.max(points, best() ?? 0), record && points > 0);
  };

  const hands = createKickAim(s, {
    playing: () => round !== null,
    ready: () => round?.phase === 'aim',
    onKick(power) {
      Object.assign(round!, { phase: 'run', timeS: 0, power });
      hud.power(power);
    },
  });
  const hud = createKicksHud({ onHold: hands.hold, onLeave: release });
  const panel = createKicksPanel({
    touch: () => s.touchControls.visible,
    onStart: start,
    onOpen: () => s.setKeyboardOwner('kicks', true),
    onClose: () => s.setKeyboardOwner('kicks', false),
  });

  const fly = (g: Goal, dt: number, targets: readonly Target[]): void => {
    const { shot, points } = round!;
    shot!.update(dt);
    scene!.ball(shot!.at, grassAt(g, shot!.at.along, shot!.at.across));
    if (shot!.knocks > round!.knocks) playWood(s.audio);
    round!.knocks = shot!.knocks;
    if (round!.judged) {
      if ((round!.timeS += dt) < REST_S) return;
      if (points.length === ATTEMPTS.length) finish();
      else place(g);
      return;
    }
    if (!shot!.ending) return;
    const result = resultOf(shot!.ending, shot!, targets);
    points.push(result.points);
    Object.assign(round!, { judged: true, timeS: 0 });
    hud.show({ points, of: ATTEMPTS.length, text: result.text, good: result.points > 0 });
    playEnding(s.audio, result.points);
    if (result.points > 1) s.playerCamera.body.act('cheer');
  };

  function step(dt: number): void {
    const g = findIt();
    if (!round || !g || !scene) return;
    // A window or another place of the city: the round does not go on without the player.
    const now = s.walker?.get();
    const { x, z } = round.at;
    if (!now || !s.onFoot() || Math.hypot(now.x - x, now.z - z) > MOVED_M) return release();
    if (s.impacts.kind() || s.law?.detained() || s.law?.stars()) return release();
    const targets = attempt().targets(g.width);
    if (round.phase === 'fly') return fly(g, dt, targets);
    const from = lying(g);
    if (round.phase === 'aim') {
      if (s.keyboardOwned()) {
        hands.drop();
        hud.releaseHold();
      } else hands.steer(round.aim, g.width, dt);
      const power = hands.power();
      hud.power(power);
      hud.hint(aimHint(s.touchControls.visible, power !== null));
      scene.aim(round.aim, wayOf(from, round.aim, power ?? RIGHT_POWER));
      round.at = stand(g, from, round.aim, 0);
      view(g, from, round.aim);
      return;
    }
    // The run: the body gets to the ball and its foot meets it at one moment, whatever the frames.
    const before = round.timeS;
    round.timeS += dt;
    if (before < KICK.startS && round.timeS >= KICK.startS)
      s.playerCamera.body.act(KICK.clip, { firm: true, speed: KICK.speed });
    const share = Math.min(1, round.timeS / RUN_S);
    round.at = stand(g, from, round.aim, share * share * (3 - 2 * share));
    view(g, from, round.aim);
    scene.aim(null);
    if (round.timeS < HIT_S) return;
    const late = round.timeS - HIT_S;
    const speed = speedAt(from, round.aim, round.power);
    round.shot = createShot(g.width, from, speed, (a, c) => grassAt(g, a, c));
    round.phase = 'fly';
    hud.hint('');
    playBoot(s.audio);
    fly(g, late, targets);
  }

  const drop = (): void => {
    scene?.dispose();
    scene = null;
  };
  s.onDispose(() => {
    release();
    hands.dispose();
    panel.dispose();
    hud.dispose();
    drop();
  });

  return {
    update() {
      const at = s.current;
      const wanted =
        s.scenarios.stadiumKicks &&
        // By winter the ice rink lies where the ball would.
        !seasonNow.winter &&
        s.walk &&
        !s.site &&
        !!at &&
        !!s.walker &&
        Math.hypot(at.x - GOAL_AT.x, at.z - GOAL_AT.z) < SEEN_M;
      replay(findIt(), !!round || panel.isOpen);
      const g = wanted ? findIt() : null;
      if (!g || !at) {
        if (round) release();
        if (panel.isOpen) panel.close();
        return drop();
      }
      if (round) return;
      const from = lying(g);
      const spare = toWorld(g, from);
      if (Math.hypot(at.x - spare.x, at.z - spare.z) > PRACTICE_M) return drop();
      scene ??= createStadiumBall(s.scene, g);
      scene.ball(from, from.up - BALL_M);
    },
    prompt(hint) {
      if (!near()) return false;
      const text = 'G — п’ять ударів по воротах';
      if (hint.textContent !== text) hint.textContent = text;
      if (hint.style.display !== '') hint.style.display = '';
      s.touchControls.setCanEnter(true, 'ball');
      return true;
    },
    toggle() {
      if (!near() || s.keyboardOwned()) return false;
      panel.menu(best(), obstacle());
      return true;
    },
    pin() {
      const g = s.scenarios.stadiumKicks && !seasonNow.winter ? findIt() : null;
      return g && toWorld(g, { along: -ATTEMPTS[0]!.ahead, across: 0, up: 0 });
    },
    state: () =>
      round && {
        ball: round.points.length,
        points: [...round.points],
        aim: { ...round.aim },
        ending: round.shot?.ending ?? null,
      },
    cancel() {
      release();
      panel.close();
    },
  };
}
