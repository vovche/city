// One bout on the ring of the town: lets the pure fight go on at its own sixty steps a second, draws
// both bodies between two steps, and tells the eye, the ears, the crowd and the screen what happened.
import type { FightClips } from '../fight/clips';
import { parseFightClips } from '../fight/clips';
import { createBodies, type Mark } from '../fight/body/bodies';
import { createBout } from '../fight/bout';
import type { Corner, FightEvent } from '../fight/events';
import { FPS, FRAME_S, FULL_HEALTH, type Fighter, type Orders } from '../fight/fighter';
import { createMind, type Temper } from '../fight/mind';
import { ARENA_AT, FLOOR_M, fromRing } from '../fight/place';
import type { ArenaBuild } from '../render/arena/arena-build';
import type { ArenaFans } from '../render/arena/arena-fans';
import { createSparks, sparkOf } from '../render/arena/sparks';
import { readPeopleFile } from '../render/avatars/people-assets';
import type { PlayerLook } from '../render/avatars/player-look';
import { createFighterFigure, loadFighter } from '../render/fight/fighter-figure';
import type { ArenaHud } from '../ui/arena-hud';
import { createArenaEye } from './arena-eye';
import { playStep, soundOf } from './arena-sounds';
import type { Session } from './session';

/** A slow machine shows fewer moments of the bout, never a slower bout of this many steps, 1. */
const MOST_STEPS = 6;
const GLOVES = [0xc4232b, 0x1f58b8] as const;
const SHAKE_M = { light: 0.008, heavy: 0.032, ko: 0.07, floor: 0.02 };
/** The ring is left this long after the last bell, s. */
const ENOUGH_S = 1.6;

export interface ArenaFighter {
  name: string;
  look: PlayerLook;
}

export interface ArenaStand {
  groundY: number;
  build: ArenaBuild;
  fans: ArenaFans | null;
}

export interface RunningBout {
  readonly names: readonly [string, string];
  /** Once a frame. */
  step(dt: number): void;
  /** For the tests. */
  state(): { stage: string; round: number; health: number[]; wins: number[]; phases: string[] };
  dispose(): void;
}

let clips: Promise<FightClips> | null = null;
/** The moves are read once and stay. */
export function loadFightClips(): Promise<FightClips> {
  clips ??= readPeopleFile('fight.bin').then(parseFightClips);
  clips.catch(() => (clips = null));
  return clips;
}

const bodyOf = ({ body }: PlayerLook): 'man' | 'woman' => (body === 'woman' ? 'woman' : 'man');
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

/** The fighter between two steps; a new act begins at once. */
function between(was: Fighter, now: Fighter, k: number): Fighter {
  if (was.acts !== now.acts || was.phase !== now.phase || was.move !== now.move) return now;
  const turn = Math.atan2(Math.sin(now.yaw - was.yaw), Math.cos(now.yaw - was.yaw));
  return {
    ...now,
    x: mix(was.x, now.x, k),
    y: mix(was.y, now.y, k),
    z: mix(was.z, now.z, k),
    yaw: was.yaw + turn * k,
    clipS: mix(was.clipS, now.clipS, k),
    frames: mix(was.frames, now.frames, k),
  };
}

export async function openBout(
  s: Session,
  stand: ArenaStand,
  fighters: readonly [ArenaFighter, ArenaFighter],
  temper: Temper,
  hud: ArenaHud,
  orders: () => Orders,
  onOver: (won: boolean, score: string) => void,
): Promise<RunningBout> {
  const [moves, ...bodyData] = await Promise.all([
    loadFightClips(),
    loadFighter(bodyOf(fighters[0].look)),
    loadFighter(bodyOf(fighters[1].look)),
  ]);
  const { groundY, build, fans } = stand;
  const floor = groundY + FLOOR_M;
  const ring = { ...ARENA_AT, y: floor };
  const figures = fighters.map(({ look }, i) =>
    createFighterFigure(s.scene, bodyData[i]!, look, GLOVES[i]!, ring, i),
  );
  const bout = createBout(moves);
  const bodies = createBodies(moves, [figures[0]!.bones, figures[1]!.bones]);
  const mind = createMind(1, temper, Math.floor(Math.random() * 1e9));
  const sparks = createSparks(s.scene);
  const eye = createArenaEye(s, groundY);
  bodies.onStep((_, speed) => playStep(s.audio, speed));

  let owed = 0;
  let was = bout.fighters.map(fighter => ({ ...fighter }));
  const news: FightEvent[] = [];
  let over: Corner | null = null;
  let overS = 0;
  let told = false;

  const inTown = ([x, y, z]: readonly [number, number, number]): number[] => {
    const at = fromRing(x, z);
    return [at.x, floor + y, at.z];
  };
  const turned = ([x, y, z]: readonly [number, number, number]): number[] => {
    const [sin, cos] = [Math.sin(ARENA_AT.yaw), Math.cos(ARENA_AT.yaw)];
    return [x * cos + z * sin, y, -x * sin + z * cos];
  };
  const showMark = ({ event, at, along }: Mark): void => {
    sparks.burst(sparkOf(event), inTown(at), turned(along));
  };
  const say = (event: FightEvent): void => {
    soundOf(s.audio, event);
    switch (event.type) {
      case 'hit':
        eye.shake(event.ko ? SHAKE_M.ko : event.heavy ? SHAKE_M.heavy : SHAKE_M.light);
        fans?.cheer(
          event.ko ? 1.2 : event.effect === 'reel' ? Math.min(0.6, event.row * 0.13) : 0.7,
        );
        hud.combo(event.by, event.row, event.rowDamage);
        if (event.ko) hud.word('НОКАУТ!', true);
        return;
      case 'land':
        return eye.shake(event.hard ? SHAKE_M.floor * 1.6 : SHAKE_M.floor);
      case 'round':
        bodies.reset();
        hud.combo(0, 0, 0);
        hud.combo(1, 0, 0);
        return hud.word(`РАУНД ${event.number}`, true);
      case 'fight':
        fans?.cheer(0.8);
        return hud.word('БІЙ!');
      case 'round-over': {
        const { winner, flawless, timeUp } = event;
        fans?.cheer(1.2);
        if (winner === null) return hud.word('НІЧИЯ', true);
        if (timeUp) return hud.word('ЧАС!', true, `Раунд бере ${fighters[winner].name}`);
        if (flawless) setTimeout(() => !told && hud.word('ІДЕАЛЬНО!', true), 1500);
        return;
      }
      case 'bout-over':
        over = event.winner;
        fans?.cheer(1.2);
        hud.word(over ? 'ПОРАЗКА' : 'ПЕРЕМОГА!', true, `Переміг боєць: ${fighters[over].name}`);
    }
  };

  return {
    names: [fighters[0].name, fighters[1].name],
    step(dt) {
      owed = Math.min(MOST_STEPS, owed + dt * FPS * bout.rounds.pace());
      while (owed >= 1) {
        owed--;
        was = bout.fighters.map(fighter => ({ ...fighter }));
        bout.step([orders(), mind(bout)]);
        news.push(...bout.events.splice(0));
      }
      const [a, b] = bout.fighters;
      const seen = [between(was[0]!, a, owed), between(was[1]!, b, owed)] as const;
      const events = news.splice(0);
      const marks = bodies.frame(seen, bout, events, dt);
      for (const event of events) say(event);
      for (const mark of marks) showMark(mark);
      figures.forEach((figure, i) => figure.draw(bodies.bodies[i]!));
      eye.frame(seen, bout.rounds, dt);
      build.lookFrom(eye.at.x, eye.at.z);
      fans?.frame(dt, eye.at);
      sparks.frame(dt);
      hud.state([a.health / FULL_HEALTH, b.health / FULL_HEALTH], [a.wins, b.wins], bout.rounds.leftF * FRAME_S); // prettier-ignore
      if (over === null || told || (overS += dt) < ENOUGH_S) return;
      told = true;
      onOver(over === 0, `${a.wins}:${b.wins}`);
    },
    state: () => ({
      stage: bout.rounds.stage,
      round: bout.rounds.number,
      health: bout.fighters.map(({ health }) => health),
      wins: bout.fighters.map(({ wins }) => wins),
      phases: bout.fighters.map(({ phase, move }) => (move ? `${phase}:${move}` : phase)),
    }),
    dispose() {
      told = true;
      build.lookFrom(null);
      fans?.frame(0, null);
      eye.dispose();
      sparks.dispose();
      for (const figure of figures) figure.dispose();
    },
  };
}
