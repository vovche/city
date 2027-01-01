// The two bodies of a bout, moment by moment: the recording, what is left of the last move, what the
// blows did, the feet on the floor, the hands on each other. Pure; the renderer draws `bodies`.
import { BONE } from '../../render/avatars/people-bones';
import type { Bout } from '../bout';
import type { FightClips } from '../clips';
import type { Corner, FightEvent } from '../events';
import { ahead, type Fighter } from '../fighter';
import { SHOVE_F } from '../holds';
import { MOVES } from '../moves';
import { strikesOf } from './aiming';
import type { Feet } from './feet';
import { createActor, pose, type Actor } from './posing';
import { JOINTS, near, shift, type Body, type Bones } from './skeleton';
import { aimAt, clinch, holdGuard, leadLimb, LIMBS, stayOutside } from './touch';

const GUARD_RATE = 17;
/** A hand that met a blow goes back to its guard after about this long, 1/s. */
const MET_RATE = 7;
const GRIP_RATE = 15;
/** While the world holds its breath only the springs live on, slowly. */
const FROZEN_SHARE = 0.1;
/** Off the feet: flying, lying, getting up. */
const LOOSE = new Set<Fighter['phase']>(['air', 'down', 'out', 'rise']);
/** How far skin is from a joint when it meets the floor, m. */
const THICK_M = Array.from({ length: JOINTS }, (_, i) =>
  i >= BONE.pelvis && i <= BONE.spine_03 ? 0.1 : i === BONE.head ? 0.08 : 0.04,
);

/** Where a blow of an event touched. */
export interface Mark {
  event: FightEvent;
  at: [number, number, number];
  /** Where it was going, length 1. */
  along: [number, number, number];
}

export interface Bodies {
  readonly bodies: readonly [Body, Body];
  readonly feet: readonly [Feet['feet'], Feet['feet']];
  /** Poses both; `seen` are the fighters between two steps of the bout. */
  frame(
    seen: readonly [Fighter, Fighter],
    bout: Bout,
    events: readonly FightEvent[],
    dt: number,
  ): Mark[];
  onStep(listener: (corner: Corner, speed: number) => void): void;
  reset(): void;
}

export function createBodies(clips: FightClips, bones: readonly [Bones, Bones]): Bodies {
  let stepped: (corner: Corner, speed: number) => void = () => {};
  const actors = bones.map((own, corner) => createActor(own, corner as Corner));

  /** What an event does to the bodies, once they are where it happened. */
  const react = (event: FightEvent, seen: readonly [Fighter, Fighter]): Mark | null => {
    if (event.type !== 'hit' && event.type !== 'guard') {
      if (event.type === 'land') {
        actors[event.who]!.recoil.jolt(event.hard ? 2.2 : 1, 0, 0);
        const { place } = actors[event.who]!.body;
        return { event, at: [place[3]!, 0, place[5]!], along: [0, 1, 0] };
      }
      return null;
    }
    const by = actors[event.by]!;
    const to = actors[event.by ? 0 : 1]!;
    const fighter = seen[event.by];
    const [sin, cos] = ahead(fighter.yaw);
    let along: [number, number, number] = [sin, 0.05, cos];
    if (event.limb.startsWith('calf')) {
      along = [sin * 0.6, 0.8, cos * 0.6];
      for (let k = 0; k < 3; k++) by.contact[k] = to.body.place[BONE.spine_01 * 3 + k]!;
    } else if (fighter.move) {
      const move = MOVES[fighter.move];
      const strikes = clips.clips[move.clip].strikes;
      const { speed } = strikes[Math.max(0, Math.min(strikes.length, fighter.spent) - 1)]!;
      const side = speed[0] * (move.mirrored ? -1 : 1);
      const fast = Math.hypot(side, speed[1], speed[2]) || 1;
      along = [
        (speed[2] * sin + side * cos) / fast,
        speed[1] / fast,
        (speed[2] * cos - side * sin) / fast,
      ];
    }
    const at: [number, number, number] = [by.contact[0]!, by.contact[1]!, by.contact[2]!];
    if (event.type === 'guard') {
      to.met.limb = event.limb;
      to.met.weight = 1;
      to.met.at.set(at);
      to.recoil.blow(to.body, at, along, event.heavy ? 0.55 : 0.3, false);
      return { event, at, along };
    }
    to.hurt =
      event.level === 'low'
        ? 'leg'
        : event.level === 'high'
          ? event.heavy
            ? 'dazed'
            : 'head'
          : 'trunk';
    const strength = (event.heavy ? 1.25 : 0.8) * (event.counter ? 1.2 : 1) * (event.ko ? 1.3 : 1);
    to.recoil.blow(to.body, at, along, strength, event.level === 'low');
    if (event.level === 'mid') {
      // Held by the neck there is nowhere to fold to.
      const room = event.limb.startsWith('calf') ? 0.4 : 1;
      to.recoil.fold(-along[2], along[0], strength * room);
    }
    return { event, at, along };
  };

  const onFloor = (me: Actor, fighter: Fighter): void => {
    if (!LOOSE.has(fighter.phase)) return;
    let low = 0;
    for (let i = 1; i < JOINTS; i++) low = Math.min(low, me.body.place[i * 3 + 1]! - THICK_M[i]!);
    if (low < 0) shift(me.body, 0, -low, 0);
  };

  return {
    bodies: [actors[0]!.body, actors[1]!.body],
    feet: [actors[0]!.feet.feet, actors[1]!.feet.feet],
    onStep(listener) {
      stepped = listener;
    },
    reset() {
      for (const actor of actors) {
        actor.settler.reset();
        actor.recoil.reset();
        actor.feet.reset();
        actor.steady.reset();
        actor.key = '';
        actor.lean = actor.guard = actor.crouch = actor.grip = actor.heldGrip = 0;
        actor.met.weight = 0;
        actor.given.fill(0);
      }
    },
    frame(seen, bout, events, realDt) {
      const dt = realDt * bout.rounds.pace() * (bout.frozenF > 0 ? FROZEN_SHARE : 1);
      actors.forEach((me, i) =>
        pose(clips, me, seen[i]!, actors[i ? 0 : 1]!.body, dt, speed => stepped(me.corner, speed)),
      );
      actors.forEach((me, i) => {
        const fighter = seen[i]!;
        const { phase } = fighter;
        const up = phase === 'guarding' || (phase === 'ready' && fighter.guard) ? 1 : 0;
        me.guard = near(me.guard, up, GUARD_RATE, dt);
        me.met.weight = near(me.met.weight, 0, MET_RATE, dt);
        const threat = strikesOf(clips, seen[i ? 0 : 1]!)[0];
        const low = threat ? (threat.level === 'high' ? 0 : 1) : 0.3;
        me.guardLow = near(me.guardLow, low, 12, dt);
        holdGuard(me.body, fighter.yaw, me.guard, me.guardLow, me.met);
      });
      actors.forEach((me, i) => {
        const other = actors[i ? 0 : 1]!;
        const fighter = seen[i]!;
        const rival = seen[i ? 0 : 1]!;
        const holds =
          (fighter.phase === 'hold' && fighter.frames < SHOVE_F + 7) ||
          (fighter.phase === 'grab' && fighter.frames < 16);
        me.grip = near(me.grip, holds ? 1 : 0, GRIP_RATE, dt);
        other.heldGrip = near(other.heldGrip, rival.phase === 'held' ? 0.9 : 0, 8, dt);
        if (me.grip > 0.01) clinch(me.body, other.body, fighter, me.grip, other.heldGrip);
        const strikes = strikesOf(clips, fighter);
        for (const strike of strikes) {
          if (strike.landed) continue;
          const guarded = other.guard > 0.5 && (strike.level === 'low' ? rival.low : !rival.low);
          const at = LIMBS.indexOf(strike.limb as 'hand_l');
          const stance = rival.phase === 'air' ? 'air' : guarded ? 'guarded' : 'open';
          aimAt(strike, me.body, other.body, stance, me.leads[Math.max(0, at)]!, me.contact);
          break;
        }
        const lean = Math.max(
          ...LIMBS.map((limb, l) =>
            leadLimb(
              limb,
              strikes.find(strike => strike.limb === limb),
              me.leads[l]!,
              me.body,
              fighter,
              dt,
            ),
          ),
        );
        me.lean = near(me.lean, lean, 30, dt);
      });
      const both = seen.every(({ phase }) => !LOOSE.has(phase)) && bout.distance() < 1.9;
      actors.forEach((me, i) =>
        stayOutside(me.body, seen[i]!.yaw, actors[i ? 0 : 1]!.body, both, me.given, dt),
      );
      actors.forEach((me, i) => {
        me.steady.hold(me.body, realDt * bout.rounds.pace());
        onFloor(me, seen[i]!);
      });
      return events.map(event => react(event, seen)).filter(mark => mark !== null);
    },
  };
}
