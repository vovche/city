import { describe, expect, test } from 'bun:test';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { AudioEngine } from '../../src/audio/engine';
import { hockeyAudio } from '../../src/app/hockey-audio';
import { hockeyWalls } from '../../src/app/hockey-walls';
import { boxDistance, type CityCollision } from '../../src/drive/city-collision';
import { hockey, type HockeyInfo, type IceMove } from '../../src/game/hockey';
import { parseCrowd, rigOf } from '../../src/render/avatars/crowd-data';
import { ROW_FLOATS } from '../../src/render/avatars/crowd-renderer';
import { BONE_FLOATS } from '../../src/render/avatars/crowd-pose';
import { BONE } from '../../src/render/avatars/people-bones';
import { createHockeyGear } from '../../src/render/hockey/gear';
import { actionsByRow, createIceMotion } from '../../src/render/hockey/ice-motion';
import { createIcePose } from '../../src/render/hockey/ice-pose';
import { createIceRig, writeIcePose } from '../../src/render/hockey/ice-rig';
import { goOn, postSpot, sit } from '../../src/render/hockey/off-ice';
import { onRink, rinkEdge } from '../../src/render/hockey/rink-shape';
import type { StadiumBuild } from '../../src/render/stadium-build';

const asset = (name: string) => Bun.file(new URL(`../../public/${name}`, import.meta.url));
const info: HockeyInfo = await asset('hockey/match.json').json();
const match = hockey(
  await asset('hockey/skaters.bin').arrayBuffer(),
  await asset('hockey/puck.bin').arrayBuffer(),
  info,
);
const still = (): IceMove => ({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0, ax: 0, az: 0 });

describe('the rink', () => {
  const TURN = 0.7;
  const [c, s] = [Math.cos(TURN), Math.sin(TURN)];
  // As a mesh turned about the upright: x to the right of its own, z across.
  const point = (x: number, z: number) => ({ x: 100 + x * c + z * s, z: 50 - x * s + z * c });
  const build = {
    mesh: { position: { x: 100, y: 0, z: 50 }, rotation: { y: TURN } },
    point,
  } as unknown as StadiumBuild;
  const boxes = new Map<number, Parameters<typeof boxDistance>[0]>();
  const collision = {
    setSolid: (id: number, box: Parameters<typeof boxDistance>[0]) => boxes.set(id, box),
    removeSolid: (id: number) => boxes.delete(id),
  } as unknown as CityCollision;
  const walls = hockeyWalls(build, collision);
  const nearest = (x: number, z: number): number => {
    const at = point(x, z);
    return Math.min(...[...boxes.values()].map(box => boxDistance(box, at.x, at.z)));
  };

  test('nobody is locked in: the walls wait until the pitch is free', () => {
    walls.keep(point(3, 4));
    expect(boxes.size).toBe(0);
    walls.keep(point(60, 4));
    expect(boxes.size).toBeGreaterThan(30);
  });

  test('the boards have no holes, the ice inside is free', () => {
    for (const { x, z } of rinkEdge(0.1)) expect(nearest(x, z)).toBeLessThan(0.15);
    for (const [x, z] of [
      [0, 0],
      [27, 0],
      [-20, 11],
      [0, -12],
    ] as const) {
      expect(onRink(x, z)).toBeTrue();
      expect(nearest(x, z)).toBeGreaterThan(0.5);
    }
    walls.remove();
    expect(boxes.size).toBe(0);
  });
});

describe('the people of the match', () => {
  test('ways beside the play end where they should, through the doors', () => {
    const at = { ...still(), x: -4.6, z: 13.5 };
    for (const post of ['bench', 'box', 'bench', 'cabin', 'bench', 'ice'] as const) {
      const to = postSpot(post, 0, 7);
      let there = false;
      for (let i = 0; i < 600 && !there; i++) there = goOn(at, to, 0, 1 / 30);
      expect(there).toBeTrue();
      expect(Math.hypot(at.x - to.x, at.z - to.z)).toBeLessThan(0.2);
    }
  });

  test('every pose of a minute of play is finite, with the skates on the ice', async () => {
    const data = await parseCrowd(
      new Uint8Array(await asset('people/crowd/crowd.bin').arrayBuffer()),
      MeshoptDecoder,
    );
    const gear = createHockeyGear(data);
    for (const role of ['skater', 'keeper', 'official'] as const)
      for (const level of gear.levels) expect(level[role].body.count).toBeGreaterThan(900);
    const rig = createIceRig(rigOf(data, gear.index));
    const actions = actionsByRow(info.actions, info.people.length);
    const out = new Float32Array(ROW_FLOATS);
    const puck = { x: 0, y: 0, z: 0, owner: -1, seen: false };
    const people = info.people.map((person, row) => ({
      ...{ pose: createIcePose(), move: still() },
      motion: createIceMotion(person, actions[row]!, () => ({ x: 0.4, z: 1, way: 0 })),
    }));
    const FRAME_S = 1 / 20;
    for (let t = 190; t < 250; t += FRAME_S) {
      match.seek(t);
      match.puck(t, puck);
      const scene = { t, dt: FRAME_S, playing: true, puck, owner: puck.owner };
      people.forEach(({ pose, move, motion }, row) => {
        if (!match.onIce(row)) return;
        motion.pose(match.move(row, t, move), row, scene, pose);
        out.fill(0);
        writeIcePose(rig, pose, out, 0);
        expect(out.every(Number.isFinite)).toBeTrue();
        // One blade at least is on the ice, and none under it; of a keeper who is down the boots lie.
        const feet = pose.skates.map(skate => skate.at[1]);
        expect(Math.min(...feet)).toBeLessThan(info.people[row]!.goalie ? 0.12 : 0.02);
        expect(Math.min(...feet)).toBeGreaterThan(-0.01);
        expect(pose.hips[1]).toBeGreaterThan(0.3);
        expect(pose.hips[1]).toBeLessThan(1.15);
        // The stick is in the hands, not in the air beside them.
        if (info.people[row]!.team === 2) return;
        const size = Math.hypot(...pose.stick.up);
        expect(size).toBeGreaterThan(0.9);
        expect(size).toBeLessThan(1.1);
      });
    }
  });

  test('on the bench the hips are on the seat and come up for a goal', () => {
    const pose = createIcePose();
    sit(pose, 1, 1, 3, 10, 0);
    expect(pose.hips[1]).toBeCloseTo(0.6, 2);
    sit(pose, 1, 1, 3, 10, 1);
    expect(pose.hips[1]).toBeGreaterThan(1);
    expect(BONE_FLOATS * (BONE.head + 1)).toBeLessThan(ROW_FLOATS);
  });
});

test('whistles, sticks and the horn sound at their moments, and far away nothing does', () => {
  const played: string[] = [];
  const engine = {
    ...{ running: true, muted: false, worldMuted: false },
    play: ({ sound }: { sound: string }) => played.push(sound) > 0,
  } as unknown as AudioEngine;
  const goal = info.clock.find(([, , , , kind]) => kind === 'goal')![0];
  const run = (distance: number): string[] => {
    played.length = 0;
    const audio = hockeyAudio(engine, info);
    for (let t = goal - 20; t < goal + 3; t += 0.1) audio.frame(t * 1000, t, distance, false, 0.6);
    return [...new Set(played)].sort();
  };
  expect(run(20)).toEqual(['hockey-blades', 'hockey-horn', 'hockey-stands', 'hockey-stick']);
  expect(run(200)).toEqual([]);
});
