// The blows that land about now: which limb, from where, at what height, how soon. Pure.
import { limbOf, type FightClips, type Limb } from '../clips';
import { ahead, type Fighter } from '../fighter';
import { MOVES, type Level } from '../moves';
import { HIP_M } from '../strikes';
import { ease } from './skeleton';

/** A limb is led to its goal during this time before the blow and let go after it, s. */
const LEAD_S = { before: 0.1, hold: 0.02, after: 0.15 };
/** How much the way a limb flies decides on which side it lands. */
const FLIGHT_SHARE = 0.8;

export interface Strike {
  limb: Limb;
  level: Level;
  aim: Level | 'head';
  /** Where from it comes to the body it lands on, length 1. */
  from: [number, number, number];
  /** Where the recording lands, in the ring. */
  x: number;
  y: number;
  z: number;
  /** How near the moment is, 0 … 1. */
  weight: number;
  /** This one and no other. */
  key: string;
  /** It has hit or missed: from here on the limb swings on by itself. */
  landed: boolean;
}

/** The blows of a move that land about now: the legs of a spin come one after the other. */
export function strikesOf(clips: FightClips, fighter: Fighter): Strike[] {
  if (fighter.phase !== 'attack' || !fighter.move) return [];
  const move = MOVES[fighter.move];
  const mirrored = move.mirrored ?? false;
  const [sin, cos] = ahead(fighter.yaw);
  return clips.clips[move.clip].strikes.flatMap((strike, index) => {
    const after = fighter.clipS - strike.timeS;
    const weight =
      after < 0
        ? ease((after + LEAD_S.before) / LEAD_S.before)
        : 1 - ease((after - LEAD_S.hold) / LEAD_S.after);
    if (weight <= 0) return [];
    const side = strike.place[0] * HIP_M * (mirrored ? -1 : 1);
    const along = strike.place[2] * HIP_M;
    return {
      limb: limbOf(strike, mirrored),
      level: move.blows[index]!.level,
      aim: move.blows[index]!.aim ?? move.blows[index]!.level,
      from: comesFrom(strike.speed, mirrored, sin, cos),
      x: fighter.x + along * sin + side * cos,
      y: strike.place[1] * HIP_M,
      z: fighter.z + along * cos - side * sin,
      weight,
      key: `${fighter.acts}:${index}`,
      landed: fighter.spent > index,
    };
  });
}

/** Against its flight, and from the one who strikes: nobody hits a nape from the front. */
function comesFrom(
  speed: readonly number[],
  mirrored: boolean,
  sin: number,
  cos: number,
): [number, number, number] {
  const fast = Math.hypot(speed[0]!, speed[1]!, speed[2]!) || 1;
  const side = ((mirrored ? 1 : -1) * speed[0]! * FLIGHT_SHARE) / fast;
  const up = (-speed[1]! * FLIGHT_SHARE) / fast;
  const back = (-Math.abs(speed[2]!) * FLIGHT_SHARE) / fast - 0.5;
  const size = Math.hypot(side, up, back);
  return [(back * sin + side * cos) / size, up / size, (back * cos - side * sin) / size];
}
