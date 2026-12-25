// Who of the passers-by stands up to the player: every grown person has their own temper, and
// company gives courage. Nobody else than grown men and women ever fights. Pure.
import { canFight, flee, guard } from './pedestrian-deeds';
import { interrupt } from './pedestrian-behaviour';
import type { PeopleCategory } from './avatars/people-variants';
import type { SimPed } from './pedestrian-sim';
import { personRoll } from './pedestrian-traits';

/** People this near to the one who was hit back them up, m. */
export const BACKUP_M = 8;
export const MAX_JOINERS = 4;
const BACKUP_COUNTED = 5;
/** Chance to hit back: base, times the temper, and for every person near. */
const FIGHT = { base: 0.05, temper: 0.5, each: 0.15, most: 0.95 };
/** Chance that a bystander joins in. */
const JOIN = { base: -0.05, temper: 0.5, each: 0.12, most: 0.85 };
const SALT = { temper: 70, fight: 73, join: 74 };

const chance = (rule: typeof FIGHT, temper: number, backup: number): number =>
  Math.max(
    0,
    Math.min(
      rule.most,
      rule.base + rule.temper * temper + rule.each * Math.min(backup, BACKUP_COUNTED),
    ),
  );

export const temperOf = (id: number): number => personRoll(id, SALT.temper);
export const fightChance = (temper: number, backup: number): number =>
  chance(FIGHT, temper, backup);
export const joinChance = (temper: number, backup: number): number => chance(JOIN, temper, backup);

/** After a blow on `victim`: they choose to fight or to run, and bystanders may step in. */
export function resist(
  victim: SimPed,
  people: Iterable<SimPed>,
  categoryOf: (ped: SimPed) => PeopleCategory,
): void {
  const near: SimPed[] = [];
  for (const ped of people) {
    if (ped === victim || ped.officer || ped.knock || !canFight(categoryOf(ped))) continue;
    if (Math.hypot(ped.x - victim.x, ped.z - victim.z) <= BACKUP_M) near.push(ped);
  }
  victim.brave = personRoll(victim.id, SALT.fight) < fightChance(temperOf(victim.id), near.length);
  let joined = near.filter(ped => ped.brave && ped.deed !== null).length;
  for (const ped of near) {
    if (joined >= MAX_JOINERS) return;
    if (ped.deed || personRoll(ped.id, SALT.join) >= joinChance(temperOf(ped.id), near.length))
      continue;
    interrupt(ped.mood);
    ped.mood.company = 'none';
    ped.mood.follows = false;
    ped.hurryS = 0;
    ped.blows = 0;
    ped.brave = true;
    ped.deed = guard();
    joined++;
  }
}

/** The fight is over: whoever still chases or stands up lets it be. */
export function calm(people: Iterable<SimPed>): void {
  for (const ped of people) {
    ped.brave = false;
    const kind = ped.deed?.kind;
    if (ped.officer || (kind !== 'guard' && kind !== 'chase' && kind !== 'strike')) continue;
    flee(ped, null);
    ped.hurryS = 0;
    ped.blows = 0;
  }
}
