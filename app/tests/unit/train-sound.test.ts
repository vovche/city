import { afterEach, describe, expect, test } from 'bun:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import type { Session } from '../../src/app/session';
import { createTrainSound } from '../../src/app/train-sound';
import {
  hornPosts,
  nearestOnTrain,
  passedPost,
  TRAIN_CARRY,
  trainMix,
} from '../../src/audio/train-mix';
import { bellSamples, dieselSamples, rollingSamples } from '../../src/audio/train-voices';
import { createCrossingDynamics, parseCrossingManifest } from '../../src/drive/crossing-dynamics';
import { output } from './audio-output';

const ground = (x: number, z = 0) => ({ x, y: 0, z });
const EAR = ground(0);

describe('the way of the sound', () => {
  test('a train is quiet far off, grows all the way and has no edge', () => {
    const at = (m: number) => trainMix(ground(m), EAR, undefined, 'open', TRAIN_CARRY)?.gain ?? 0;
    expect(at(TRAIN_CARRY.reachM)).toBe(0);
    expect(at(TRAIN_CARRY.reachM - 1)).toBeLessThan(0.001);
    for (let m = 5; m < 520; m += 5) expect(at(m)).toBeLessThanOrEqual(at(m - 5));
    // Audible before the barriers close at 250 m, but well under a passing train.
    expect(at(300)).toBeGreaterThan(0.08);
    expect(at(300)).toBeLessThan(at(10) / 5);
  });

  test('it comes from its own side, and duller through a car and a wall', () => {
    const right = [1, 0, 0];
    const mix = (x: number, shelter: 'open' | 'car' | 'indoor') =>
      trainMix(ground(x), EAR, right, shelter, TRAIN_CARRY)!;
    expect(mix(80, 'open').pan).toBeGreaterThan(0.8);
    expect(mix(-80, 'open').pan).toBeLessThan(-0.8);
    expect(Math.abs(mix(1, 'open').pan)).toBeLessThan(0.1);
    const [open, car, indoor] = (['open', 'car', 'indoor'] as const).map(s => mix(40, s));
    expect(car!.gain).toBeLessThan(open!.gain);
    expect(indoor!.gain).toBeLessThan(car!.gain);
    expect(car!.lowpassHz).toBeLessThan(open!.lowpassHz);
    expect(indoor!.lowpassHz).toBeLessThan(car!.lowpassHz);
  });

  test('the wheels are heard from the nearest carriage', () => {
    const near = nearestOnTrain(ground(0, 0), ground(90, 0), ground(40, 5), ground(0));
    expect(near).toEqual(ground(40, 0));
    expect(nearestOnTrain(ground(0), ground(90), ground(-30), ground(0)).x).toBe(0);
  });

  test('one horn before a crossing, and one for a pair close together', () => {
    expect(hornPosts([3068, 294, 2891], 1)).toEqual([114, 2711]);
    expect(hornPosts([3068, 294, 2891], -1)).toEqual([3248, 474]);
    expect(passedPost([114], 113, 114.4)).toBeTrue();
    expect(passedPost([114], 114.4, 115.8)).toBeFalse();
    expect(passedPost([114], 114.4, 113)).toBeTrue();
    // Joining a room half an hour in must not blow every horn on the way.
    expect(passedPost([114], 0, 2000)).toBeFalse();
  });
});

test('the made loops are audible, never clip and close without a click', () => {
  for (const data of [rollingSamples(), dieselSamples(), bellSamples()]) {
    let peak = 0;
    let step = 0;
    for (let i = 0; i < data.length; i++) {
      peak = Math.max(peak, Math.abs(data[i]!));
      if (i > 0) step = Math.max(step, Math.abs(data[i]! - data[i - 1]!));
    }
    expect(peak).toBeGreaterThan(0.15);
    expect(peak).toBeLessThanOrEqual(1);
    expect(Math.abs(data[0]! - data.at(-1)!)).toBeLessThanOrEqual(step);
  }
});

const disposals: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposals.splice(0)) dispose();
});

/** A straight line of 3 km with a crossing in the middle, and a listener beside it. */
function line() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  disposals.push(() => {
    scene.dispose();
    engine.dispose();
  });
  const crossings = createCrossingDynamics(
    scene,
    parseCrossingManifest({
      format: 'bell-okhtyrka-crossings',
      version: 1,
      crossings: [
        {
          id: 'only',
          centre: [1500, 0],
          road: [0, 1],
          rail: [1, 0],
          barriers: [{ x: 1505, z: -6, y: 1, angle: -Math.PI / 2, length: 5 }],
          signals: [{ x: 1508, z: -9, y: 3, angle: Math.PI }],
        },
      ],
      rails: [
        {
          id: 'main',
          points: [
            [0, 0, 0],
            [1500, 0, 0],
            [3000, 0, 0],
          ],
        },
      ],
    })!,
  );
  const out = output();
  const horns: number[] = [];
  const play = out.audio.play;
  const audio = Object.assign(out.audio, {
    running: true,
    // The fake context has no oscillators: the horn is only counted here.
    play: ((request, render) => {
      if (request.sound !== 'train-horn') return play(request, render);
      horns.push(crossings.debug.state().train.arc);
      return true;
    }) as typeof play,
  });
  Object.assign(out.ctx, {
    createBuffer: () => ({ copyToChannel() {} }),
  });
  const current = { x: 1500, y: 0, z: 12 };
  const s = {
    audio,
    crossings,
    current,
    walk: true,
    scene: {},
    site: null,
    onDispose() {},
  } as unknown as Session;
  const sound = createTrainSound(s);
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 10; i++) {
      out.ctx.currentTime += 0.1;
      crossings.update(0.1);
      sound(0.1);
    }
  };
  const live = () => out.sources.filter(src => src.stopAt > out.ctx.currentTime + 1).length;
  return { ...out, audio, s, crossings, current, horns, run, sound, live };
}

describe('at a crossing', () => {
  test('wheels first, then the bell and one horn, then silence', () => {
    const { crossings, run, sounds, horns, live, sources } = line();
    crossings.debug.setTrainArc(1500 - 600, 1);
    run(2);
    expect(sounds).toEqual([]);
    run(8);
    expect(sounds).toEqual(['train', 'train-diesel']);
    expect(crossings.isClosed('only')).toBeFalse();
    // 250 m before the crossing it closes and rings, with the train 18 s away.
    run(22);
    expect(sounds).toEqual(['train', 'train-diesel', 'crossing-bell']);
    expect(horns).toHaveLength(1);
    expect(horns[0]).toBeGreaterThan(1319);
    expect(horns[0]).toBeLessThan(1323);
    expect(live()).toBe(3);
    // The tail is past and the arms go up: only the wheels remain.
    run(25);
    expect(crossings.debug.state().crossings[0]!.closed).toBeFalse();
    expect(live()).toBe(2);
    run(40);
    expect(live()).toBe(0);
    expect(horns).toHaveLength(1);
    expect(sources).toHaveLength(3);
  });

  test('nothing sounds when muted, far away or over a sleeping device', () => {
    const { crossings, run, sounds, live, audio, current } = line();
    audio.muted = true;
    crossings.debug.setTrainArc(1400, 1);
    run(1);
    expect(sounds).toEqual([]);
    audio.muted = false;
    audio.running = false;
    run(1);
    expect(sounds).toEqual([]);
    audio.running = true;
    run(1);
    expect(live()).toBe(3);
    audio.muted = true;
    run(1);
    expect(live()).toBe(0);
    audio.muted = false;
    current.z = 900;
    run(1);
    expect(live()).toBe(0);
    current.z = 12;
    crossings.debug.pause(true);
    run(1);
    // The bell rings for a closed crossing even when the train has stopped on it; its diesel idles.
    expect(live()).toBe(2);
  });

  test('a frozen city lets the loops fade by themselves', () => {
    const { crossings, run, sound, ctx, live } = line();
    crossings.debug.setTrainArc(1400, 1);
    run(1);
    expect(live()).toBe(3);
    for (let i = 0; i < 20; i++) {
      ctx.currentTime += 0.1;
      sound(0);
    }
    expect(live()).toBe(0);
  });
});
