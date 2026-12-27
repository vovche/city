import type { Phase } from '../inspection/encounter';
import { range, type Point } from '../inspection/roadside';
import type { Officer } from '../render/pedestrian-officers';
const APPROACH_MPS = 1.65;
const STEP_M = 0.46;
export function guide(
  officer: Officer,
  toward: Point,
  player: Point,
  phase: Phase,
  time: number,
  dt: number,
) {
  if (range(officer, toward) > STEP_M && phase !== 'card' && phase !== 'checking') {
    officer.act(null, 0);
    officer.walkTo(toward.x, toward.z, APPROACH_MPS, dt);
    return;
  }
  officer.stand(player.x, player.z, dt);
  const clip =
    phase === 'card'
      ? 'talk'
      : phase === 'checking'
        ? 'think'
        : phase === 'cleared'
          ? 'nod_yes'
          : phase === 'enlisted'
            ? 'point'
            : phase === 'waiting' && time % 5 < 1.6
              ? 'wave'
              : null;
  officer.act(clip, time % (phase === 'waiting' ? 5 : 1.75));
}
