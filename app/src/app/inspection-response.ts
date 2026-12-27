import { vanMotor } from './inspection-motor';
import type { MovingBody } from '../drive/impact-geometry';
import { offset, range } from '../inspection/roadside';
import type { Force, ForceFrame, Point } from '../police/force';
import { SIGHT_M } from '../police/patrol';
import type { PoliceCarPorts } from '../police/police-cars';
import { clearLine } from '../police/sight';
import { addHeat, STAR_HEAT, starsOf, type Wanted } from '../police/wanted';
import { playsRough } from '../render/avatars/player-wardrobe';
import type { Officer } from '../render/pedestrian-officers';
import type { Gunplay } from './gunplay';
import { VAN_ID, type install } from './inspection-road';
import type { Session } from './session';
import { playerOnWater } from './wet';

type Post = NonNullable<ReturnType<typeof install>>;
const ENGINE_START_S = 1.1;
const SIGHT_VAN_M = 64;
const JOIN_UP_MPS = 18;
const BASE_STARS = 2;
const SOLDIER_SEED = 22453;
const EXIT_CLEAR_M = 1.1;
const DOORS = [
  [-1.59, -0.86],
  [-1.59, -2.14],
  [1.59, -0.86],
  [0, -3.18],
] as const;
const RUN_TO_M = 8.3;
const NO_CREW: readonly Officer[] = [];

/** The people and vehicle at the checkpoint become the responders. The
 * regular police keep their own dispatch, weapons and wanted level. */
export function createResponse(
  s: Session,
  ports: PoliceCarPorts,
  wanted: Wanted,
  gunplay: Gunplay,
  clearLineOfSight: (a: Point, b: Point) => boolean,
) {
  let active: Post | null = null;
  let van: ReturnType<typeof vanMotor> | null = null;
  let crew: Officer[] = [];
  let companion: Officer[] = [];
  let contribution = 0;
  let justStarted = false;
  let elapsed = 0;
  let pending = 0;
  function clear() {
    if (!active) return;
    if (s.cancelInspection === cancel) s.cancelInspection = null;
    gunplay.clearDetail();
    van?.car.motor.dispose();
    van = null;
    for (const officer of crew) if (officer !== active.officer) officer.remove();
    active.dispose();
    active = null;
    crew = [];
    companion = [];
    contribution = 0;
    justStarted = false;
  }
  function cancel() {
    // Drop the outstanding heat from this event only. A separate offence
    // remains a police matter after the player changes this preference.
    wanted.heat = Math.max(0, wanted.heat - contribution);
    clear();
  }
  function reinforce(unit: Post) {
    const { van } = unit.post;
    for (const [side, ahead] of DOORS) {
      const door = offset(van, side, ahead);
      if (
        range(unit.officer, door) < EXIT_CLEAR_M ||
        ports.wet(door.x, door.z) ||
        !unit.collision.isClear(door.x, door.z, 0.4) ||
        unit.collision.fenced(door.x, door.z, 0.4)
      )
        continue;
      const soldier = s.pedestrians?.addOfficer(
        SOLDIER_SEED + pending++,
        door.x,
        door.z,
        'soldier',
      );
      if (!soldier) continue;
      soldier.place(door.x, door.z, van.yaw + Math.PI);
      crew.push(soldier);
      break;
    }
  }
  function start(unit: Post) {
    const surface = ports.surface();
    if (
      active ||
      !surface ||
      !s.tckOn ||
      !s.policeOn ||
      s.impacts.kind() ||
      !playsRough(s.look.body)
    )
      return false;
    active = unit;
    unit.openRoad();
    crew = [unit.officer];
    companion = unit.police ? [unit.police] : [];
    reinforce(unit);
    van = vanMotor(s, unit, ports, surface);
    const before = wanted.heat;
    addHeat(wanted, STAR_HEAT[BASE_STARS - 1]!);
    contribution = wanted.heat - before;
    gunplay.offended();
    gunplay.shout('ТЦК · Погоня з поліцією та ЗСУ');
    elapsed = 0;
    justStarted = true;
    s.cancelInspection = cancel;
    return true;
  }
  function sees(at: Point) {
    if (!active || !van) return false;
    const sight = SIGHT_M[starsOf(wanted.heat)]!;
    const spots = (p: Officer) => !p.down() && range(p, at) <= sight && clearLineOfSight(p, at);
    if (crew.some(spots) || companion.some(spots)) return true;
    const { x, z, collision } = van.car;
    return (
      range(at, van.car) < SIGHT_VAN_M &&
      clearLine((u, v) => collision.collideCircle(u, v, 0.1, VAN_ID, true).hit, x, z, at.x, at.z)
    );
  }
  function update(force: Force, frame: ForceFrame) {
    if (!active) return NO_CREW;
    if (
      !s.tckOn ||
      active.people !== s.pedestrians ||
      s.collision !== active.collision ||
      !playsRough(s.look.body)
    ) {
      cancel();
      return NO_CREW;
    }
    if (!frame.stars || s.impacts.kind()) {
      clear();
      return NO_CREW;
    }
    const { dt } = frame;
    elapsed += dt;
    active.clock += dt;
    active.patrol?.flash(active.clock);
    active.view.release(dt);
    active.view.display(
      active.clock,
      (s.dayCycle?.state().time ?? s.params.time) !== 'day',
      null,
      null,
    );
    van?.drive(
      dt,
      elapsed,
      elapsed < ENGINE_START_S ? null : frame.lastKnown,
      frame.shore ?? null,
      JOIN_UP_MPS,
    );
    force.follow(companion, frame);
    force.follow(crew, { ...frame, standOffM: gunplay.compliant() ? 0 : RUN_TO_M });
    return frame.shore ||
      s.stage ||
      frame.stars < BASE_STARS ||
      playerOnWater(s) ||
      s.rides?.riding()
      ? NO_CREW
      : crew;
  }
  return {
    start,
    clear,
    sees,
    update,
    started() {
      const fresh = justStarted;
      justStarted = false;
      return fresh;
    },
    cooled(amount: number) {
      if (active) contribution = Math.max(0, contribution - Math.max(0, amount));
    },
    closeTo(at: Point, limit: number) {
      const near = (o: Officer) => !o.down() && range(o, at) < limit && clearLineOfSight(o, at);
      return crew.some(near) || companion.some(near);
    },
    visit(visit: (body: MovingBody) => void) {
      if (van?.car.sweep) visit(van.car.sweep);
    },
    state: () =>
      active && van
        ? {
            van: { x: van.car.x, z: van.car.z, speed: van.car.speed },
            inspector: !active.officer.down(),
            soldiers: crew.slice(1).filter(o => !o.down()).length,
          }
        : null,
  };
}
