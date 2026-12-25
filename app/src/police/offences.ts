// What breaks the rules and how much it counts towards the wanted level. Pure.

export type Offence =
  | 'hit'
  | 'knockOut'
  | 'hitOfficer'
  | 'runOver'
  | 'runOverOfficer'
  | 'ramCar'
  | 'stealDriven'
  | 'takeParked'
  | 'smash';

/** Heat added by one offence that somebody saw. */
export const OFFENCE_HEAT: Record<Offence, number> = {
  hit: 10,
  /** Somebody is left lying: on top of the blow itself. */
  knockOut: 30,
  hitOfficer: 35,
  runOver: 25,
  runOverOfficer: 50,
  ramCar: 8,
  stealDriven: 20,
  takeParked: 12,
  smash: 4,
};

/** Those with a victim on the spot are always seen; the others need a witness. */
export const SEEN_BY_VICTIM: ReadonlySet<Offence> = new Set<Offence>([
  'knockOut',
  'hit',
  'hitOfficer',
  'runOver',
  'runOverOfficer',
  'ramCar',
  'stealDriven',
]);

/** A passer-by or an officer this far away may notice, m. */
export const CIVILIAN_SIGHT_M = 30;
/** Broken street things that are forgiven within `SMASH_WINDOW_S`. */
export const SMASH_FREE = 3;
export const SMASH_WINDOW_S = 30;

export interface SmashCounter {
  /** One thing broke at `timeS`; true when it now counts as an offence. */
  add(timeS: number): boolean;
}

export function createSmashCounter(): SmashCounter {
  let times: number[] = [];
  return {
    add(timeS) {
      times = times.filter(at => timeS - at < SMASH_WINDOW_S);
      times.push(timeS);
      return times.length > SMASH_FREE;
    },
  };
}
