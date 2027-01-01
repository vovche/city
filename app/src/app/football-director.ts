import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import {
  highlights,
  matchTime,
  minute,
  SECOND,
  type MatchInfo,
  type Attempt,
} from '../game/football';
import type { StadiumBuild } from '../render/stadium-build';
import { createReplayStage, matchBar } from './match-stage';
import type { Session } from './session';

export function director(s: Session, build: StadiumBuild, info: MatchInfo) {
  const cuts = highlights(info.shots);
  const goal = cuts.find(c => c.goal)!;
  let playing: Attempt | null = null;
  let cursor = 0,
    last = 0,
    index = 0;
  const bar = matchBar('Брісбен Рор', 'Перт Глорі');
  const stage = createReplayStage(s, 'football-replay', () => (playing = null));
  function watch(cut: Attempt) {
    if (!stage.open()) return;
    playing = cut;
    cursor = cut.frame - 72;
    last = performance.now();
    index = cuts.indexOf(cut);
  }
  const menu = bar.button('⚽ Моменти', () => {
    if (playing) stage.close();
    else watch(cuts[index]!);
  });
  menu.title = 'Брісбен Рор — Перт Глорі • 21.12.2024 • Кейо Стедіум, Мортон-Бей, Австралія';
  const finish = bar.button('Гол', () => watch(goal));
  const step = bar.button('Наступний →', () => watch(cuts[(index + 1) % cuts.length]!));
  const preview = new URLSearchParams(location.search).get('football');
  let auto = preview === 'goal';
  const focus = new Vector3();
  return {
    time(now: number, distance: number, practice: boolean) {
      const live = matchTime(now);
      if (auto) {
        auto = false;
        watch(goal);
      }
      const next = cuts.findLast(c => c.frame < live.frame - 12) ?? cuts[0]!;
      if (!playing) index = cuts.indexOf(next);
      if (playing) {
        const tick = performance.now();
        cursor +=
          Math.min(0.25, (tick - last) / 1000) * (Math.abs(cursor - playing.frame) < 14 ? 4.2 : 10);
        last = tick;
        if (cursor > playing.frame + 36) stage.close();
      }
      s.watchingFootball = stage.watching(distance, practice ? 0 : 82);
      const hidden = !s.watchingFootball || (!playing && s.keyboardOwned());
      bar.hide(hidden);
      if (!hidden) {
        const frame = playing ? cursor : live.frame;
        const label = playing
          ? `Повтор ${minute(frame)}`
          : live.breakLabel || `${frame >= SECOND ? 'II' : 'I'} • ${minute(frame)}`;
        bar.show(frame >= goal.frame + 6 ? '0 : 1' : '0 : 0', label, !!playing);
      }
      step.style.display = playing ? '' : 'none';
      finish.style.display = playing ? 'none' : '';
      const title = playing ? '■ До матчу' : `⚽ Повтор ${minute(next.frame)}`;
      if (menu.textContent !== title) menu.textContent = title;
      return playing ? { frame: cursor, breakLabel: '', cut: true } : { ...live, cut: false };
    },
    aim(along: number, across: number, y: number) {
      const camera = stage.camera();
      if (!camera || !playing) return;
      const x = along + build.half,
        target = build.point(x, across),
        side = x > 0 ? 1 : -1;
      const delta = cursor - playing.frame;
      const high = delta < -27,
        reverse = delta > 5;
      const eye = high
        ? build.point(x * 0.65, -build.wide - 2)
        : reverse
          ? build.point(side * (build.half + 3), side * 6)
          : build.point(x - side * 8, across + 11);
      camera.position.set(eye.x, build.mesh.position.y + (high ? 15 : reverse ? 3.4 : 2.3), eye.z);
      camera.fov = high ? 0.72 : reverse ? 0.91 : 0.54;
      focus.set(target.x, y + 0.52, target.z);
      camera.setTarget(focus);
    },
    dispose() {
      stage.close();
      s.watchingFootball = false;
      bar.dispose();
    },
  };
}
