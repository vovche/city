// The fight itself, sixty steps a second and the same for the same keys: who stands where, what the
// fighters do, what lands. Draws nothing; `events` tells the rest. Pure.
import { wayAt, type FightClips } from './clips';
import type { Corner, FightEvent } from './events';
import {
  ahead,
  createFighter,
  enter,
  FRAME_S,
  NO_ORDERS,
  remember,
  stands,
  turnTo,
  type Fighter,
  type Orders,
} from './fighter';
import { holdStep, startGrab } from './holds';
import { MOVES, moveFor, type MoveId } from './moves';
import { createRounds, type Rounds } from './rounds';
import { HIP_M, land, strikeNow } from './strikes';

/** Half the side of the ring inside the ropes, m. */
export const RING_HALF_M = 3.3;
/** Standing bodies never come closer than this, m. */
export const CLOSEST_M = 0.64;
/** A kick needs more room; the feet make it in so many steps of this length, m. */
const KICK_ROOM_M = 0.9;
const GIVE_WAY_M = 0.035;
const WALK = { forward: 1.75, back: 1.35 };
const DASH = { forward: 4.2, back: 3.9, frames: 15, restF: 7 };
const SIDE = { speed: 2.5, frames: 17, restF: 5 };
/** How quickly the legs get the body going and stop it, m/s². */
const PUSH_OFF = 17;
/** What a blow adds to the way fades this fast, 1/s. */
const PUSH_FADE = 4.6;
const AIR_FADE = 0.5;
const GRAVITY = 11;
/** How fast a fighter turns after the other one, rad/s. */
const TURN = { ready: 7, attack: 1.6, reel: 3 };
/** The pose a body flies in, and how soon it gets there, s of the recording. */
const AIR_POSE_S = { back: 0.09, face: 0.2 };
/** Time of the recording at which the body meets the floor. */
const LAND_S = { back: 0.92, face: 0.36 };
/** A hard landing throws the body up once more with this share of the speed. */
const BOUNCE = { from: 3, share: 0.3 };
const DOWN_F = { least: 34, most: 70 };
const RISE = { back: { fromS: 0.85, toS: 4.45 }, face: { fromS: 1.1, toS: 4.35 }, rate: 2.9 };
/** Ropes give back a part of the speed. */
const ROPES = { back: 0.35, loudFrom: 1.2, reelF: 12 };

export interface Bout {
  readonly fighters: readonly [Fighter, Fighter];
  readonly rounds: Rounds;
  /** Emptied by whoever reads it. */
  readonly events: FightEvent[];
  /** Frames the world still holds its breath after a blow. */
  frozenF: number;
  /** One sixtieth of a second. */
  step(orders: readonly [Orders, Orders]): void;
  distance(): number;
}

export function createBout(clips: FightClips): Bout {
  const fighters = [createFighter(), createFighter()] as const;
  const events: FightEvent[] = [];
  const rounds = createRounds(fighters, events);

  const attack = (fighter: Fighter, id: MoveId): void => {
    enter(fighter, 'attack');
    fighter.move = id;
    fighter.clipS = MOVES[id].fromS;
    fighter.spent = 0;
    fighter.touched = false;
    fighter.low = fighter.guard = false;
    fighter.waiting = null;
  };

  /** Turns what was pressed into a move; false when nothing was. */
  const begin = (fighter: Fighter): boolean => {
    const { waiting } = fighter;
    if (!waiting) return false;
    fighter.waiting = null;
    if (waiting.button === 'hold') startGrab(fighter);
    else
      attack(fighter, moveFor(waiting.button, { ...waiting.stance, dashing: fighter.dashF > 0 }));
    return true;
  };

  const ready = (fighter: Fighter, orders: Orders): void => {
    if (begin(fighter)) return;
    fighter.guard = orders.guard || (orders.forward < 0 && fighter.dashF <= 0);
    if (fighter.dashF <= 0 && fighter.sideF <= 0) {
      if (orders.dash) {
        fighter.dash = orders.dash;
        fighter.dashF = DASH.frames + DASH.restF;
      } else if (orders.side) {
        fighter.side = orders.side;
        fighter.sideF = SIDE.frames + SIDE.restF;
      }
    }
    let along = 0;
    let across = 0;
    if (fighter.dashF > 0) {
      fighter.dashF--;
      if (fighter.dashF >= DASH.restF)
        along = fighter.dash * (fighter.dash > 0 ? DASH.forward : DASH.back);
      fighter.low = false;
    } else if (fighter.sideF > 0) {
      fighter.sideF--;
      if (fighter.sideF >= SIDE.restF) across = fighter.side * SIDE.speed;
      fighter.low = false;
    } else {
      fighter.low = orders.low;
      if (!orders.low && !orders.guard)
        along = orders.forward > 0 ? WALK.forward : orders.forward < 0 ? -WALK.back : 0;
    }
    const [sin, cos] = ahead(fighter.yaw);
    const most = PUSH_OFF * FRAME_S * (fighter.dashF > 0 || fighter.sideF > 0 ? 3 : 1);
    const dx = along * sin + across * cos - fighter.vx;
    const dz = along * cos - across * sin - fighter.vz;
    const k = Math.min(1, most / (Math.hypot(dx, dz) || 1));
    fighter.vx += dx * k;
    fighter.vz += dz * k;
  };

  const swing = (fighter: Fighter, corner: Corner): void => {
    const move = MOVES[fighter.move!];
    const mirrored = move.mirrored ?? false;
    const before = wayAt(clips, move.clip, fighter.clipS, mirrored);
    fighter.clipS = Math.min(move.toS, fighter.clipS + move.rate * FRAME_S);
    const after = wayAt(clips, move.clip, fighter.clipS, mirrored);
    const [sin, cos] = ahead(fighter.yaw);
    const side = (after[0] - before[0]) * HIP_M;
    const along = (after[1] - before[1]) * HIP_M;
    fighter.x += along * sin + side * cos;
    fighter.z += along * cos - side * sin;
    if (fighter.frames === 2) {
      const strike = clips.clips[move.clip].strikes[0]!;
      events.push({ type: 'swing', by: corner, limb: strike.limb, heavy: move.blows[0]!.heavy! });
    }
    const { chain, chainS = Infinity } = move;
    const next = fighter.waiting && chain?.[fighter.waiting.button];
    if (next && fighter.clipS >= chainS) attack(fighter, next);
    else if (fighter.clipS >= move.toS) enter(fighter, 'ready');
  };

  const fly = (fighter: Fighter, corner: Corner): void => {
    const way = fighter.prone ? 'face' : 'back';
    fighter.clipS = Math.min(AIR_POSE_S[way], fighter.clipS + FRAME_S);
    fighter.vy -= GRAVITY * FRAME_S;
    fighter.y += fighter.vy * FRAME_S;
    if (fighter.y > 0 || fighter.vy > 0) return;
    const fast = -fighter.vy;
    events.push({ type: 'land', who: corner, hard: fast > BOUNCE.from });
    fighter.y = fighter.vy = 0;
    if (fast > BOUNCE.from && !fighter.bounced) {
      fighter.bounced = true;
      fighter.vy = fast * BOUNCE.share;
      return;
    }
    enter(fighter, fighter.health > 0 ? 'down' : 'out');
    fighter.clipS = LAND_S[way];
  };

  const lie = (fighter: Fighter, orders: Orders): void => {
    fighter.clipS += FRAME_S;
    if (fighter.phase === 'out' || fighter.frames < DOWN_F.least) return;
    if (!orders.pressed && !orders.forward && !orders.guard && fighter.frames < DOWN_F.most) return;
    enter(fighter, 'rise');
    fighter.waiting = null;
    fighter.clipS = RISE[fighter.prone ? 'face' : 'back'].fromS;
  };

  const live = (corner: Corner, orders: Orders): void => {
    const fighter = fighters[corner];
    fighter.frames++;
    switch (fighter.phase) {
      case 'ready':
        return ready(fighter, orders);
      case 'attack':
        return swing(fighter, corner);
      case 'reel':
      case 'guarding':
        // Whoever holds the guard may hold it on, higher or lower.
        if (fighter.phase === 'guarding') fighter.low = orders.low;
        if (fighter.frames >= fighter.lastsF) enter(fighter, 'ready');
        return;
      case 'air':
        return fly(fighter, corner);
      case 'down':
      case 'out':
        return lie(fighter, orders);
      case 'rise':
        fighter.clipS += RISE.rate * FRAME_S;
        if (fighter.clipS >= RISE[fighter.prone ? 'face' : 'back'].toS) enter(fighter, 'ready');
        return;
      case 'grab':
      case 'hold':
      case 'held':
        return holdStep(fighters, corner, orders, events);
      case 'proud':
      case 'salute':
        fighter.clipS += FRAME_S;
    }
  };

  const carry = (fighter: Fighter): void => {
    const fade = Math.exp(-(fighter.phase === 'air' ? AIR_FADE : PUSH_FADE) * FRAME_S);
    fighter.x += (fighter.vx + fighter.pushX) * FRAME_S;
    fighter.z += (fighter.vz + fighter.pushZ) * FRAME_S;
    fighter.pushX *= fade;
    fighter.pushZ *= fade;
  };

  const face = (fighter: Fighter, other: Fighter): void => {
    const { phase } = fighter;
    const rate =
      phase === 'ready' || phase === 'guarding' || phase === 'grab'
        ? TURN.ready
        : phase === 'attack'
          ? fighter.spent === 0
            ? TURN.attack
            : 0
          : phase === 'reel' || phase === 'rise'
            ? TURN.reel
            : 0;
    const turn = turnTo(fighter.yaw, Math.atan2(other.x - fighter.x, other.z - fighter.z));
    const most = rate * FRAME_S;
    fighter.yaw += Math.max(-most, Math.min(most, turn));
  };

  const inside = (fighter: Fighter, corner: Corner): void => {
    for (const axis of ['x', 'z'] as const) {
      const over = Math.abs(fighter[axis]) - RING_HALF_M;
      if (over <= 0) continue;
      fighter[axis] = Math.sign(fighter[axis]) * RING_HALF_M;
      const push = axis === 'x' ? 'pushX' : 'pushZ';
      const speed = Math.abs(fighter[push]);
      if (fighter[push] * fighter[axis] <= 0) continue;
      fighter[push] *= -ROPES.back;
      if (speed < ROPES.loudFrom) continue;
      events.push({ type: 'ropes', who: corner, x: fighter.x, z: fighter.z, speed });
      if (fighter.phase === 'reel') fighter.lastsF += ROPES.reelF;
    }
  };

  const apart = ([a, b]: readonly [Fighter, Fighter]): void => {
    if (a.phase === 'hold' || b.phase === 'hold') return;
    const kicks = [a, b].some(f => f.move && MOVES[f.move].kick && f.spent === 0);
    const least = !(stands(a) && stands(b)) ? 0.55 : kicks ? KICK_ROOM_M : CLOSEST_M;
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    let gap = Math.hypot(dx, dz);
    if (gap >= least) return;
    if (gap < 1e-4) [dx, dz, gap] = [...ahead(a.yaw), 1];
    const short = least - Math.min(gap, least);
    const give = Math.min(short, gap < CLOSEST_M ? short : GIVE_WAY_M) / 2 / gap;
    a.x -= dx * give;
    a.z -= dz * give;
    b.x += dx * give;
    b.z += dz * give;
  };

  return {
    fighters,
    rounds,
    events,
    frozenF: 0,
    distance: () => Math.hypot(fighters[0].x - fighters[1].x, fighters[0].z - fighters[1].z),
    step(asked) {
      const orders = asked.map(o => (rounds.stage === 'fight' ? o : NO_ORDERS));
      for (const i of [0, 1] as const) remember(fighters[i], orders[i]!);
      if (this.frozenF > 0) {
        this.frozenF--;
        return;
      }
      for (const i of [0, 1] as const) live(i, orders[i]!);
      for (const i of [0, 1] as const) {
        carry(fighters[i]);
        face(fighters[i], fighters[i ? 0 : 1]);
      }
      apart(fighters);
      for (const i of [0, 1] as const) inside(fighters[i], i);
      // Both are asked before either falls: two blows can land at once.
      const landings = ([0, 1] as const).map(i =>
        strikeNow(clips, fighters[i], fighters[i ? 0 : 1]),
      );
      for (const i of [0, 1] as const) {
        const landing = landings[i];
        if (landing && rounds.stage === 'fight')
          this.frozenF = Math.max(this.frozenF, land(landing, fighters[i], i, events));
      }
      rounds.step();
    },
  };
}
