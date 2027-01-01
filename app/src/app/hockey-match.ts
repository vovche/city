// The hockey of the stadium while it is winter: the rink on the pitch and the recorded match on it.
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { attackOf, hockey, hockeyClock, type HockeyInfo, type PuckSpot } from '../game/hockey';
import type { Goal } from '../game/goal-shot';
import { parseCrowd } from '../render/avatars/crowd-data';
import { readPeopleFile } from '../render/avatars/people-assets';
import { loadClips } from '../render/avatars/people-motion';
import {
  createGoalLamps,
  createIceMachine,
  createPuck,
  createSpray,
} from '../render/hockey/ice-things';
import { createRink } from '../render/hockey/rink';
import { onRink, TERRACE, terraceTop } from '../render/hockey/rink-shape';
import { rinkSigns, TEAMS } from '../render/hockey/rink-signs';
import { stadiumBuild } from '../render/stadium-build';
import { stadiumFans, standPlaces, type FanPlace } from '../render/stadium-fans';
import { hockeyAudio } from './hockey-audio';
import { hockeyDirector } from './hockey-director';
import { createHockeyTeam } from './hockey-team';
import { hockeyWalls } from './hockey-walls';
import type { Session } from './session';

/** Everybody on the ice is drawn in full within this distance, m. */
const NEAR_M = 48;
/** A match is as long as this, s; the recording is a little shorter. */
const CYCLE_S = 5400;
/** The stands roar at a shot, longer at a goal, s. */
const ROAR = { before: 0.6, chance: 2.5, goal: 11 } as const;
const LAMP_S = 6;
/** In the far stands some seats are empty: the best ones are by the ice. */
const FULL = (i: number): boolean => (i * 7) % 10 < 6;
const SEAT_M = 1.05;
/** The puck hits the boards when its way turns so much next to them, m/s. */
const KNOCK_MPS = 5;
const EDGE_M = 0.22;
/** The stands get less of the light of the masts than the ice. */
const FANS_SHARE = 0.55;

function terracePlaces(): FanPlace[] {
  const places: FanPlace[] = [];
  const across = Math.floor((2 * TERRACE.half - 1) / SEAT_M);
  for (const side of [-1, 1])
    for (let r = 0; r < TERRACE.rows; r++)
      for (let i = 0; i < across; i++)
        if ((i * 5 + r * 3 + side) % 9)
          places.push({
            x: (i - (across - 1) / 2) * SEAT_M,
            y: terraceTop(r) + 0.02,
            z: side * (TERRACE.from + r * TERRACE.step),
            side,
          });
  return places;
}

export async function loadHockey(s: Session, goal: Goal, signal: AbortSignal) {
  const load = (name: string) => fetch(`/hockey/${name}`, { signal });
  const [skaters, track, info, data, clips] = await Promise.all([
    load('skaters.bin').then(r => r.arrayBuffer()),
    load('puck.bin').then(r => r.arrayBuffer()),
    load('match.json').then(r => r.json() as Promise<HockeyInfo>),
    readPeopleFile('crowd/crowd.bin').then(file => parseCrowd(file, MeshoptDecoder)),
    loadClips(),
  ]);
  if (signal.aborted) return;
  const match = hockey(skaters, track, info);
  const build = stadiumBuild(s.scene, goal, (x, z) => s.collision?.heightAt(x, z) ?? goal.y, true);
  const signs = rinkSigns(build);
  const rink = createRink(build, signs.ads);
  const spray = createSpray(build.mesh);
  const disc = createPuck(build.mesh);
  const lamps = createGoalLamps(build.mesh);
  const machine = createIceMachine(build.mesh);
  const walls = hockeyWalls(build, s.collision);
  // The fans share the crowd data, so they are drawn before the gear is added to it.
  const places = [...standPlaces(build).filter((_, i) => FULL(i)), ...terracePlaces()];
  const colors = TEAMS.map(({ color }) => parseInt(color.slice(1), 16)) as [number, number];
  const fans = stadiumFans(build, data, clips, places, [colors[1], colors[0]]);
  const team = createHockeyTeam(s, build, data, info, match, spray.throw, signal);
  const show = hockeyDirector(s, build, info);
  const audio = hockeyAudio(s.audio, info);
  const puck: PuckSpot = { x: 0, y: 0, z: 0, owner: -1, seen: false };
  const before = { x: 0, z: 0, vx: 0, vz: 0 };
  let lamp = -1;
  let lastMs = 0;
  let lastT = -Infinity;

  function knock(dt: number, distance: number): void {
    const [vx, vz] = [(puck.x - before.x) / dt, (puck.z - before.z) / dt];
    const turned = Math.hypot(vx - before.vx, vz - before.vz);
    if (puck.seen && turned > KNOCK_MPS && !onRink(puck.x, puck.z, -EDGE_M))
      audio.boards(distance, turned / 20);
    Object.assign(before, { x: puck.x, z: puck.z, vx, vz });
  }

  return {
    frame(now: number): void {
      const camera = s.scene.activeCamera!.globalPosition;
      const { x, y, z } = build.mesh.position;
      const distance = Math.hypot(camera.x - x, camera.y - y, camera.z - z);
      const { t, over, cut } = show.time(now, distance);
      const real = Math.min(0.1, Math.max(0, (now - lastMs) / 1000));
      lastMs = now;
      const jump = team.isJump(t - lastT);
      const dt = jump ? 0 : over ? real : Math.min(0.1, t - lastT);
      lastT = t;
      // After the end the teams go to change while the recording stands still.
      const wall = (now / 1000) % CYCLE_S;
      const clock = hockeyClock(info, t);
      match.seek(t);
      match.puck(t, puck);
      if (over) puck.seen = false;
      if (dt > 0) knock(dt, distance);
      const playing = clock.kind === 'play';
      team.frame({
        ...{ t: over ? wall : t, dt, playing, puck, jump },
        near: cut || distance < NEAR_M,
      });
      disc.show(puck, t);
      spray.step(real);
      rink.doors(real, team.through);
      const shot = info.cuts.find(
        c => t > c.t - ROAR.before && t < c.t + (c.goal ? ROAR.goal : ROAR.chance),
      );
      fans.frame(now, !!shot);
      if (!over) audio.frame(now, t, distance, !!shot, team.effort());
      const scored = info.goals.find(g => t > g.t && t < g.t + LAMP_S);
      lamps.light(scored ? attackOf(scored.team, clock.period) : 0, t);
      const pause = clock.kind === 'break' || clock.kind === 'end';
      const next = info.clock.find(c => c[0] > t)?.[0] ?? CYCLE_S;
      machine.show(pause ? (over ? wall : t) - clock.from : null, next - clock.from);
      const inBox = [0, 1].map(
        side => info.boxes.filter(([row, from, to]) => info.people[row]!.team === side && t >= from && t < to).length, // prettier-ignore
      );
      signs.show({
        ...clock,
        label: cut ? 'ПОВТОР' : '',
        skaters: [5 - inBox[0]!, 5 - inBox[1]!],
      });
      rink.setTime(s.params.time);
      if (lamp !== rink.people()) {
        lamp = rink.people();
        team.setLamp(lamp);
        fans.setLamp(lamp * FANS_SHARE);
      }
      walls.keep(s.current);
      show.aim(puck, team.at(info.cuts.findLast(c => c.t <= t + 3)?.row ?? 0), real);
    },
    dispose(): void {
      show.dispose();
      walls.remove();
      machine.dispose();
      lamps.dispose();
      disc.dispose();
      spray.dispose();
      fans.dispose();
      team.dispose();
      rink.dispose();
      build.dispose();
    },
  };
}
