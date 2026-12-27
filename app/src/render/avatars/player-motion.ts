// How the own body moves: walks, runs and jumps by what the player does, plays the moves it is told
// to, and does not stand like a post while waiting. No Babylon imports.
import { followShare } from '../../game/motion';
import { advanceGait, changeAct, strideM, type CrowdPose, type CrowdRig } from './crowd-pose';
import { swimClip } from '../../drive/swim';
import { hasClip, type ClipName } from './people-clips';
import { createPlayerJump } from './player-jump';

/** What happened since the last frame. */
export interface PlayerStep {
  dt: number;
  /** Way over the ground, m. */
  metres: number;
  airborne: boolean;
  /** Gathers for a jump on the spot. */
  windup?: boolean;
  /** Vertical speed, m/s. */
  vy?: number;
  /** In water too deep to stand in. */
  swim?: boolean;
  /** The player looks out of this body: it does not start to dance by itself. */
  eyes?: boolean;
}

export interface ActOptions {
  /** Times the usual speed. */
  speed?: number;
  /** Goes on until the body moves off, instead of once or for a few seconds. */
  hold?: boolean;
  /** A blow or a stagger: starts and ends fast, and steps do not break it off. */
  firm?: boolean;
}

export interface PlayerMotion {
  step(rig: CrowdRig, pose: CrowdPose, step: PlayerStep): void;
  /** Plays a move now; unknown until moves.bin is there, then it is left out. */
  act(name: ClipName, options?: ActOptions): void;
  /** Ends the move that plays. */
  stop(): void;
  /** The move that plays; null = none. */
  playing(): ClipName | null;
  /** A scene shows exactly this moment of a clip, until null. */
  hold(moment: { clip: ClipName; timeS: number } | null): void;
}

/** Speeds between which walking turns into running, m/s. */
const RUN_FROM = 1.9;
const RUN_FULL = 3.2;
const SPEED_PER_S = 12;
const GAIT_PER_S = 9;
const ACT_PER_S = 3.5;
const FIRM_PER_S = 11;
/** How fast the stroke takes over from walking and from another stroke. */
const SWIM_PER_S = 5;
/** Slower than this counts as standing, m/s. */
const STILL_MPS = 0.25;
/** Legs go no faster than this many times the clip; beyond it the steps get longer instead. */
const FASTEST = 1.5;
/** Somebody who stands does something after this long, s, and again after as long. */
const BORED_S = 11;
const BORED: readonly ClipName[] = [
  'think', 'wave', 'six_seven', 'shrug', 'dance_charleston', 'clap', 'dance_chicken', 'cheer',
]; // prettier-ignore
const LONGEST_ACT_S = 5;

const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function createPlayerMotion(): PlayerMotion {
  let speed = 0;
  let stillS = 0;
  let turn = 0;
  let move: ({ name: ClipName } & ActOptions) | null = null;
  let started = false;
  let moment: { clip: ClipName; timeS: number } | null = null;
  const jump = createPlayerJump();

  const play = (rig: CrowdRig, pose: CrowdPose, dt: number, still: boolean): void => {
    if (move && !hasClip(rig.clips, move.name)) move = null;
    if (move && !started) {
      started = true;
      changeAct(pose, move.name);
    }
    if (!move) {
      pose.actS += dt;
      pose.actWeight = Math.max(0, pose.actWeight - dt * (still ? ACT_PER_S : GAIT_PER_S));
      return;
    }
    const { durationS, loop } = rig.clips.clips[move.name];
    const rate = move.firm ? FIRM_PER_S : ACT_PER_S;
    pose.actS += dt * (move.speed ?? 1);
    const left = (loop ? LONGEST_ACT_S : durationS) - pose.actS;
    if ((!still && !move.firm) || (!move.hold && left < (move.speed ?? 1) / rate)) move = null;
    else pose.actWeight = Math.min(1, pose.actWeight + dt * rate);
  };

  return {
    act(name, options = {}) {
      move = { name, ...options };
      started = false;
      stillS = 0;
    },
    stop() {
      move = null;
    },
    playing: () => move?.name ?? null,
    hold(next) {
      moment = next;
    },
    step(rig, pose, { dt, metres, airborne, windup = false, vy = 0, swim = false, eyes = false }) {
      if (dt <= 0) return;
      pose.timeS += dt;
      pose.pastS += dt;
      pose.pastWeight = Math.max(0, pose.pastWeight - dt * GAIT_PER_S);
      speed += (metres / dt - speed) * followShare(SPEED_PER_S, dt);
      const still = speed < STILL_MPS && !airborne;
      const run = smooth(RUN_FROM, RUN_FULL, speed);
      const walk = smooth(0.1, 0.9, speed) * (1 - run);
      const share = followShare(GAIT_PER_S, dt);
      pose.run += (run - pose.run) * share;
      pose.walk += (walk - pose.walk) * share;
      const natural = strideM(rig, 'run', pose.scale) / rig.clips.clips.run.durationS;
      const legs = speed > natural * FASTEST ? (natural * FASTEST) / speed : 1;
      if (!airborne) advanceGait(rig, pose, metres * legs);

      if (moment && hasClip(rig.clips, moment.clip)) {
        move = null;
        if (pose.act !== moment.clip) changeAct(pose, moment.clip);
        pose.actS = moment.timeS;
        // A clip of a scene carries the body from its own origin: half of one would be elsewhere.
        pose.actWeight = 1;
        pose.pastWeight = 0;
        pose.tuck = pose.arms[0].weight = pose.arms[1].weight = 0;
        return;
      }
      if (swim && hasClip(rig.clips, 'swim')) {
        const stroke = swimClip(speed);
        // No move is played in the water.
        move = null;
        stillS = 0;
        if (pose.act !== stroke) changeAct(pose, stroke);
        pose.actS += dt;
        pose.actWeight = Math.min(1, pose.actWeight + dt * SWIM_PER_S);
        pose.tuck = 0;
        return;
      }
      if (jump.step(rig, pose, { dt, airborne, windup, vy, speed })) {
        stillS = 0;
        move = null;
        return;
      }
      stillS = still && !move && !eyes ? stillS + dt : 0;
      if (stillS > BORED_S) {
        move = { name: BORED[turn++ % BORED.length]! };
        started = false;
        stillS = 0;
      }
      play(rig, pose, dt, still);
    },
  };
}
