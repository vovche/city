// Clips, the motion of the player and what passers-by do while they stand.
import { beforeAll, describe, expect, test } from 'bun:test';
import { resolve } from 'node:path';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { parseCrowd, rigOf } from '../../src/render/avatars/crowd-data';
import {
  createCrowdPose,
  createCrowdRig,
  type CrowdRig,
} from '../../src/render/avatars/crowd-pose';
import {
  addClip,
  addMoves,
  beginMix,
  clipPlace,
  createClipMix,
  endMix,
  hasClip,
  parseClips,
  type ClipName,
  type PeopleClips,
} from '../../src/render/avatars/people-clips';
import { JUMP_CLIP } from '../../src/render/avatars/player-jump';
import { createPlayerMotion, type PlayerStep } from '../../src/render/avatars/player-motion';
import { DOWN_S, RUN_OVER_S } from '../../src/drive/run-over';
import { EMOTES } from '../../src/ui/emotes-panel';
import { actOf, stepAct, type Standing } from '../../src/render/pedestrian-acts';

const PEOPLE = resolve(import.meta.dir, '../../public/people');
const read = (path: string): Promise<Uint8Array> => Bun.file(resolve(PEOPLE, path)).bytes();
const DT = 1 / 60;

let clips: PeopleClips;
let rig: CrowdRig;
beforeAll(async () => {
  clips = parseClips(await read('clips.bin'));
  addMoves(clips, parseClips(await read('moves.bin')));
  rig = createCrowdRig(
    rigOf(await parseCrowd(await read('player/youth.bin'), MeshoptDecoder), 0),
    clips,
  );
});

describe('clips', () => {
  test('are whole turns at any time, and loops close', () => {
    const at = (name: ClipName, timeS: number): Float32Array => {
      const mix = createClipMix();
      beginMix(mix);
      addClip(mix, clips, name, timeS, 1);
      endMix(mix);
      return mix.turns;
    };
    for (const name of Object.keys(clips.clips) as ClipName[]) {
      const { durationS, loop } = clips.clips[name];
      for (const share of [0, 0.37, 0.99]) {
        const turns = at(name, durationS * share);
        for (let i = 0; i < turns.length; i += 4)
          expect(Math.hypot(...turns.subarray(i, i + 4))).toBeCloseTo(1, 4);
      }
      if (!loop) continue;
      const [first, last] = [at(name, 0), at(name, durationS - 1e-4)];
      for (let i = 0; i < first.length; i += 4) {
        let dot = 0;
        for (let k = 0; k < 4; k++) dot += first[i + k]! * last[i + k]!;
        expect(Math.abs(dot)).toBeGreaterThan(0.98);
      }
    }
  });
});

test('the falls after a car end lying on the ground, and the way up ends standing', () => {
  for (const name of ['hit_back', 'hit_front'] as const) {
    expect(clips.clips[name].durationS).toBeCloseTo(RUN_OVER_S, 3);
    // The pelvis, in hip heights under its standing height.
    expect(clipPlace(clips, name, 0).y).toBeGreaterThan(-0.2);
    expect(clipPlace(clips, name, DOWN_S).y).toBeLessThan(-0.7);
    expect(clipPlace(clips, name, RUN_OVER_S).y).toBeGreaterThan(-0.15);
  }
});

test('every move of the panel has its clip', () => {
  expect(EMOTES.filter(({ clip }) => !hasClip(clips, clip))).toEqual([]);
  expect(new Set(EMOTES.map(({ name }) => name)).size).toBe(EMOTES.length);
});

describe('the own body', () => {
  const play = (seconds: number, speed: number, airborne = false, state = start()) => {
    for (let t = 0; t < seconds; t += DT) {
      state.pose.y = 0;
      state.motion.step(rig, state.pose, { dt: DT, metres: speed * DT, airborne });
    }
    return state;
  };
  const start = () => ({ pose: createCrowdPose(), motion: createPlayerMotion() });

  test('stands, walks and runs by its speed', () => {
    expect(play(1, 0).pose).toMatchObject({ walk: 0, run: 0 });
    const slow = play(1, 1.2).pose;
    expect(slow.walk).toBeGreaterThan(0.95);
    expect(slow.run).toBeLessThan(0.05);
    expect(play(1, 7).pose.run).toBeGreaterThan(0.95);
  });
  const jump = (step: Partial<PlayerStep>, seconds: number, state: ReturnType<typeof start>) => {
    for (let t = 0; t < seconds; t += DT) {
      state.pose.y = 0;
      state.motion.step(rig, state.pose, { dt: DT, metres: 0, airborne: false, ...step });
    }
  };
  test('gathers, flies through the clip as the walker rises and falls, and lands in the knees', () => {
    const state = play(1, 0);
    const { pose } = state;
    jump({ windup: true }, 0.1, state);
    expect(pose.act).toBe('jump');
    expect(pose.actS).toBeGreaterThan(JUMP_CLIP.stand);
    expect(pose.actS).toBeLessThanOrEqual(JUMP_CLIP.off);
    const seen: number[] = [];
    for (const vy of [3.5, 2, 0, -2, -3.5]) {
      jump({ airborne: true, vy }, 0.08, state);
      seen.push(pose.actS);
    }
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen[4]).toBeLessThan(JUMP_CLIP.touch + 0.05);
    expect(pose.actWeight).toBe(1);
    jump({}, 0.15, state);
    expect(pose.actS).toBeGreaterThan(JUMP_CLIP.touch - 0.01);
    jump({}, 1.2, state);
    expect(pose.actWeight).toBe(0);
    expect(pose.tuck).toBe(0);
  });
  test('leaps from a run with the legs apart instead', () => {
    const state = play(1, 7);
    jump({ airborne: true, vy: 2, metres: 7 * DT }, 0.2, state);
    expect(state.pose.act === 'jump' && state.pose.actWeight > 0.1).toBe(false);
    expect(state.pose.run).toBeGreaterThan(0.9);
    expect(state.pose.tuck).toBeGreaterThan(0);
  });
  test('shows a move once, holds a dance until the first step, and obeys a scene', () => {
    const state = play(0.5, 0);
    state.motion.act('jab', { firm: true });
    play(0.2, 0, false, state);
    expect(state.pose).toMatchObject({ act: 'jab' });
    play(0.8, 0, false, state);
    expect(state.motion.playing()).toBeNull();
    state.motion.act('dance_salsa', { hold: true });
    play(9, 0, false, state);
    expect(state.motion.playing()).toBe('dance_salsa');
    play(0.3, 4, false, state);
    expect(state.motion.playing()).toBeNull();
    state.motion.hold({ clip: 'car_enter', timeS: 1.5 });
    play(DT, 0, false, state);
    expect(state.pose).toMatchObject({ act: 'car_enter', actS: 1.5, actWeight: 1 });
  });
  test('does something after standing for a while, and stops when it walks', () => {
    const state = play(12.5, 0);
    expect(state.pose.actWeight).toBeGreaterThan(0.5);
    play(0.6, 4, false, state);
    expect(state.pose.actWeight).toBe(0);
  });
});

describe('passers-by', () => {
  const someone: Standing = {
    id: 4,
    category: 'woman',
    habit: 'plain',
    still: true,
    talksTo: null,
    waving: false,
    timeS: 0,
  };
  test('one of two talks while the other listens', () => {
    const speaking = new Set(['talk', 'shrug', 'point']);
    const turns = { a: 0, b: 0 };
    for (let timeS = 1; timeS < 130; timeS += 5.5) {
      const a = speaking.has(actOf({ ...someone, id: 4, talksTo: 9, timeS }) ?? '');
      const b = speaking.has(actOf({ ...someone, id: 9, talksTo: 4, timeS }) ?? '');
      expect(a).not.toBe(b);
      turns[a ? 'a' : 'b']++;
    }
    expect(Math.min(turns.a, turns.b)).toBeGreaterThan(3);
  });
  test('only children with free hands dance, nobody does it walking', () => {
    const seen = (who: Partial<Standing>) => {
      const acts = new Set<ClipName | null>();
      for (let id = 1; id < 40; id++)
        for (let timeS = 0; timeS < 130; timeS += 5.5)
          acts.add(actOf({ ...someone, ...who, id, timeS }));
      return acts;
    };
    expect(seen({ category: 'girl' })).toContain('dance_chicken');
    expect(seen({ category: 'oldMan' })).not.toContain('dance_chicken');
    expect(seen({ category: 'girl', habit: 'phone' })).not.toContain('jumping_jacks');
    expect([...seen({ category: 'girl', still: false })]).toEqual([null]);
  });
  test('a new gesture waits until the old one has faded', () => {
    const pose = createCrowdPose();
    for (let t = 0; t < 1; t += DT) stepAct(pose, 'think', clips, DT);
    expect(pose).toMatchObject({ act: 'think', actWeight: 1 });
    stepAct(pose, 'nod_yes', clips, DT);
    expect(pose.act).toBe('think');
    for (let t = 0; t < 1; t += DT) stepAct(pose, 'nod_yes', clips, DT);
    expect(pose.act).toBe('nod_yes');
  });
});
