// Where the officers with a body are and what each one does: patrol, chase the player in sight,
// search where they were seen last. No Babylon imports.
import type { Officer } from '../render/pedestrian-officers';
import { dryLine } from './shore';
import { blocksAround, BODY_REACH_M, CHASE_MPS, huntersFor, SIGHT_M } from './patrol';

export interface Point {
  x: number;
  z: number;
}

export interface ForcePorts {
  add(seed: number, x: number, z: number): Officer | null;
  /** True when nothing hides the one point from the other. */
  clear(from: Point, to: Point): boolean;
  random(): number;
  /** Water: nobody of the police walks there. */
  wet(x: number, z: number): boolean;
  /** Water, a wall or a railing: no straight way through. */
  barred(x: number, z: number): boolean;
  /** The way by road, over the bridges; null when there is none. */
  way(from: Point, to: Point): Point[] | null;
}

export interface ForceFrame {
  dt: number;
  /** The player on the ground; null indoors and in the air. */
  player: Point | null;
  /** Where the police saw them last. */
  lastKnown: Point | null;
  /** The player is on the water: the dry place to wait and watch at. */
  shore?: Point | null;
  stars: number;
  /** An armed officer stops this far off to aim, m; 0 = comes all the way. */
  standOffM?: number;
  /** Round this point the city goes on: the player or the camera. */
  centre: Point;
}

/** A new officer appears this far from the player, m. */
const SPAWN_M = { from: 30, to: 60 };
const SPAWN_LEAST_M = 20;
const SPAWN_MOST_M = 90;
/** Nearer than this an officer may not appear in plain view, m. */
const IN_VIEW_M = 40;
/** Left behind: this officer gives the place to a new one, m. */
const LOST_M = 130;
const HOLD_AT_M = 1.1;
const SEARCH_M = 14;
const SEARCH_TURN_S = 6;
const BESIDE_M = 0.9;
/** Looking for a place for a newcomer costs time: not every step, s. */
const SPAWN_EVERY_S = 0.5;
/** A way round the water is looked for again after this long, s, or when the goal has moved, m. */
const WAY_S = 4;
const WAY_GOAL_M = 15;
const WAYPOINT_M = 2;
/** The straight way is looked at this often, s, in steps that no railing slips between, m. */
const LINE_EVERY_S = 0.5;
const LINE_STEP_M = 0.6;
/** Officers on a bank keep this far from one another, m. */
const BANK_GAP_M = 2.5;
const AT_BANK_M = 1.5;

export interface Force {
  update(frame: ForceFrame): void;
  /** Officers already on scene share route finding and line-of-sight rules. */
  follow(officers: readonly Officer[], frame: ForceFrame): void;
  officers(): readonly Officer[];
  /** Does any officer see this point? */
  sees(at: Point, stars: number): boolean;
  clearAll(): void;
}

const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

export function createForce(ports: ForcePorts): Force {
  const bySlot = new Map<string, Officer>();
  let list: Officer[] = [];
  let timeS = 0;
  let seed = 7001;
  let spawnIn = 0;

  const spawn = (slot: string, around: Point, player: Point | null): void => {
    const angle = ports.random() * Math.PI * 2;
    const far = SPAWN_M.from + ports.random() * (SPAWN_M.to - SPAWN_M.from);
    const officer = ports.add(
      seed++,
      around.x + Math.cos(angle) * far,
      around.z + Math.sin(angle) * far,
    );
    if (!officer) return;
    const gap = distance(officer, player ?? around);
    const popped = player !== null && gap < IN_VIEW_M && ports.clear(player, officer);
    const wet = ports.wet(officer.x, officer.z);
    if (gap < SPAWN_LEAST_M || gap > SPAWN_MOST_M || popped || wet) officer.remove();
    else bySlot.set(slot, officer);
  };

  const drop = (slot: string): void => {
    bySlot.get(slot)?.remove();
    bySlot.delete(slot);
  };

  /** Which officers should have a body now, and where a missing one comes from. */
  const wanted = (frame: ForceFrame): Map<string, Point> => {
    const slots = new Map<string, Point>();
    for (const block of blocksAround(frame.centre.x, frame.centre.z, timeS)) {
      if (block.home) slots.set('beat', frame.centre);
      else if (distance(block, frame.centre) < BODY_REACH_M) slots.set(block.key, block);
    }
    const hunt = frame.lastKnown ?? frame.centre;
    for (let i = 0; i < huntersFor(frame.stars); i++) slots.set(`hunt${i}`, hunt);
    return slots;
  };

  const ways = new WeakMap<Officer, { way: Point[]; next: number; goal: Point; untilS: number }>();

  const lines = new WeakMap<Officer, { open: boolean; untilS: number }>();
  const straight = (officer: Officer, goal: Point): boolean => {
    let line = lines.get(officer);
    if (!line || timeS > line.untilS) {
      const open = dryLine(ports.barred, officer, goal, LINE_STEP_M);
      line = { open, untilS: timeS + LINE_EVERY_S };
      lines.set(officer, line);
    }
    return line.open;
  };

  /** Straight while nothing is in the way, else by road. */
  const goTo = (officer: Officer, goal: Point, mps: number, dt: number): void => {
    if (straight(officer, goal)) {
      ways.delete(officer);
      officer.walkTo(goal.x, goal.z, mps, dt);
      return;
    }
    let known = ways.get(officer);
    if (!known || timeS > known.untilS || distance(known.goal, goal) > WAY_GOAL_M) {
      const way = ports.way(officer, goal) ?? [];
      known = { way, next: 0, goal: { x: goal.x, z: goal.z }, untilS: timeS + WAY_S };
      ways.set(officer, known);
    }
    while (known.way[known.next] && distance(officer, known.way[known.next]!) < WAYPOINT_M)
      known.next++;
    const to = known.way[known.next] ?? goal;
    officer.walkTo(to.x, to.z, mps, dt);
  };

  /** Waits on the bank, a place for each, and watches the water. */
  const watch = (officer: Officer, index: number, frame: ForceFrame, mps: number): void => {
    const shore = frame.shore!;
    const angle = index * 2.4;
    const gap = index === 0 ? 0 : BANK_GAP_M;
    const x = shore.x + Math.cos(angle) * gap;
    const z = shore.z + Math.sin(angle) * gap;
    const goal = ports.wet(x, z) ? shore : { x, z };
    if (distance(officer, goal) > AT_BANK_M) goTo(officer, goal, mps, frame.dt);
    else {
      const look = frame.player ?? frame.lastKnown!;
      officer.stand(look.x, look.z, frame.dt);
    }
  };

  const act = (officer: Officer, index: number, frame: ForceFrame): void => {
    const { dt, player, lastKnown, stars } = frame;
    if (stars === 0 || !lastKnown) {
      officer.patrol(dt);
      return;
    }
    const mps = CHASE_MPS[stars]!;
    if (frame.shore) return watch(officer, index, frame, mps);
    const sees =
      player !== null &&
      distance(officer, player) <= SIGHT_M[stars]! &&
      ports.clear(officer, player);
    if (sees) {
      // Each comes from a side of their own.
      const side = index * 2.4;
      const reach = distance(officer, player);
      if (reach <= Math.max(HOLD_AT_M, frame.standOffM ?? 0)) officer.stand(player.x, player.z, dt);
      else if (reach < 3) goTo(officer, player, mps, dt);
      else {
        const x = player.x + Math.cos(side) * BESIDE_M;
        goTo(officer, { x, z: player.z + Math.sin(side) * BESIDE_M }, mps, dt);
      }
      return;
    }
    const turn = Math.floor(timeS / SEARCH_TURN_S) * 1.7 + index * 2.4;
    const near = distance(officer, lastKnown) < SEARCH_M;
    const x = lastKnown.x + (near ? Math.cos(turn) * SEARCH_M : 0);
    const z = lastKnown.z + (near ? Math.sin(turn) * SEARCH_M : 0);
    goTo(officer, { x, z }, near ? mps * 0.5 : mps, dt);
  };

  return {
    update(frame) {
      timeS += frame.dt;
      const slots = wanted(frame);
      for (const [slot, officer] of bySlot)
        if (!slots.has(slot) || distance(officer, frame.centre) > LOST_M) drop(slot);
      // One newcomer at a time is enough.
      spawnIn -= frame.dt;
      for (const [slot, around] of spawnIn > 0 ? [] : slots) {
        if (bySlot.has(slot)) continue;
        const from = distance(around, frame.centre) > SPAWN_MOST_M ? frame.centre : around;
        spawn(slot, from, frame.player);
        spawnIn = SPAWN_EVERY_S;
        break;
      }
      list = [...bySlot.values()];
      list.forEach((officer, i) => act(officer, i, frame));
    },
    follow(officers, frame) {
      for (let i = 0; i < officers.length; i++) {
        const officer = officers[i]!;
        if (!officer.down()) act(officer, i + list.length, frame);
      }
    },
    officers: () => list,
    sees: (at, stars) =>
      list.some(
        officer =>
          !officer.down() && distance(officer, at) <= SIGHT_M[stars]! && ports.clear(officer, at),
      ),
    clearAll() {
      for (const slot of [...bySlot.keys()]) drop(slot);
      list = [];
    },
  };
}
