// Police and the wanted level in the running game: collects offences and witnesses, moves the
// officers and their cars, and arrests. The rules are in police/.
import { createForce, type Force, type Point } from '../police/force';
import { ARREST_HOLD_S, CAR_HELD_MPS, CAR_REACH_M, FOOT_REACH_M, stepHold } from '../police/arrest';
import {
  CIVILIAN_SIGHT_M,
  createSmashCounter,
  OFFENCE_HEAT,
  SEEN_BY_VICTIM,
  type Offence,
} from '../police/offences';
import { PATROL_CARS } from '../police/patrol';
import { createPoliceCars, type PoliceCars } from '../police/police-cars';
import { routeBetween, type RoadRow } from '../police/route';
import { dryLine, nearestBank } from '../police/shore';
import { clearLine } from '../police/sight';
import { addHeat, clearWanted, createWanted, starsOf, stepWanted } from '../police/wanted';
import { createWantedHud } from '../ui/wanted-hud';
import { createCustody } from './custody';
import { createGunplay } from './gunplay';
import { createTownPanic } from './panic';
import type { Driving } from './driving';
import type { Session } from './session';
import { playerOnWater, wetAt } from './wet';

export interface Law {
  offence(kind: Offence): void;
  /** A vehicle has knocked somebody down there. */
  knocked(at: Point, officer: boolean): void;
  update(dt: number): void;
  /** Detains the player, as after a successful hold; false where that cannot be. */
  arrest(): boolean;
  /** The player has been knocked out: the police forget them. */
  forget(): void;
  /** Detained: no car, no fight, no travel. */
  detained(): boolean;
  inCell(): boolean;
  stars(): number;
  /** The chasing cars, for the replays. */
  policeCars(): ReturnType<PoliceCars['positions']>;
  /** For tests and scripted runs. */
  state(): LawState;
}

export interface LawState {
  heat: number;
  stars: number;
  seen: boolean;
  holdS: number;
  arrested: boolean;
  phase: string | null;
  sentenceLeftS: number;
  officers: { x: number; z: number }[];
  cars: { x: number; z: number }[];
}

/** Who sees is asked this often, s. */
const LOOK_EVERY_S = 0.2;
/** The call from the bank to a player on the water, s apart. */
const HAIL_EVERY_S = 9;
/** A vehicle that knocks somebody this near to the player's car is the player's, m. */
const OWN_CAR_M = 4.5;

export function createLaw(s: Session, driving: () => Driving): Law {
  const wanted = createWanted();
  const hud = createWantedHud();
  const hold = { seconds: 0 };
  const smashes = createSmashCounter();
  let timeS = 0;
  let lookIn = 0;
  let seen = false;
  let lastKnown: Point | null = null;
  /** Where the police wait while the player is on the water. */
  let shore: Point | null = null;
  let shoreIn = 0;
  let hailIn = 0;
  const wet = wetAt(s);
  /** Water, a wall or a railing: no straight way through for somebody on foot. */
  const barred = (x: number, z: number): boolean =>
    wet(x, z) ||
    s.collision!.fenced(x, z, 0.3) ||
    s.collision!.collideCircle(x, z, 0.3, undefined, true, true).hit;
  const way = (from: Point, to: Point): Point[] | null => {
    const roads = (s.surface?.roads ?? []) as unknown as RoadRow[];
    const found = routeBetween(roads, from, to, end => dryLine(barred, end, to, 0.6));
    // The last step leaves the road; it is kept only where it stays dry.
    if (found && !wet(to.x, to.z)) found.push({ x: to.x, z: to.z });
    return found;
  };
  const custody = createCustody(s, driving);
  const panic = createTownPanic(s);
  const gunplay = createGunplay(s, driving, panic.shot);
  let force: Force | null = null;
  let forceOf: object | null = null;

  const blocked = (x: number, z: number): boolean =>
    s.collision!.collideCircle(x, z, 0.1, undefined, true).hit;
  const clear = (a: Point, b: Point): boolean => clearLine(blocked, a.x, a.z, b.x, b.z);

  const cars = createPoliceCars(s.scene, {
    wet,
    way,
    fleet: () => s.fleet,
    models: () => s.carLibrary?.specs ?? [],
    heightAt: (x, z) => s.surfaceIndex.heightAt(x, z) ?? s.collision?.walkHeight(x, z) ?? 0,
  });

  /** The officers live among the passers-by, who are made anew with the town. */
  const officers = (): Force | null => {
    const people = s.pedestrians;
    if (!people || !s.collision) return null;
    if (forceOf !== people) {
      forceOf = people;
      force = createForce({
        add: (seed, x, z) => people.addOfficer(seed, x, z),
        wet,
        barred,
        way,
        clear,
        random: Math.random,
      });
    }
    return force;
  };

  /** Where the player is on the ground; null indoors, in the air and without a walker. */
  const player = (): Point | null => {
    if (s.driveActive) return s.drive?.pose() ?? null;
    return s.onFoot() && !s.walker?.aloft() ? s.current : null;
  };

  const witnessed = (at: Point): boolean => {
    if (officers()?.sees(at, starsOf(wanted.heat))) return true;
    for (const person of s.pedestrians?.people() ?? []) {
      const far = Math.hypot(person.x - at.x, person.z - at.z);
      if (far <= CIVILIAN_SIGHT_M && clear(person, at)) return true;
    }
    return false;
  };

  const offence = (kind: Offence): void => {
    const at = player();
    if (!s.policeOn || custody.active() || !at) return;
    if (kind === 'smash' && !smashes.add(timeS)) return;
    if (!SEEN_BY_VICTIM.has(kind) && !witnessed(at)) return;
    addHeat(wanted, OFFENCE_HEAT[kind]);
    gunplay.offended();
    lastKnown = { x: at.x, z: at.z };
  };

  const forget = (): void => {
    clearWanted(wanted);
    lastKnown = null;
    shore = null;
    seen = false;
    cars.clear();
    force?.clearAll();
    gunplay.stop();
    hud.show(0, false);
  };

  const arrest = (): boolean => {
    if (!s.policeOn || custody.active() || s.impacts.kind()) return false;
    forget();
    return custody.begin();
  };

  const held = (stars: number): boolean => {
    const at = player();
    // Nobody is held on the water: the police wait until the player comes ashore.
    if (!at || stars === 0 || s.impacts.kind() || s.stage || playerOnWater(s)) return false;
    // A driving bus cannot be boarded by the police.
    if (s.buses?.sealed()) return false;
    const near = (other: Point, reach: number): boolean =>
      Math.hypot(other.x - at.x, other.z - at.z) <= reach;
    const list = force?.officers() ?? [];
    if (!s.driveActive) return list.some(o => !o.down() && near(o, FOOT_REACH_M));
    if (Math.abs(s.drive!.pose().speed) > CAR_HELD_MPS) return false;
    return (
      list.some(o => !o.down() && near(o, CAR_REACH_M)) ||
      cars.positions().some(car => near(car, CAR_REACH_M))
    );
  };

  s.onDispose(() => {
    cars.dispose();
    hud.dispose();
  });

  return {
    offence,
    arrest,
    forget,
    detained: custody.active,
    inCell: custody.inCell,
    knocked(at, officer) {
      const me = s.driveActive ? s.drive?.pose() : null;
      if (!me || Math.hypot(me.x - at.x, me.z - at.z) > OWN_CAR_M) return;
      offence(officer ? 'runOverOfficer' : 'runOver');
    },
    update(dt) {
      timeS += dt;
      panic.update(dt);
      if (custody.active()) {
        // Switching the police off lets the player go at once.
        if (!s.policeOn) custody.release();
        else custody.update(dt);
        forget();
        return;
      }
      const squad = officers();
      if (!s.policeOn || !squad || s.editor || !s.walk) {
        forget();
        return;
      }
      const at = player();
      const stars = starsOf(wanted.heat);
      if ((lookIn -= dt) <= 0) {
        lookIn = LOOK_EVERY_S;
        seen =
          at !== null &&
          stars > 0 &&
          (squad.sees(at, stars) || cars.positions().some(car => clear(car, at)));
      }
      if (seen && at) lastKnown = { x: at.x, z: at.z };
      stepWanted(wanted, dt, seen, s.site !== null);
      const now = starsOf(wanted.heat);
      if (now === 0) lastKnown = null;
      if (now === 0 || !at || !playerOnWater(s)) shore = null;
      else if ((shoreIn -= dt) <= 0 || !shore) {
        shoreIn = LOOK_EVERY_S * 2;
        shore = nearestBank(wet, at, shore);
      }
      if (shore && seen && (hailIn -= dt) <= 0) {
        hailIn = HAIL_EVERY_S;
        gunplay.shout('👮 «Греби до берега! Ми чекаємо!»');
      } else if (!shore) hailIn = 0;
      const centre = at ?? s.current ?? s.scene.activeCamera!.globalPosition;
      squad.update({
        dt,
        player: at,
        lastKnown,
        shore,
        stars: now,
        centre,
        standOffM: gunplay.standOff(),
      });
      gunplay.update({ dt, stars: now, officers: squad.officers(), player: at, clear });
      cars.update(dt, at, s.driveActive, PATROL_CARS[now]!, now, shore);
      hud.show(now, seen);
      if (stepHold(hold, dt, held(now))) arrest();
    },
    stars: () => starsOf(wanted.heat),
    policeCars: () => cars.positions(),
    state: () => ({
      heat: wanted.heat,
      stars: starsOf(wanted.heat),
      seen,
      holdS: Math.min(ARREST_HOLD_S, hold.seconds),
      arrested: custody.active(),
      phase: custody.phase(),
      sentenceLeftS: custody.leftS(),
      officers: (force?.officers() ?? []).map(({ x, z }) => ({ x, z })),
      cars: cars.positions().map(({ x, z }) => ({ x, z })),
    }),
  };
}
