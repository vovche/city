// A bout by ear: gloves, guards, the floor, the ropes, the bell and the crowd; all made on the spot.
import type { AudioEngine } from '../audio/engine';
import { noiseBurst, tone } from '../audio/synth';
import type { FightEvent } from '../fight/events';

export function playSwing(audio: AudioEngine, heavy: boolean): void {
  audio.play({ sound: 'arena-swing', gain: heavy ? 0.34 : 0.22 }, voice => {
    const seconds = heavy ? 0.2 : 0.13;
    noiseBurst(voice, { filter: 'bandpass', fromHz: heavy ? 500 : 900, toHz: heavy ? 1500 : 2400, q: 1.4, seconds, gain: 0.7 }); // prettier-ignore
  });
}

export function playHit(audio: AudioEngine, heavy: boolean, kick: boolean, ko: boolean): void {
  audio.play({ sound: 'arena-hit', gain: ko ? 0.95 : heavy ? 0.8 : 0.55 }, voice => {
    const deep = kick ? 0.8 : 1;
    // The smack of leather, the body behind it, and for a heavy one the boom of a drum.
    noiseBurst(voice, { filter: 'bandpass', fromHz: 2600 * deep, toHz: 700, q: 0.8, seconds: 0.07, gain: 0.9 }); // prettier-ignore
    tone(voice, { fromHz: 190 * deep, toHz: 62, seconds: heavy ? 0.2 : 0.12, gain: 0.9 });
    if (!heavy) return;
    noiseBurst(voice, { filter: 'lowpass', fromHz: 900, toHz: 120, seconds: 0.22, gain: 0.7 });
    tone(voice, { type: 'triangle', fromHz: 96, toHz: 38, seconds: ko ? 0.7 : 0.34, gain: 0.8 });
  });
}

export function playGuard(audio: AudioEngine, heavy: boolean): void {
  audio.play({ sound: 'arena-guard', gain: heavy ? 0.5 : 0.36 }, voice => {
    noiseBurst(voice, { filter: 'bandpass', fromHz: 1300, toHz: 420, q: 1.2, seconds: 0.07, gain: 0.8 }); // prettier-ignore
    tone(voice, { type: 'triangle', fromHz: 250, toHz: 130, seconds: 0.09, gain: 0.5 });
  });
}

/** Somebody meets the boards of the ring. */
export function playFloor(audio: AudioEngine, hard: boolean): void {
  audio.play({ sound: 'arena-floor', gain: hard ? 0.8 : 0.42 }, voice => {
    tone(voice, { fromHz: 120, toHz: 44, seconds: 0.26, gain: 0.9 });
    noiseBurst(voice, { filter: 'lowpass', fromHz: 700, toHz: 110, seconds: 0.18, gain: 0.6 });
    noiseBurst(voice, { filter: 'bandpass', fromHz: 300, toHz: 220, q: 6, seconds: 0.3, gain: 0.3, at: 0.05 }); // prettier-ignore
  });
}

export function playStep(audio: AudioEngine, speed: number): void {
  audio.play({ sound: 'arena-step', gain: Math.min(0.2, 0.06 + speed * 0.035) }, voice => {
    noiseBurst(voice, { filter: 'lowpass', fromHz: 620, toHz: 160, seconds: 0.055, gain: 0.8 });
  });
}

export function playRopes(audio: AudioEngine): void {
  audio.play({ sound: 'arena-ropes', gain: 0.4 }, voice => {
    tone(voice, { type: 'triangle', fromHz: 92, toHz: 74, seconds: 0.42, gain: 0.7 });
    tone(voice, { type: 'triangle', fromHz: 139, toHz: 118, seconds: 0.3, gain: 0.35, at: 0.02 });
  });
}

export function playBell(audio: AudioEngine, times: number): void {
  audio.play({ sound: 'arena-bell', gain: 0.5 }, voice => {
    for (let i = 0; i < times; i++)
      for (const [hz, gain] of [[830, 0.5], [1245, 0.3], [2090, 0.18], [3120, 0.08]] as const)
        tone(voice, { fromHz: hz, toHz: hz * 0.995, seconds: 1.3, gain, at: i * 0.24 }); // prettier-ignore
  });
}

/** The crowd: 0.3 = oh!, 1 = everybody shouts. */
export function playCrowd(audio: AudioEngine, joy: number): void {
  audio.play({ sound: 'arena-crowd', gain: 0.12 + joy * 0.3 }, voice => {
    const seconds = 0.7 + joy * 1.7;
    for (const [hz, at] of [[620, 0], [980, 0.06], [1500, 0.1]] as const)
      noiseBurst(voice, { filter: 'bandpass', fromHz: hz, toHz: hz * 0.72, q: 2.2, seconds, gain: 0.55, at }); // prettier-ignore
  });
}

/** What one event of the bout sounds like. */
export function soundOf(audio: AudioEngine, event: FightEvent): void {
  switch (event.type) {
    case 'swing':
      return playSwing(audio, event.heavy);
    case 'hit':
      playHit(audio, event.heavy, !event.limb.startsWith('hand'), event.ko);
      if (event.ko) return playCrowd(audio, 1);
      if (event.effect !== 'reel' || event.row === 3) playCrowd(audio, 0.35);
      return;
    case 'guard':
      return playGuard(audio, event.heavy);
    case 'land':
      return playFloor(audio, event.hard);
    case 'ropes':
      return playRopes(audio);
    case 'shove':
      return playSwing(audio, true);
    case 'fight':
      return playBell(audio, 1);
    case 'round-over':
      return playBell(audio, event.timeUp ? 3 : 2);
    case 'bout-over':
      return playCrowd(audio, 1);
  }
}
