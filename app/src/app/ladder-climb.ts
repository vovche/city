// Fire ladders in the running game: the prompt at a ladder, taking hold of it and letting go.
import { boxFromPose } from '../drive/city-collision';
import { footOf, type Ladder } from '../drive/climb';
import { HELI_HALF_LENGTH_M, HELI_HALF_WIDTH_M } from '../drive/helicopter-site';
import { roofHeights } from '../drive/roof-walk';
import type { Session } from './session';

const PROMPT = {
  foot: 'G — лізти по драбині',
  top: 'G — спуститися по драбині',
  on: 'W / S — вгору / вниз · пробіл або G — відпустити',
} as const;

/** The climbing clip goes two rungs up in one loop (Humans, build/ladder.py), m and s. */
const CYCLE_M = 0.64;
const CYCLE_S = 0.9;
/** The moment of the loop for feet `rise` metres over the foot of the ladder. */
export const climbTime = (rise: number): number => {
  const loop = 0.25 + (rise - 0.13) / CYCLE_M;
  return (loop - Math.floor(loop)) * CYCLE_S;
};

export interface LadderClimb {
  /** Once a frame: the body climbs while it is on a ladder. */
  animate(): void;
  /** Once a frame: writes into the hint when a ladder has something to say; null keeps out. */
  frame(hint: HTMLElement | null): void;
  /** The action key: takes hold or lets go; false when no ladder is concerned. */
  toggle(): boolean;
}

export function createLadderClimb(s: Session): LadderClimb {
  const reach = (): { ladder: Ladder; from: 'foot' | 'top' } | null => {
    const { ladders, walker, collision } = s;
    if (!ladders || !walker || !collision || s.site) return null;
    const { x, y, z, grounded } = walker.get();
    if (!grounded) return null;
    const top = walker.aloft() ? ladders.atTop(x, y, z) : null;
    if (top) return { ladder: top, from: 'top' };
    const foot = ladders.atFoot(x, y, z, (fx, fz) => walker.groundAt(fx, fz));
    return foot ? { ladder: foot, from: 'foot' } : null;
  };

  const show = (hint: HTMLElement, text: string): void => {
    hint.textContent = text;
    hint.style.display = '';
    s.touchControls.setCanEnter(true);
  };

  /** Ground at the foot of the ladder that is held: the rungs are counted from it. */
  let base = 0;
  let posed = false;

  return {
    animate() {
      const on = !!s.walker?.climbing() && !!s.current;
      if (on)
        s.playerCamera.body.hold({ clip: 'ladder_climb', timeS: climbTime(s.current!.y - base) });
      else if (posed) s.playerCamera.body.hold(null);
      posed = on;
    },
    frame(hint) {
      if (!hint) return;
      if (s.walker?.climbing()) show(hint, PROMPT.on);
      else {
        const near = reach();
        if (near) show(hint, PROMPT[near.from]);
      }
    },
    toggle() {
      const { walker, helicopter } = s;
      if (!walker || !helicopter) return false;
      if (walker.climbing()) {
        walker.letGo();
        return true;
      }
      const near = reach();
      if (!near) return false;
      const pose = helicopter.pose();
      const parked = boxFromPose(pose.x, pose.z, pose.yaw, HELI_HALF_LENGTH_M, HELI_HALF_WIDTH_M);
      const foot = footOf(near.ladder);
      base = walker.groundAt(foot.x, foot.z);
      walker.climb(near.ladder, near.from, roofHeights(helicopter.world, pose, parked));
      s.snapToWalker();
      s.input.setLook(walker.get().yaw, s.input.getLook().pitch);
      return true;
    },
  };
}
