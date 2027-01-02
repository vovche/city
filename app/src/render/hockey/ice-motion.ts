// One person on the ice: takes where the recording has them and turns it into a pose, by what they
// do there — skate, carry, pass and shoot, keep the goal, judge, or sit on the bench. Pure.
import type { HockeyAction, HockeyPerson, IceMove } from '../../game/hockey';
import type { IcePose } from './ice-pose';
import { createKeeper, poseKeeper } from './keeper-pose';
import { createStick, poseStick, SWING_OF, swingSpan, type Play } from './stick-play';
import { createStrider, poseStride, skate, toward } from './stride';

export type Contact = NonNullable<Play['contact']>;

export interface IceScene {
  /** Seconds of the recording. */
  t: number;
  dt: number;
  playing: boolean;
  puck: { x: number; z: number; seen: boolean };
  /** Who leads the puck, or −1. */
  owner: number;
}

/** Actions of every person, in the order of time. */
export function actionsByRow(actions: readonly HockeyAction[], people: number): HockeyAction[][] {
  const out: HockeyAction[][] = Array.from({ length: people }, () => []);
  for (const action of actions) out[action[1]]!.push(action);
  return out;
}

const SAVES = new Set(['save', 'beaten', 'watch']);
/** The puck is reached for from so far, m. */
const REACH_M = 2.4;
const FREE_MPS = 4.6;
const LOOK_MAX = 1.15;

/** The action under way: the nearest one whose swing covers the moment. */
function current(actions: readonly HockeyAction[], t: number): HockeyAction | null {
  let best: HockeyAction | null = null;
  let near = Infinity;
  for (const action of actions) {
    if (action[0] > t + 3) break;
    const since = t - action[0];
    const swing = SWING_OF[action[2]];
    const [from, to] = swing ? swingSpan(swing) : SAVES.has(action[2]) ? [-0.4, 2.5] : [0, 0];
    // A touch of the puck is never cut short by the next one's preparation.
    const distance = since < 0 ? -since : since * 1.6;
    if (since < from || since > to || distance >= near) continue;
    best = action;
    near = distance;
  }
  return best;
}

export function createIceMotion(
  { left, goalie, team }: HockeyPerson,
  actions: readonly HockeyAction[],
  /** Where the puck is met and where it goes, from where the person is at that moment. */
  meet: (t: number) => Contact,
) {
  const strider = createStrider((actions.length * 0.37) % 1);
  const stick = createStick();
  const keeper = createKeeper();
  const hand = left ? 1 : -1;
  let look = 0;
  let met: { of: HockeyAction; at: Contact } | null = null;

  return {
    strider,
    pose(move: IceMove, row: number, scene: IceScene, pose: IcePose): void {
      const { t, dt, puck, playing } = scene;
      const [sin, cos] = [Math.sin(move.yaw), Math.cos(move.yaw)];
      const aside = (x: number, z: number): number => x * cos - z * sin;
      const ahead = (x: number, z: number): number => x * sin + z * cos;
      const body = (x: number, z: number): { x: number; z: number } => ({
        x: aside(x - move.x, z - move.z),
        z: ahead(x - move.x, z - move.z),
      });
      const going = {
        vx: aside(move.vx, move.vz),
        vz: ahead(move.vx, move.vz),
        ax: aside(move.ax, move.az),
        az: ahead(move.ax, move.az),
      };
      const at = body(puck.x, puck.z);
      const far = Math.hypot(at.x, at.z);
      const action = current(actions, t);
      const turn = puck.seen ? Math.atan2(at.x, at.z) : 0;
      const seen = Math.abs(turn) > 2.5 ? 0 : Math.max(-LOOK_MAX, Math.min(LOOK_MAX, turn));
      look += (seen - look) * toward(dt, 0.18);

      if (goalie) {
        const kind = action && SAVES.has(action[2]) ? action : null;
        const spot = kind && body(kind[3], -kind[4]);
        poseKeeper(
          keeper,
          {
            ...{ mitt: hand, playing, vx: going.vx, vz: going.vz },
            save: kind && { since: t - kind[0], x: spot!.x, y: kind[5] ?? 0.2 },
            beaten: kind?.[2] === 'beaten',
          },
          pose,
          dt,
        );
        pose.headLean = [look * 0.8, 0.12 + 0.1 * keeper.ready, 0];
        strider.snow = 0;
        return;
      }
      skate(strider, going, dt);
      poseStride(strider, pose);
      pose.headLean = [look, 0.1 + (far < 2 ? 0.3 : 0.08) * (puck.seen ? 1 : 0), 0];
      if (team === 2) return judge(pose, strider.phase, strider.speed);

      const swing = action ? (SWING_OF[action[2]] ?? null) : null;
      const since = action ? t - action[0] : 0;
      const owns = scene.owner === row;
      const close = puck.seen && far < REACH_M && at.z > -0.4;
      const play: Play = {
        ...{ hand, swing, since, contact: null },
        reach: owns
          ? { ...at, weight: 1 }
          : close && playing
            ? { ...at, weight: 1 - far / REACH_M / 1.3 }
            : null,
        free: !owns && !swing && strider.speed > FREE_MPS && strider.back < 0.5 && far > 3,
        beat: strider.phase,
      };
      if (action && swing && swing !== 'cheer' && Math.abs(since) < 1) {
        if (met?.of !== action) met = { of: action, at: meet(action[0]) };
        play.contact = swing === 'faceoff' ? { ...met.at, way: 0 } : met.at;
      }
      if (swing === 'faceoff') crouch(pose, since);
      if (swing === 'slap' || swing === 'shot') load(pose, hand, since);
      poseStick(stick, play, pose, toward(dt, owns ? 0.045 : 0.13));
    },
  };
}
export type IceMotion = ReturnType<typeof createIceMotion>;

const bump = (t: number, from: number, to: number, soft: number): number => {
  const rise = Math.min(1, Math.max(0, (t - from) / soft));
  const fall = Math.min(1, Math.max(0, (to - t) / soft));
  const k = Math.min(rise, fall);
  return k * k * (3 - 2 * k);
};

/** Low over the dot, the skates wide. */
function crouch(pose: IcePose, since: number): void {
  const k = bump(since, -2.5, 0.5, 0.6);
  pose.skates.forEach((skate, i) => {
    skate.at[0] += ((i ? -0.36 : 0.36) - skate.at[0]) * k;
    skate.at[2] += (-0.1 - skate.at[2]) * k;
  });
  pose.hips[1] -= 0.17 * k;
  pose.hips[2] -= 0.14 * k;
  pose.chestLean[1] += 0.28 * k;
  pose.headLean[1] += 0.1 * k;
}

/** The weight goes back with the stick and forwards with the shot. */
function load(pose: IcePose, hand: number, since: number): void {
  const back = bump(since, -0.8, 0, 0.35);
  const on = bump(since, -0.05, 0.6, 0.18);
  pose.chestLean[0] += hand * (0.55 * back - 0.5 * on);
  pose.hips[2] += 0.1 * on - 0.06 * back;
  pose.chestLean[1] += 0.12 * on;
}

/** An official has no stick: the hands rest on the hips or swing with the strides. */
function judge(pose: IcePose, phase: number, speed: number): void {
  const swing = Math.min(1, speed / 3);
  pose.hands.forEach((hand, i) => {
    const side = i ? -1 : 1;
    const beat = Math.sin(2 * Math.PI * (phase + (i ? 0.5 : 0) + 0.1)) * swing;
    hand.at[0] = pose.hips[0] + side * (0.3 + 0.1 * swing);
    hand.at[1] = pose.hips[1] + 0.06 + 0.06 * beat;
    hand.at[2] = pose.hips[2] + 0.1 - 0.28 * beat + 0.1 * swing;
    hand.grip = [0, 0, 0];
    hand.elbow = [side * 0.7, -0.35, -1];
  });
  pose.chestLean[1] *= 0.75;
  pose.stick.up = [0, 1, 0];
}
