// Everybody of a hockey match drawn as one crowd: who is on the ice skates by the recording, the
// others sit on the benches, serve penalties or change in the cabins (game/hockey-rota.ts).
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { HockeyInfo, HockeyReplay, IceMove, PuckSpot } from '../game/hockey';
import { hockeyRota, type HockeyPost } from '../game/hockey-rota';
import { createNearSteps } from '../render/avatars/crowd-near';
import { rigOf, type CrowdData } from '../render/avatars/crowd-data';
import { createCrowdRenderer, ROW_FLOATS } from '../render/avatars/crowd-renderer';
import { PATTERN } from '../render/avatars/crowd-pattern';
import { readPeopleFile } from '../render/avatars/people-assets';
import { createHockeyGear, type HockeyPieces } from '../render/hockey/gear';
import { actionsByRow, createIceMotion, type Contact } from '../render/hockey/ice-motion';
import { createIcePose } from '../render/hockey/ice-pose';
import { createIceRig, writeIcePose } from '../render/hockey/ice-rig';
import { goOn, postSpot, sit } from '../render/hockey/off-ice';
import { ICE_Y } from '../render/hockey/rink-shape';
import { toward } from '../render/hockey/stride';
import type { StadiumBuild } from '../render/stadium-build';
import type { Session } from './session';

const PALETTE = 40;
const COMMON: Record<number, number> = {
  ...{ 3: 0x1b1d22, 6: 0xe9c46a, 10: 0xc8706a, 19: 0xf4f4f4, 27: 0x3a3d44, 28: 0xf0f0f0 },
  ...{ 36: 0xbfe0f0, 37: 0x280000 },
};
/** What the hosts, the guests and the officials wear, by the slots of render/hockey/gear.ts. */
const KITS: readonly Record<number, number>[] = [
  {
    ...{ 1: 0x1f5fb8, 2: 0x14284f, 5: 0x14284f, 7: 0x1f5fb8, 8: 0x1f5fb8, 18: 0x14284f },
    ...{ 25: 0xf6f6f6, 26: 0xf6f6f6, 30: 0xf6f6f6, 31: 0xf6f6f6, 32: 0xf6f6f6, 33: 0x1f5fb8 },
  },
  {
    ...{ 1: 0xc92a35, 2: 0x2a1418, 5: 0xf6f6f6, 7: 0xc92a35, 8: 0xc92a35, 18: 0x2a1418 },
    ...{ 25: 0xf6f6f6, 26: 0xf6f6f6, 30: 0xf6f6f6, 31: 0x2a1418, 32: 0xf6f6f6, 33: 0xc92a35 },
  },
  { 1: 0xf6f6f6, 2: 0x15161a, 5: 0x15161a, 18: 0x15161a, 32: 0x15161a },
];
const PATTERNS = [PATTERN.hockeyHome, PATTERN.hockeyAway, PATTERN.official] as const;
const SKINS = [0xe8b996, 0xf0c8a8, 0xd9a47e, 0xc98f68];
const HAIRS = [0x4a3020, 0x2a1c14, 0x8a6238, 0x6b4a2c, 0xb08850];
const EYES = [0x4a2f1c, 0x3d6b8c, 0x5a7050];
/** Goalkeepers have no number in the recording. */
const KEEPER_NUMBER = 1;
const HEIGHTS_M = [1.8, 1.84, 1.88, 1.92];
const SHAPE_M = 1.78;
/** A longer step of the recording is a jump, not a passage of time, s. */
const JUMP_S = 1;
/** Sitting down and getting up, s. */
const SEAT_S = 0.22;
/** A team stands up for its goal for so long, s. */
const JOY_S = 9;
const PUCK_WAY_S = 0.2;
/** A skate brakes so hard that snow flies. */
const SNOW_FROM = 0.25;
/** A door opens for whoever is so near; those who sit beside it are farther, m. */
const DOOR_X_M = 1;
const DOOR_Z_M = 0.9;

const still = (): IceMove => ({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0, ax: 0, az: 0 });

export interface TeamFrame {
  /** Second of the recording; it goes on after its end. */
  t: number;
  dt: number;
  playing: boolean;
  puck: PuckSpot;
  /** Draw those on the ice in full detail. */
  near: boolean;
  jump: boolean;
}

export function createHockeyTeam(
  s: Session,
  build: StadiumBuild,
  data: CrowdData,
  info: HockeyInfo,
  match: HockeyReplay,
  spray: (x: number, z: number, vx: number, vz: number, strength: number) => void,
  signal: AbortSignal,
) {
  const gear = createHockeyGear(data);
  const count = info.people.length;
  const crowd = createCrowdRenderer(s.scene, data, { name: 'ped-crowd-hockey', rows: count });
  const rig = createIceRig(rigOf(data, gear.index));
  const rota = hockeyRota(info, (row, t) => {
    match.seek(t);
    return match.onIce(row);
  });
  let unpack: (() => boolean) | undefined;
  let detailed = false;
  void readPeopleFile('crowd/crowd-near.bin')
    .then(file => {
      if (!signal.aborted)
        unpack = createNearSteps(data, file, MeshoptDecoder, crowd.uploadGeometry);
    })
    .catch(error => console.warn('Hockey detail:', error));

  const from: PuckSpot = { x: 0, y: 0, z: 0, owner: -1, seen: false };
  const on: PuckSpot = { ...from };
  const then = still();
  /** Where the puck is met at a moment and where it goes, as the person sees it then. */
  const meet =
    (row: number) =>
    (t: number): Contact => {
      match.seek(t);
      match.move(row, t, then);
      match.puck(t, from);
      match.puck(t + PUCK_WAY_S, on);
      const [dx, dz] = [from.x - then.x, from.z - then.z];
      const [c, sin] = [Math.cos(then.yaw), Math.sin(then.yaw)];
      const way = Math.atan2(on.x - from.x, on.z - from.z) - then.yaw;
      return {
        x: dx * c - dz * sin,
        z: dx * sin + dz * c,
        way: way - 2 * Math.PI * Math.round(way / (2 * Math.PI)),
      };
    };

  const actions = actionsByRow(info.actions, count);
  const people = info.people.map((person, row) => {
    const { team, number, goalie } = person;
    const palette = new Array<number>(PALETTE).fill(0xffffff);
    Object.assign(palette, COMMON, KITS[team]);
    palette[0] = SKINS[(row * 7) % SKINS.length]!;
    palette[4] = HAIRS[(row * 3) % HAIRS.length]!;
    palette[9] = EYES[row % EYES.length]!;
    const figure = team < 2 ? (goalie ? KEEPER_NUMBER : number) : 0;
    crowd.setLook(
      row,
      {
        palette,
        pattern: PATTERNS[team]! + figure,
        patternColor: team === 2 ? 0x111111 : 0xffffff,
      },
      gear.shape,
    );
    const pose = createIcePose();
    pose.scale = HEIGHTS_M[(row * 5) % HEIGHTS_M.length]! / SHAPE_M;
    return {
      ...{ person, pose, move: still(), post: 'cabin' as HockeyPost, seat: 0, shown: false },
      ...{ place: rota.place(row), motion: createIceMotion(person, actions[row]!, meet(row)) },
    };
  });

  const roles = (pieces: HockeyPieces, row: number) => {
    const { team, goalie, left } = people[row]!.person;
    const role = pieces[team === 2 ? 'official' : goalie ? 'keeper' : 'skater'];
    return [role.body, left ? role.left : role.right, role.head, role.hair];
  };
  const list = (): void => {
    const [near, far] = gear.levels;
    crowd.beginList();
    people.forEach(({ shown, post }, row) => {
      if (!shown) return;
      // Nobody looks at the bench so closely that it is worth the geometry.
      for (const piece of roles(detailed && post === 'ice' ? near! : far!, row))
        crowd.add(piece, row);
    });
    crowd.endList();
  };

  const turn = build.mesh.rotation.y;
  const floor = build.mesh.position.y + ICE_Y;
  const material = crowd.mesh.material as StandardMaterial;
  const joyOf = (team: number, t: number): number =>
    info.goals.some(goal => goal.team === team && t > goal.t + 0.4 && t < goal.t + JOY_S) ? 1 : 0;

  return {
    mesh: crowd.mesh,
    /** Where somebody is now, m of the rink. */
    at: (row: number): Readonly<IceMove> => people[row]!.move,
    /** Whether somebody off the ice goes through a door here. */
    through: (x: number, z: number): boolean =>
      people.some(
        ({ shown, move }) =>
          shown && Math.abs(move.x - x) < DOOR_X_M && Math.abs(move.z - z) < DOOR_Z_M,
      ),
    /** How hard everybody skates, 0 … 1, for the sound. */
    effort: (): number =>
      people.reduce(
        (sum, { post, motion }) => sum + (post === 'ice' ? Math.min(1, motion.strider.speed / 7) : 0), // prettier-ignore
        0,
      ) / 8,
    setLamp(lamp: number): void {
      material.emissiveColor.setAll(lamp);
    },
    frame({ t, dt, playing, puck, near, jump }: TeamFrame): void {
      if (unpack && unpack()) {
        unpack = undefined;
        gear.nearReady();
      }
      let changed = false;
      const detail = near && !!data.nearReady && !unpack;
      if (detail !== detailed) {
        detailed = detail;
        changed = true;
      }
      const scene = { t, dt, playing, puck, owner: puck.owner };
      const posts = people.map((_, row) => rota.post(row, t));
      const called = people.map((_, row) => posts[row] === 'bench' && rota.called(row, t));
      const joy = [joyOf(0, t), joyOf(1, t)];
      match.seek(t);
      people.forEach((one, row) => {
        const { person, pose, move, motion, place } = one;
        const post = posts[row]!;
        const team = person.team;
        let sitting = false;
        let shown = true;
        if (post === 'ice') match.move(row, t, move);
        else {
          const to = postSpot(called[row] ? 'ice' : post, team, place);
          if (jump) Object.assign(move, still(), to, { yaw: to.z > 0 ? Math.PI : 0 });
          const there = goOn(move, to, team, dt);
          sitting = there && (post === 'bench' || post === 'box') && !called[row];
          shown = !(there && post === 'cabin');
        }
        if (shown !== one.shown || post !== one.post) changed = true;
        one.shown = shown;
        one.post = post;
        one.seat += ((sitting ? 1 : 0) - one.seat) * (jump ? 1 : toward(dt, SEAT_S));
        if (!shown) return crowd.setGround(row, 0, floor, 0, 0);
        motion.pose(move, row, post === 'ice' ? scene : { ...scene, playing: false }, pose);
        if (one.seat > 0.01)
          sit(pose, one.seat, person.left ? 1 : -1, row, t, sitting ? (joy[team] ?? 0) : 0);
        const { snow } = motion.strider;
        if (post === 'ice' && snow > SNOW_FROM && dt > 0)
          spray(move.x, move.z, move.vx, move.vz, snow);
        const at = build.point(move.x, move.z);
        pose.x = at.x;
        pose.z = at.z;
        pose.y = floor;
        pose.yaw = move.yaw + turn;
        writeIcePose(rig, pose, crowd.rows, row * ROW_FLOATS);
        crowd.setGround(row, at.x, floor + 0.012, at.z, 0.42);
      });
      if (changed) list();
      crowd.uploadRows(0, count);
      crowd.shadows.setSun(s.lighting.sun.direction, s.params.time === 'day' ? 1 : 0.4);
      crowd.shadows.setRows(count);
      crowd.shadows.setEye(s.scene.activeCamera!.globalPosition);
    },
    isJump: (step: number): boolean => step < 0 || step > JUMP_S,
    dispose: () => crowd.dispose(),
  };
}
