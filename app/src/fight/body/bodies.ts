// The two bodies of a bout, moment by moment: the recording, what is left of the last move, what the
// blows did, the feet on the floor, the hands on each other. Pure; the renderer draws `bodies`.
import { mulQuat, rotate, setAxisAngle } from '../../render/avatars/crowd-math';
import { BONE, BONE_PARENT } from '../../render/avatars/people-bones';
import type { Bout } from '../bout';
import { createFrame, sampleClip, stands, type FightClips, type Limb } from '../clips';
import type { Corner, FightEvent } from '../events';
import { ahead, type Fighter } from '../fighter';
import { SHOVE_F } from '../holds';
import { MOVES } from '../moves';
import { LYING_M } from '../strikes';
import { partOf, type Hurt } from './acting';
import { createFeet, type Feet } from './feet';
import { createRecoil } from './recoil';
import { createSettler } from './settle';
import {
  bend,
  carried,
  createBody,
  ease,
  JOINTS,
  near,
  shift,
  type Body,
  type Bones,
} from './skeleton';
import {
  aimAt,
  clinch,
  createLead,
  GIVES,
  holdGuard,
  leadLimb,
  LIMBS,
  stayOutside,
  strikesOf,
} from './touch';
import { headOf, createBall } from './volumes';

/** How low a crouch goes, m, and how the back bends for it, rad. */
const CROUCH = { dipM: 0.42, bend: 0.3, rate: 15 };
const GUARD_RATE = 17;
/** A hand that met a blow goes back to its guard after about this long, 1/s. */
const MET_RATE = 7;
const GRIP_RATE = 15;
/** Share of the turn to the other one's face that the head makes, and the most it turns, rad. */
const LOOKS: Partial<Record<Fighter['phase'], number>> = {
  ready: 0.85,
  guarding: 0.7,
  attack: 0.5,
  grab: 0.7,
  reel: 0.25,
  hold: 0.5,
  salute: 0.4,
};
const MOST_LOOK = 0.9;
/** In the air: how far back the body lies, rad; the arms fly up; a spin goes once round in so long. */
const FLIGHT = { lie: 1.35, arch: 0.2, arms: 1.4, out: 0.5, knees: 0.75, rate: 4.6, spinS: 0.62 };
/** While the world holds its breath only the springs live on, slowly. */
const FROZEN_SHARE = 0.1;
/** Breath: rad of the chest, fresh and spent, and its rate, rad/s. */
const BREATH = { fresh: 0.012, spent: 0.05, rate: 2.6, spentRate: 5.4 };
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

const v = new Float64Array(3);

export function createBodies(clips: FightClips, bones: readonly [Bones, Bones]): Bodies {
  let stepped: (corner: Corner, speed: number) => void = () => {};
  const actors = bones.map((own, corner) => ({
    corner: corner as Corner,
    body: createBody(own),
    frame: createFrame(),
    settler: createSettler(),
    recoil: createRecoil(),
    feet: createFeet(),
    key: '',
    hurt: 'head' as Hurt,
    clockS: corner * 0.55,
    breath: corner * 2,
    look: 0,
    crouch: 0,
    flight: 0,
    guard: 0,
    guardLow: 0.3,
    grip: 0,
    heldGrip: 0,
    met: { limb: 'hand_r' as Limb, weight: 0, at: new Float64Array(3) },
    contact: new Float64Array(3),
    leads: LIMBS.map(createLead),
    given: new Float64Array(GIVES),
    lean: 0,
    x: 0,
    z: 0,
  }));
  type Actor = (typeof actors)[number];

  const pose = (me: Actor, fighter: Fighter, other: Body, dt: number): void => {
    const { body, frame, recoil } = me;
    const { place, turn } = body;
    const { local, hipM } = body.bones;
    me.clockS += dt;
    const part = partOf(fighter, me.hurt, me.clockS);
    const key = `${part.clip}|${part.mirrored}|${fighter.acts}`;
    if (key !== me.key) me.settler.change(part.settleS);
    me.key = key;
    sampleClip(clips, part.clip, part.timeS, part.mirrored, frame);
    const flies = fighter.phase === 'air';
    // The hips fly as the bout says, whatever the recording does with them.
    me.flight = flies ? near(me.flight, 1, FLIGHT.rate, dt) : 0;
    if (flies) {
      frame.pelvis[1] = (LYING_M + fighter.y - local[4]!) / hipM;
      fly(me, fighter);
    }
    me.settler.settle(frame, dt);
    recoil.step(dt);

    me.crouch = near(me.crouch, fighter.low ? 1 : 0, CROUCH.rate, dt);
    me.look = near(me.look, LOOKS[fighter.phase] ?? 0, 9, dt);
    const tired = 1 - fighter.health / 160;
    me.breath += dt * (BREATH.rate + (BREATH.spentRate - BREATH.rate) * tired);
    const breath = (BREATH.fresh + (BREATH.spent - BREATH.fresh) * tired) * Math.sin(me.breath);
    const [sin, cos] = ahead(fighter.yaw);
    // Axis across the body: a turn about it bows forward.
    const bow = me.crouch * CROUCH.bend;

    place[0] = fighter.x;
    place[1] = 0;
    place[2] = fighter.z;
    setAxisAngle(0, 1, 0, fighter.yaw, turn, 0);
    headOf(other, head);
    for (let i = 1; i < JOINTS; i++) {
      const parent = BONE_PARENT[i]! * 4;
      if (i === BONE.pelvis) {
        rotate(
          turn,
          0,
          local[3]! + frame.pelvis[0]! * hipM,
          local[4]! + frame.pelvis[1]! * hipM,
          local[5]! + frame.pelvis[2]! * hipM,
          v,
          0,
        );
        for (let k = 0; k < 3; k++) place[3 + k] = place[k]! + v[k]!;
      } else carried(body, i);
      mulQuat(turn, parent, frame.turns, (i - 1) * 4, turn, i * 4);
      if (i === BONE.spine_01) bend(turn, i, cos * bow * 0.5, 0, -sin * bow * 0.5);
      else if (i === BONE.spine_02)
        bend(turn, i, cos * (bow * 0.5 + breath), 0, -sin * (bow * 0.5 + breath));
      else if (i === BONE.neck_01) turnHead(me, i, 0.45);
      else if (i === BONE.head) turnHead(me, i, 1);
      recoil.apply(turn, i);
    }

    const clip = clips.clips[part.clip];
    const vx = dt > 0 ? (fighter.x - me.x) / dt : 0;
    const vz = dt > 0 ? (fighter.z - me.z) / dt : 0;
    me.x = fighter.x;
    me.z = fighter.z;
    const { phase } = fighter;
    me.feet.step(
      body,
      {
        stands: [
          stands(clip, 'l', part.timeS, part.mirrored),
          stands(clip, 'r', part.timeS, part.mirrored),
        ],
        rooted: phase !== 'air' && phase !== 'down' && phase !== 'out',
        vx: Math.abs(vx) < 9 ? vx : 0,
        vz: Math.abs(vz) < 9 ? vz : 0,
        leanX: sin * me.lean + recoil.hips[0]!,
        leanZ: cos * me.lean + recoil.hips[2]!,
        dip: me.crouch * CROUCH.dipM - recoil.hips[1]!,
      },
      dt,
      speed => stepped(me.corner, speed),
    );
  };

  /** Lays the whole body back in the air, or spins it round its own length. */
  const fly = ({ frame: { turns }, flight }: Actor, { prone, frames }: Fighter): void => {
    const own = (bone: number): number => bone - 1;
    if (prone) {
      const round = (1 - ease(frames / 60 / FLIGHT.spinS)) * 2 * Math.PI;
      rotate(turns, own(BONE.pelvis) * 4, 0, round, 0, v, 0);
      bend(turns, own(BONE.pelvis), v[0]!, v[1]!, v[2]!);
      return;
    }
    bend(turns, own(BONE.pelvis), -flight * FLIGHT.lie, 0, 0);
    bend(turns, own(BONE.spine_01), -flight * FLIGHT.arch, 0, 0);
    bend(turns, own(BONE.spine_02), -flight * FLIGHT.arch, 0, 0);
    bend(turns, own(BONE.upperarm_l), -flight * FLIGHT.arms, flight * FLIGHT.out, 0);
    bend(turns, own(BONE.upperarm_r), -flight * FLIGHT.arms, -flight * FLIGHT.out, 0);
    // Limp legs, not quite alike.
    bend(turns, own(BONE.calf_l), flight * FLIGHT.knees, 0, 0);
    bend(turns, own(BONE.calf_r), flight * FLIGHT.knees * 0.7, 0, 0);
  };

  /** Turns the neck or the head towards the face of the other one. */
  const turnHead = (me: Actor, i: number, share: number): void => {
    if (me.look < 0.01) return;
    const { place, turn } = me.body;
    rotate(turn, i * 4, 0, 0, 1, v, 0);
    const at = BONE.neck_01 * 3;
    let dx = head[0]! - place[at]!,
      dy = head[1]! - place[at + 1]! - 0.1,
      dz = head[2]! - place[at + 2]!;
    const far = Math.hypot(dx, dy, dz) || 1;
    dx /= far;
    dy /= far;
    dz /= far;
    const ax = v[1]! * dz - v[2]! * dy,
      ay = v[2]! * dx - v[0]! * dz,
      az = v[0]! * dy - v[1]! * dx;
    const size = Math.hypot(ax, ay, az);
    if (size < 1e-4) return;
    const angle = Math.min(MOST_LOOK, Math.atan2(size, v[0]! * dx + v[1]! * dy + v[2]! * dz));
    const k = (angle * me.look * share) / size;
    bend(turn, i, ax * k, ay * k, az * k);
  };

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
        actor.key = '';
        actor.lean = actor.guard = actor.crouch = actor.grip = actor.heldGrip = 0;
        actor.met.weight = 0;
        actor.given.fill(0);
      }
    },
    frame(seen, bout, events, realDt) {
      const dt = realDt * bout.rounds.pace() * (bout.frozenF > 0 ? FROZEN_SHARE : 1);
      actors.forEach((me, i) => pose(me, seen[i]!, actors[i ? 0 : 1]!.body, dt));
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
          aimAt(strike, me.body, other.body, guarded, me.leads[Math.max(0, at)]!, me.contact);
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
      actors.forEach((me, i) => onFloor(me, seen[i]!));
      return events.map(event => react(event, seen)).filter(mark => mark !== null);
    },
  };
}
const head = createBall();
