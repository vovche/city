// The clinch: hands on the shoulders, two knees, a shove on the back. The one who is held may tear
// loose in the first moment. Pure.
import type { Corner, FightEvent } from './events';
import { ahead, enter, turnTo, type Fighter, type Orders } from './fighter';
import { knock } from './strikes';

/** Frames since the hands began to reach. */
const REACH_F = 11;
const MISS_F = 34;
const REACH_M = 1.02;
/** How close the two hold each other, m, and how fast they get there. */
export const CLINCH_M = 0.56;
const CLOSE_IN = 0.2;
/** Frames since the hands have got hold. */
const ESCAPE_F = 17;
export const KNEES_F = [34, 66] as const;
export const SHOVE_F = 92;
const DONE_F = 112;
const KNEE_DAMAGE = 9;
const SHOVE_DAMAGE = 10;
const SHOVE_PUSH = 3.6;
const ESCAPE_PUSH = 2.6;

export function startGrab(fighter: Fighter): void {
  enter(fighter, 'grab', MISS_F);
  fighter.low = fighter.guard = false;
}

/** Whoever stands on their feet and is not busy hitting can be held; a crouched one slips away. */
const canBeHeld = ({ phase, low }: Fighter): boolean =>
  !low && (phase === 'ready' || phase === 'guarding' || phase === 'grab');

export function holdStep(
  fighters: readonly [Fighter, Fighter],
  corner: Corner,
  orders: Orders,
  events: FightEvent[],
): void {
  const me = fighters[corner];
  const other = fighters[corner ? 0 : 1];
  if (me.phase === 'grab') {
    const gap = Math.hypot(other.x - me.x, other.z - me.z);
    const off = Math.abs(turnTo(me.yaw, Math.atan2(other.x - me.x, other.z - me.z)));
    if (me.frames === REACH_F && gap < REACH_M && off < 0.6 && canBeHeld(other)) {
      enter(me, 'hold', DONE_F);
      enter(other, 'held', DONE_F);
      other.guard = false;
      other.yaw = me.yaw + Math.PI;
      events.push({ type: 'hold', by: corner });
    } else if (me.frames >= MISS_F) enter(me, 'ready');
    return;
  }
  if (me.phase === 'held') {
    if (orders.pressed && orders.pressed !== 'lk' && me.frames <= ESCAPE_F) {
      events.push({ type: 'escape', by: corner });
      for (const [who, way] of [
        [me, 1],
        [other, 1],
      ] as const) {
        const [x, z] = ahead(who.yaw);
        enter(who, 'guarding', 16);
        who.pushX = -x * ESCAPE_PUSH * way;
        who.pushZ = -z * ESCAPE_PUSH * way;
        who.waiting = null;
      }
    }
    return;
  }
  // The one who holds leads both.
  const [x, z] = ahead(me.yaw);
  const gap = (other.x - me.x) * x + (other.z - me.z) * z;
  if (other.phase === 'held') {
    const pull = ((CLINCH_M - gap) * CLOSE_IN) / 2;
    const sideX = other.x - me.x - gap * x;
    const sideZ = other.z - me.z - gap * z;
    other.x += x * pull - sideX * CLOSE_IN;
    other.z += z * pull - sideZ * CLOSE_IN;
    me.x -= x * pull;
    me.z -= z * pull;
  }
  const knee = KNEES_F.includes(me.frames as 34);
  if ((knee || me.frames === SHOVE_F) && other.phase === 'held') {
    const damage = knee ? KNEE_DAMAGE : SHOVE_DAMAGE;
    // Only the shove can end a round: a knocked out one cannot stay in the hands.
    other.health = Math.max(knee ? 1 : 0, other.health - damage);
    other.taken++;
    other.takenDamage += damage;
    events.push({
      type: 'hit',
      by: corner,
      limb: knee ? 'calf_r' : 'hand_r',
      level: 'mid',
      effect: knee ? 'reel' : 'fall',
      heavy: knee,
      damage,
      row: other.taken,
      rowDamage: other.takenDamage,
      counter: false,
      ko: other.health === 0,
    });
    if (!knee) {
      const { taken, takenDamage } = other;
      knock(other, 'fall', 0);
      Object.assign(other, { taken, takenDamage });
      other.pushX = x * SHOVE_PUSH;
      other.pushZ = z * SHOVE_PUSH;
      events.push({ type: 'shove', by: corner });
    }
  }
  if (me.frames >= DONE_F) enter(me, 'ready');
}
