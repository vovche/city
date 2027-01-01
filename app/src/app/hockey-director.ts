// The strip of a hockey match with its score and clock, and the moments of the match shown again.
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { attackOf, hockeyClock, hockeyTime, RINK, type HockeyInfo } from '../game/hockey';
import { TEAMS } from '../render/hockey/rink-signs';
import type { StadiumBuild } from '../render/stadium-build';
import { createReplayStage, matchBar } from './match-stage';
import type { Session } from './session';

type Cut = HockeyInfo['cuts'][number];

/** The strip belongs on the screen so near the rink, m. */
const WATCH_M = 82;
/** A moment: what comes before it and after, and how slowly the shot itself goes, s. */
const BEFORE_S = 7;
const AFTER_S = { goal: 7.5, chance: 2.6 } as const;
const SLOW = { from: -0.55, to: 0.75, pace: 0.34 } as const;
/** The high camera gives way to the one by the net, then the scorer is shown, s from the shot. */
const CLOSE_S = -2;
const JOY_S = 1.5;
const JOY_M = 5.2;
/** The newest moment offered is at least so old, s. */
const SEEN_S = 2;
const PERIODS = ['I', 'II', 'III'];

/** Before who has scored, on the side of the middle: never behind the boards. */
function inwards({ x, z }: { x: number; z: number }): { x: number; y: number; z: number } {
  const far = Math.hypot(x, z) || 1;
  const k = Math.max(0, 1 - JOY_M / far);
  return { x: x * k, y: 1.7, z: z * k - 1 };
}

export function hockeyDirector(s: Session, build: StadiumBuild, info: HockeyInfo) {
  const { cuts } = info;
  let playing: Cut | null = null;
  let cursor = 0;
  let last = 0;
  let index = 0;
  const bar = matchBar(TEAMS[0].name, TEAMS[1].name);
  bar.strip.style.borderLeftColor = TEAMS[0].color;
  bar.strip.style.borderRightColor = TEAMS[1].color;
  const stage = createReplayStage(s, 'hockey-replay', () => (playing = null));
  function watch(cut: Cut): void {
    if (!stage.open()) return;
    playing = cut;
    cursor = cut.t - BEFORE_S;
    last = performance.now();
    index = cuts.indexOf(cut);
  }
  const menu = bar.button('🏒 Моменти', () => {
    if (playing) stage.close();
    else watch(cuts[index]!);
  });
  menu.title = 'За записом справжнього матчу 15.11.2024; назви команд вигадані';
  const goals = cuts.filter(cut => cut.goal);
  const goal = bar.button('Гол', () => {
    const t = hockeyTime(Date.now(), info).t;
    watch(goals.findLast(cut => cut.t < t) ?? goals[0]!);
  });
  const step = bar.button('Наступний →', () => watch(cuts[(index + 1) % cuts.length]!));
  let auto = new URLSearchParams(location.search).get('hockey') === 'goal';
  const focus = new Vector3();
  const eye = new Vector3();
  let shot = '';

  return {
    /** The second to show; `cut` while a moment is shown again. */
    time(now: number, distance: number): { t: number; over: boolean; cut: boolean } {
      const live = hockeyTime(now, info);
      if (auto) {
        auto = false;
        watch(goals[0]!);
      }
      const next = cuts.findLast(cut => cut.t < live.t - SEEN_S) ?? cuts[0]!;
      if (!playing) index = cuts.indexOf(next);
      else {
        const tick = performance.now();
        const from = cursor - playing.t;
        const pace = from > SLOW.from && from < SLOW.to ? SLOW.pace : 1;
        cursor += Math.min(0.25, (tick - last) / 1000) * pace;
        last = tick;
        if (cursor > playing.t + AFTER_S[playing.goal ? 'goal' : 'chance']) stage.close();
      }
      s.watchingFootball = stage.watching(distance, WATCH_M);
      const hidden = !s.watchingFootball || (!playing && s.keyboardOwned());
      bar.hide(hidden);
      const t = playing ? cursor : live.t;
      const over = live.over && !playing;
      if (!hidden) {
        const { score, period, text, kind } = hockeyClock(info, t);
        const clock = `${PERIODS[period - 1]} • ${text}`;
        const pause = { break: 'Перерва', end: 'Матч завершено', start: 'Розминка' }[
          kind as string
        ];
        bar.show(score.join(' : '), playing ? `Повтор ${clock}` : (pause ?? clock), !!playing);
      }
      step.style.display = playing ? '' : 'none';
      goal.style.display = playing ? 'none' : '';
      const was = hockeyClock(info, next.t);
      const title = playing ? '■ До матчу' : `🏒 Повтор ${PERIODS[was.period - 1]} • ${was.text}`;
      if (menu.textContent !== title) menu.textContent = title;
      return { t, over, cut: !!playing };
    },
    /** Points the camera of a replay at the puck, or at who has just scored; metres of the rink. */
    aim(puck: { x: number; y: number; z: number }, who: { x: number; z: number }, dt: number) {
      const camera = stage.camera();
      if (!camera || !playing) return;
      const since = cursor - playing.t;
      // Of a save the goalkeeper is remembered: the shot came at the own end.
      const { team, goalie } = info.people[playing.row]!;
      const end = attackOf(goalie ? 1 - team : team, hockeyClock(info, playing.t).period);
      const near = Math.abs(puck.x) > RINK.blueX ? Math.sign(puck.x) : end;
      const shown = since < CLOSE_S ? 'high' : since < JOY_S || !playing.goal ? 'net' : 'joy';
      const at = shown === 'joy' ? { x: who.x, y: 1.1, z: who.z } : puck;
      const from =
        shown === 'high'
          ? { x: puck.x * 0.72, y: 7.5, z: -RINK.halfZ - 5 }
          : shown === 'net'
            ? { x: near * (RINK.goalX - 7.5), y: 2.1, z: -5.6 }
            : inwards(who);
      const target = build.point(at.x, at.z);
      const stand = build.point(from.x, from.z);
      const ground = build.mesh.position.y + 0.2;
      const jump = shot !== shown + playing.t;
      shot = shown + playing.t;
      // The camera follows with a little weight; a cut to another one is at once.
      const k = jump ? 1 : 1 - Math.exp(-dt / (shown === 'joy' ? 0.35 : 0.16));
      const lift = ground + (shown === 'joy' ? at.y : 0.4 + at.y * 0.6);
      focus.addInPlaceFromFloats(
        (target.x - focus.x) * k,
        (lift - focus.y) * k,
        (target.z - focus.z) * k,
      );
      eye.addInPlaceFromFloats(
        (stand.x - eye.x) * k,
        (ground + from.y - eye.y) * k,
        (stand.z - eye.z) * k,
      );
      camera.position.copyFrom(eye);
      camera.fov = { high: 0.62, net: 0.72, joy: 0.78 }[shown];
      camera.setTarget(focus);
    },
    dispose(): void {
      stage.close();
      s.watchingFootball = false;
      bar.dispose();
    },
  };
}
