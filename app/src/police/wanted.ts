// The wanted level: heat from offences, stars from heat, cooling while nobody sees the player. Pure.

/** Heat at which the 1st … 5th star lights up. */
export const STAR_HEAT = [10, 30, 60, 100, 150] as const;
export const MAX_HEAT = 190;
export const MAX_STARS = STAR_HEAT.length;
/** Unseen this long before the level starts to cool, s. */
export const COOL_GRACE_S = 6;
export const INDOOR_GRACE_S = 2;
/** One star goes out in this long while unseen, outside and inside a building, s. */
export const STAR_COOL_S = 12;
export const INDOOR_STAR_COOL_S = 5;
/** Heat too small for a star fades at this rate, per s. */
const SPARE_FADE_PER_S = 0.5;

export interface Wanted {
  heat: number;
  unseenS: number;
}

export const createWanted = (): Wanted => ({ heat: 0, unseenS: 0 });

export const starsOf = (heat: number): number => STAR_HEAT.filter(at => heat >= at).length;

export function addHeat(wanted: Wanted, heat: number): void {
  wanted.heat = Math.min(MAX_HEAT, wanted.heat + heat);
  wanted.unseenS = 0;
}

export function clearWanted(wanted: Wanted): void {
  wanted.heat = 0;
  wanted.unseenS = 0;
}

export function stepWanted(wanted: Wanted, dt: number, seen: boolean, indoors: boolean): void {
  if (wanted.heat <= 0) return;
  const stars = starsOf(wanted.heat);
  if (stars === 0) {
    wanted.heat = Math.max(0, wanted.heat - SPARE_FADE_PER_S * dt);
    return;
  }
  if (seen) {
    wanted.unseenS = 0;
    return;
  }
  wanted.unseenS += dt;
  if (wanted.unseenS <= (indoors ? INDOOR_GRACE_S : COOL_GRACE_S)) return;
  const band = (STAR_HEAT[stars] ?? MAX_HEAT) - STAR_HEAT[stars - 1]!;
  wanted.heat -= (band / (indoors ? INDOOR_STAR_COOL_S : STAR_COOL_S)) * dt;
  if (starsOf(wanted.heat) === 0) clearWanted(wanted);
}
