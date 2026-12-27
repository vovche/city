// What officers do with what they carry: a warning first, then baton, taser or pistol by the wanted
// level. Nobody fires at a player who has stopped or surrendered. Pure.

export type Weapon = 'baton' | 'taser' | 'pistol';

export const WEAPONS = {
  baton: { reachM: 1.7, standOffM: 1.2, everyS: 1.4, damage: 15, chance: 0.75 },
  taser: { reachM: 7, standOffM: 4.5, everyS: 3.5, damage: 22, chance: 0.75 },
  pistol: { reachM: 35, standOffM: 11, everyS: 1.7, damage: 14, chance: 0.7 },
} as const;

export const weaponFor = (stars: number): Weapon | null =>
  stars >= 4 ? 'pistol' : stars === 3 ? 'taser' : stars >= 1 ? 'baton' : null;

/** After the shout this long nobody strikes or fires, s. */
export const WARNING_S = 2.5;
/** Out of sight this long, the next meeting starts with a shout again, s. */
const FORGET_S = 8;
/** All officers together strike or fire no oftener than this, s. */
const BETWEEN_S = 0.6;
/** Speed at which a target is half as easy to hit, m/s. */
const HALF_MPS = 6;
/** Share of the chance lost at the far end of the reach. */
const FAR_LOSS = 0.7;

/** `exposure` 0..1: how much of the target shows from behind the cover. */
export function hitChance(
  weapon: Weapon,
  distanceM: number,
  speedMps: number,
  exposure: number,
): number {
  const { reachM, chance } = WEAPONS[weapon];
  if (distanceM > reachM) return 0;
  const far = 1 - FAR_LOSS * (distanceM / reachM);
  return (chance * far * Math.max(0, Math.min(1, exposure))) / (1 + speedMps / HALF_MPS);
}

export interface Shooter {
  id: number;
  distanceM: number;
  exposure: number;
  down: boolean;
}

export interface FireFrame {
  dt: number;
  stars: number;
  /** The player has stopped or surrendered. */
  compliant: boolean;
  speedMps: number;
  /** A car is no target for a baton or a taser. */
  driving: boolean;
  officers: readonly Shooter[];
  random(): number;
}

export type FireEvent =
  { kind: 'warn'; id: number } | { kind: 'attack'; id: number; weapon: Weapon; hit: boolean };

export interface FireControl {
  /** Who has the weapon out this step. */
  step(frame: FireFrame): { weapon: Weapon | null; drawn: number[]; events: FireEvent[] };
  reset(): void;
}

/** A driver leaving an announced checkpoint has already seen the countdown.
 * Give the detail a final, audible warning before it can fire. */
const LAST_CALL_S = 0.85;
export function createFireControl(team: 'patrol' | 'inspection' = 'patrol'): FireControl {
  const cooling = new Map<number, number>();
  let warnedS: number | null = null;
  let unseenS = 0;
  let pauseS = 0;
  const reset = (): void => {
    cooling.clear();
    warnedS = null;
    unseenS = pauseS = 0;
  };
  return {
    reset,
    step({ dt, stars, compliant, speedMps, driving, officers, random }) {
      const detail = team === 'inspection';
      const weapon = detail ? (stars >= 2 ? 'pistol' : null) : weaponFor(stars);
      const events: FireEvent[] = [];
      for (const [id, left] of cooling) cooling.set(id, left - dt);
      pauseS -= dt;
      if (!weapon || (driving && weapon !== 'pistol')) {
        if (!weapon) reset();
        return { weapon: null, drawn: [], events };
      }
      const armed = officers.filter(
        o => !o.down && o.exposure > 0 && o.distanceM <= WEAPONS[weapon].reachM,
      );
      if (armed.length === 0) {
        if ((unseenS += dt) > FORGET_S) warnedS = null;
        return { weapon, drawn: [], events };
      }
      unseenS = 0;
      const drawn = armed.map(o => o.id);
      if (warnedS === null) {
        warnedS = 0;
        events.push({ kind: 'warn', id: drawn[0]! });
        return { weapon, drawn, events };
      }
      warnedS += dt;
      if (compliant || warnedS < (detail ? LAST_CALL_S : WARNING_S))
        return { weapon, drawn, events };
      for (const officer of armed) {
        if (pauseS > 0) break;
        if ((cooling.get(officer.id) ?? 0) > 0) continue;
        const chance = hitChance(weapon, officer.distanceM, speedMps, officer.exposure);
        events.push({ kind: 'attack', id: officer.id, weapon, hit: random() < chance });
        cooling.set(officer.id, WEAPONS[weapon].everyS);
        pauseS = BETWEEN_S;
      }
      return { weapon, drawn, events };
    },
  };
}
