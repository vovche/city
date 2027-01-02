// The sound of a hockey match, made on the spot: blades, sticks and the puck, the boards, whistles,
// the horn after a goal, an organ in the pauses, and the stands.
import type { AudioEngine } from '../audio/engine';
import { noiseBurst, tone, type Voice } from '../audio/synth';
import type { HockeyInfo, HockeyKind } from '../game/hockey';
import { standsSound } from './stadium-crowd-sound';

/** Nothing is heard from farther, m; full loudness within the second distance. */
const HEARD_M = 123;
const NEAR_M = 58;
/** A jump of the recording longer than this is not a passage of time, s. */
const JUMP_S = 0.6;
/** The note of the horn, and of the organ over its C. */
const HORN_HZ = [233, 294, 349];
const RIFF = [0, 4, 7, 12, 7, 12];

const LOUD: Partial<Record<HockeyKind, number>> = {
  ...{ slap: 1, shot: 0.7, dump: 0.55, pass: 0.35, tip: 0.3, poke: 0.25, faceoff: 0.3 },
  ...{ save: 0.5, beaten: 0.2 },
};

function crack(voice: Voice, kind: HockeyKind): void {
  if (kind === 'save') {
    noiseBurst(voice, { filter: 'lowpass', fromHz: 900, toHz: 200, seconds: 0.12, gain: 0.9 });
    return tone(voice, { fromHz: 150, toHz: 80, seconds: 0.1, gain: 0.5 });
  }
  const hard = kind === 'slap' || kind === 'shot';
  noiseBurst(voice, {
    ...{ filter: 'bandpass', q: 1.4, fromHz: hard ? 2100 : 2900, toHz: hard ? 800 : 1700 },
    ...{ seconds: hard ? 0.09 : 0.05, gain: 0.9 },
  });
  tone(voice, { type: 'triangle', fromHz: 980, toHz: 620, seconds: 0.05, gain: 0.45 });
}

function whistle(voice: Voice): void {
  for (const at of [0, 0.03]) {
    tone(voice, { type: 'triangle', fromHz: 2780, toHz: 2710, seconds: 0.42, gain: 0.2, at });
    tone(voice, { fromHz: 2950, toHz: 2890, seconds: 0.4, gain: 0.16, at });
  }
  noiseBurst(voice, { filter: 'bandpass', q: 6, fromHz: 2800, toHz: 2700, seconds: 0.4, gain: 0.3 }); // prettier-ignore
}

export function hockeyAudio(audio: AudioEngine, info: HockeyInfo) {
  const stands = standsSound(audio, 'hockey-stands');
  let previous = -1;
  let scrape = 0;
  return {
    /** `skating`: how hard the blades work on the ice, 0 … 1. */
    frame(now: number, t: number, distance: number, roar: boolean, skating: number): void {
      const step = t - previous;
      const from = previous;
      previous = t;
      if (!audio.running || audio.muted || audio.worldMuted || distance >= HEARD_M) return;
      const gain = Math.min(1, (HEARD_M - distance) / (HEARD_M - NEAR_M));
      stands(now, gain, roar);
      if (step <= 0 || step > JUMP_S) return;
      if (now > scrape && skating > 0.05) {
        scrape = now + 210 + Math.random() * 160;
        audio.play({ sound: 'hockey-blades', gain: gain * 0.26 * skating }, voice =>
          noiseBurst(voice, {
            ...{ filter: 'bandpass', q: 1.1, fromHz: 2600 + Math.random() * 1600 },
            ...{ toHz: 1300, seconds: 0.2 + Math.random() * 0.14, gain: 0.5 },
          }),
        );
      }
      for (const [at, , kind] of info.actions) {
        if (at > t) break;
        const loud = LOUD[kind];
        if (at <= from || !loud) continue;
        audio.play({ sound: 'hockey-stick', gain: gain * loud * 0.8 }, voice => crack(voice, kind));
      }
      for (const [at, , , , kind] of info.clock) {
        if (at > t) break;
        if (at <= from) continue;
        if (kind === 'whistle' || kind === 'foul')
          audio.play({ sound: 'hockey-whistle', gain: gain * 0.6 }, whistle);
        if (kind === 'goal' || kind === 'break' || kind === 'end')
          audio.play({ sound: 'hockey-horn', gain: gain * 0.7 }, voice => {
            for (const hz of HORN_HZ)
              tone(voice, { type: 'sawtooth', fromHz: hz, toHz: hz * 0.985, seconds: 2.1, gain: 0.16 }); // prettier-ignore
          });
        if (kind === 'whistle' && Math.random() < 0.6)
          audio.play({ sound: 'hockey-organ', gain: gain * 0.35 }, voice =>
            RIFF.forEach((note, i) => {
              for (const octave of [1, 2])
                tone(voice, {
                  ...{ type: 'triangle', fromHz: 262 * octave * 2 ** (note / 12) },
                  toHz: 262 * octave * 2 ** (note / 12),
                  ...{ seconds: i === RIFF.length - 1 ? 0.7 : 0.17, gain: 0.3 / octave },
                  at: 1.6 + i * 0.16 + (i === RIFF.length - 1 ? 0.12 : 0),
                });
            }),
          );
      }
    },
    /** The puck hit the boards or the glass. */
    boards(distance: number, strength: number): void {
      if (!audio.running || audio.muted || audio.worldMuted || distance >= HEARD_M) return;
      const gain = Math.min(1, (HEARD_M - distance) / (HEARD_M - NEAR_M));
      audio.play({ sound: 'hockey-boards', gain: gain * Math.min(1, strength) * 0.7 }, voice => {
        tone(voice, { fromHz: 190, toHz: 95, seconds: 0.16, gain: 0.8 });
        noiseBurst(voice, { filter: 'lowpass', fromHz: 1500, toHz: 300, seconds: 0.1, gain: 0.6 });
      });
    },
  };
}
